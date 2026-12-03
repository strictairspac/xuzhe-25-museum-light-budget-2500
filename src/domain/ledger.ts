import type { Handoff, Item, PlanBatch, Snapshot, State } from '../core/types'

export function numeric(value: unknown, max: number) {
  const num = Number(value)
  return Number.isFinite(num) ? Math.max(0, Math.min(max, num)) : 0
}

export const round = (number: number) => Number(number.toFixed(1))

/** 本地日历日，格式 yyyy-mm-dd，排班与撤销均按日历日对齐。 */
export function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function addDays(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number)
  return dateKey(new Date(year, (month || 1) - 1, (day || 1) + days))
}

export const shortDate = (key: string) => key.slice(5).replace('-', '月') + '日'

/** 把排到的日期归并成连续批次，同一件原件分批借展时逐批列出。 */
export function batchesFromDates(dates: string[]): PlanBatch[] {
  const batches: PlanBatch[] = []
  for (const date of [...dates].sort()) {
    const last = batches[batches.length - 1]
    if (last && addDays(last.to, 1) === date) last.to = date
    else batches.push({ from: date, to: date })
  }
  return batches
}

export function batchLabel(batches: PlanBatch[]): string {
  if (!batches.length) return '暂用复制件'
  const text = batches.map(batch => batch.from === batch.to ? shortDate(batch.from) : `${shortDate(batch.from)}–${shortDate(batch.to)}`).join('、')
  return batches.length > 1 ? `${text}（${batches.length} 批）` : text
}

/** 输入记录的稳定指纹：测光或藏品记录一经改动，演算草稿即过期。 */
export function fingerprint(items: Item[]): string {
  const stable = items
    .map(item => ({ id: item.id, name: item.name, group: item.group, note: item.note, values: item.values }))
    .sort((a, b) => a.id.localeCompare(b.id))
  const text = JSON.stringify(stable)
  let hash = 5381
  for (let index = 0; index < text.length; index++) hash = (hash * 33 + text.charCodeAt(index)) >>> 0
  return hash.toString(36) + '-' + text.length.toString(36)
}

export type Ledger = {
  /** 展柜 -> 日期 -> 占用该日的原件 id，同柜同日只陈列一件。 */
  occupied: Map<string, Map<string, string>>
  /** 原件 id -> 已签排班预扣的曝量 lx·h。 */
  committed: Map<string, number>
  /** 已签排班占用的展日总数。 */
  days: number
}

export function emptyLedger(): Ledger {
  return { occupied: new Map(), committed: new Map(), days: 0 }
}

/**
 * 汇总已签发排班的占用日期与预扣曝量。
 * 已撤销的凭证只计撤销当日及此前的日期，次日起的日期与曝量释放。
 */
export function buildLedger(handoffs: Handoff[], runs: Snapshot[]): Ledger {
  const ledger = emptyLedger()
  const byId = new Map(runs.map(run => [run.id, run]))
  for (const handoff of handoffs) {
    const run = byId.get(handoff.runId)
    if (!run) continue
    const cutoff = handoff.revokedAt ? dateKey(new Date(handoff.revokedAt)) : ''
    for (const entry of run.result.plan ?? []) {
      const effective = cutoff ? entry.dates.filter(date => date <= cutoff) : entry.dates
      if (!effective.length) continue
      let days = ledger.occupied.get(entry.place)
      if (!days) ledger.occupied.set(entry.place, days = new Map())
      for (const date of effective) {
        days.set(date, entry.itemId)
        ledger.days++
      }
      ledger.committed.set(entry.itemId, (ledger.committed.get(entry.itemId) ?? 0) + entry.daily * effective.length)
    }
  }
  return ledger
}

/**
 * 签发前以最新工作区状态复核草稿：
 * 记录变动即过期需重算；同件同日只排一次、同柜同日只排一件；累计曝量留足协议余量。
 * 返回空串表示可签发，否则为退回原因。
 */
export function checkSignable(state: State, run: Snapshot): string {
  const inputIds = run.inputIds ?? []
  const inputs = state.items.filter(item => inputIds.includes(item.id))
  if (inputs.length !== inputIds.length || fingerprint(inputs) !== run.fingerprint) {
    return '测光或藏品记录已变动，这份草稿已过期，请重算后再签发。'
  }
  const ledger = buildLedger(state.handoffs, state.runs)
  const plan = run.result.plan ?? []
  const doseByItem = new Map<string, number>()
  for (const entry of plan) {
    const days = ledger.occupied.get(entry.place)
    for (const date of entry.dates) {
      const occupant = days?.get(date)
      if (occupant === entry.itemId) return `${entry.itemName} 在 ${shortDate(date)} 已有已签排班，同件同日只排一次，这份草稿退回重排。`
      if (occupant) return `${entry.place} 在 ${shortDate(date)} 已排定其他原件，这份草稿与已签排班冲突，退回重排。`
    }
    doseByItem.set(entry.itemId, (doseByItem.get(entry.itemId) ?? 0) + entry.dose)
  }
  const reserve = numeric(run.parameters.reserve, 90) / 100
  for (const [itemId, dose] of doseByItem) {
    const item = state.items.find(row => row.id === itemId)
    if (!item) continue
    const limit = numeric(item.values.cap, 999999) * (1 - reserve)
    const total = numeric(item.values.used, 999999) + (ledger.committed.get(itemId) ?? 0) + dose
    if (total > limit + 1e-6) {
      return `${item.name} 累计曝量将达 ${round(total)} lx·h，超出协议余量（可支用上限 ${round(limit)} lx·h），这份草稿退回重排。`
    }
  }
  return ''
}
