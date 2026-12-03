import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, storageKey, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { buildLedger, checkSignable, fingerprint } from '../domain/ledger'
import { validateFields } from './validation'
import type { Item, Parameters, Role, Snapshot, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator' }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  /**
   * 所有改动都先重读浏览器存储里的最新状态再合并写入：
   * 两个标签页同时操作时，后提交的一方总是基于另一方已写入的结果校验，
   * 不会用过期草稿覆盖对方已签发的排班。
   */
  function update(mutate: (state: State) => State | string) {
    const next = mutate(readState() ?? current)
    return typeof next === 'string' ? next : commit(next)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== null && event.key !== storageKey) return
      const fresh = readState()
      if (fresh && fresh !== current) {
        current = fresh
        for (const refresh of observers) refresh()
      }
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return update(state => ({ ...state, role })) },
    save(source: Item) {
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      return update(state => {
        if (state.role !== 'operator') return '当前身份仅可查看原始记录。'
        if (!item.id) return { ...state, items: [...state.items, { ...item, id: crypto.randomUUID() }] }
        return { ...state, items: state.items.map(existing => existing.id === item.id ? item : existing) }
      })
    },
    remove(id: string) {
      return update(state => {
        if (state.role !== 'operator') return '当前身份仅可查看原始记录。'
        return { ...state, items: state.items.filter(item => item.id !== id) }
      })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      const error = validateFields(controls, parameters)
      if (error) return error
      return update(state => {
        if (state.role === 'reader') return '访客仅可查看已有结论。'
        const items = state.items.filter(item => selected.includes(item.id))
        if (!items.length) return '请至少选择一条记录。'
        try {
          const run: Snapshot = {
            id: crypto.randomUUID(),
            at: new Date().toISOString(),
            scenario,
            parameters: { ...parameters },
            inputs: items.map(item => item.name + ' · ' + item.id),
            inputIds: items.map(item => item.id),
            fingerprint: fingerprint(items),
            result: evaluate(items, parameters, buildLedger(state.handoffs, state.runs)),
          }
          return { ...state, runs: [run, ...state.runs] }
        } catch {
          return '演算未完成，请检查当前输入和参数。'
        }
      })
    },
    sign(runId: string, note: string) {
      if (!note.trim()) return '请填写交接说明。'
      return update(state => {
        if (state.role !== 'reviewer') return '请切换到复核员后签发。'
        const run = state.runs.find(row => row.id === runId)
        if (!run) return '这份演算记录已经不存在。'
        if (state.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
        const problem = checkSignable(state, run)
        if (problem) return problem
        const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...state.handoffs]
        return { ...state, handoffs }
      })
    },
    revoke(runId: string) {
      return update(state => {
        if (state.role !== 'reviewer') return '请切换到复核员后撤销。'
        const handoff = state.handoffs.find(row => row.runId === runId)
        if (!handoff) return '这份交接凭证不存在。'
        if (handoff.revokedAt) return '这份凭证已撤销，次日起的日期与曝量已释放。'
        const at = new Date().toISOString()
        return { ...state, handoffs: state.handoffs.map(row => row.runId === runId ? { ...row, revokedAt: at } : row) }
      })
    },
  }
}

export const workspace = createWorkspace()
