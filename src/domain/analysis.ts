import type { Item, Parameters, Result } from '../core/types'
import { addDays, batchLabel, batchesFromDates, dateKey, emptyLedger, numeric, round } from './ledger'
import type { Ledger } from './ledger'

const time = (item: Item, field: 'start' | 'end') => numeric(item.values[field], 1440)
const dose = (item: Item) => (time(item, 'end') - time(item, 'start')) * (numeric(item.values.startLux, 300) + numeric(item.values.endLux, 300)) / 120

function startDate(parameters: Parameters): string {
  const raw = String(parameters.startDate ?? '')
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : dateKey(new Date())
}

export function evaluate(items: Item[], parameters: Parameters, ledger: Ledger = emptyLedger()): Result {
  const days = Math.floor(numeric(parameters.days, 180))
  const lighting = numeric(parameters.lighting, 250) / 100
  const extraMinutes = numeric(parameters.extraMinutes, 1440)
  const extraDose = extraMinutes / 60 * numeric(parameters.extraLux, 300)
  const reserve = numeric(parameters.reserve, 90) / 100
  const first = startDate(parameters)
  const horizon = Array.from({ length: days }, (_, index) => addDays(first, index))
  const findings: Result['findings'] = []
  const marks: Result['plot']['marks'] = []
  const plan: Result['plan'] = []
  const objects = items.filter(item => item.values.kind === '藏品')
    .sort((a, b) => Number(b.values.priority) - Number(a.values.priority) || a.id.localeCompare(b.id))
  const cases = [...new Set(items.map(item => String(item.values.case)))].sort()
  const exposure = new Map<string, number>()
  for (const place of cases) {
    const readings = items.filter(item => item.values.kind === '照度时段' && item.values.case === place)
      .sort((a, b) => time(a, 'start') - time(b, 'start'))
    if (!readings.length) continue
    let normalDose = 0
    let duration = 0
    let finish = -1
    let conflicts = false
    for (const row of readings) {
      const start = time(row, 'start')
      const end = time(row, 'end')
      if (end <= start || start < finish) {
        conflicts = true
        findings.push({ id: row.id, title: row.name, detail: end <= start ? '时段终点须晚于起点。' : '与同一展柜的前段测光重叠。', value: '核对时段', tone: 'warn' })
      }
      normalDose += dose(row)
      duration += end - start
      finish = Math.max(end, finish)
    }
    if (!conflicts && duration + extraMinutes <= 1440) exposure.set(place, normalDose * lighting + extraDose)
    if (!conflicts && duration + extraMinutes > 1440) {
      findings.push({ id: `hours-${place}`, title: `${place}累计时长`, detail: '测光时段与加亮时段合计超过一天。', value: '核对时长', tone: 'warn' })
    }
  }
  // 各柜展期先扣掉已签排班占用的日期，余下的才参与本次分配。
  const freeDays = new Map(cases.map(place => {
    const occupied = ledger.occupied.get(place)
    return [place, horizon.filter(date => !occupied?.has(date))]
  }))
  let reduced = 0
  let scheduled = 0
  let pending = 0
  for (const item of objects) {
    const place = String(item.values.case)
    const daily = exposure.get(place)
    if (daily === undefined) {
      pending++
      findings.push({ id: item.id, title: item.name, detail: `${place}的照度时段待补全或复核。`, value: '暂缓排期', tone: 'warn' })
      continue
    }
    const desired = Math.floor(numeric(item.values.required, 180))
    const cap = numeric(item.values.cap, 999999)
    const used = numeric(item.values.used, 999999)
    const committed = ledger.committed.get(item.id) ?? 0
    const budget = Math.max(0, cap * (1 - reserve) - used - committed)
    const available = freeDays.get(place) ?? []
    const ceiling = daily > 0 ? Math.floor(budget / daily + 1e-9) : available.length
    const allotment = Math.min(desired, available.length, ceiling)
    const dates = available.slice(0, allotment)
    freeDays.set(place, available.slice(allotment))
    const batches = batchesFromDates(dates)
    const rowDose = daily * allotment
    scheduled += allotment
    if (allotment < desired) reduced++
    plan.push({ itemId: item.id, itemName: item.name, place, daily: round(daily), dose: round(rowDose), dates, batches })
    const cause = ceiling < desired && ceiling <= available.length ? '曝光额度先用完' : '展柜可用日不足'
    findings.push({
      id: item.id, title: item.name,
      detail: `${place} · ${batchLabel(batches)} · 日用 ${round(daily)} lx·h`
        + (committed ? ` · 已签预扣 ${round(committed)} lx·h` : '')
        + ` · 剩余额度 ${round(budget - rowDose)} lx·h${allotment < desired ? ` · ${cause}` : ''}`,
      value: `${allotment} / ${desired} 日`, tone: allotment < desired ? 'warn' : 'good',
    })
    marks.push({ label: item.name, value: round(rowDose), limit: round(budget), group: place })
  }
  const avoided = ledger.days
  return {
    headline: !objects.length ? '先登记借展藏品' : pending ? `${pending} 件待核对测光` : reduced ? `${reduced} 件需减少展日` : '原件均已排足展日',
    summary: `展期自 ${first} 起 ${days} 日，保留 ${round(reserve * 100)}% 协议额度`
      + (avoided ? `，已避开已签排班占用的 ${avoided} 个展日并预扣其曝量` : '') + '，未测时间留待灯务复核。',
    metrics: [
      { label: '已排陈列', value: `${scheduled} 日`, detail: '各柜原件展日合计' },
      { label: '有测光数据', value: `${exposure.size} / ${cases.length}`, detail: '通过时段校核的展柜数' },
      { label: '需缩期', value: `${reduced} 件`, detail: '当前可排日少于借展需求' },
      { label: '已签占用', value: `${avoided} 日`, detail: '本次演算避开的已签展日' },
    ],
    findings,
    plot: { title: '原件分配曝量与可用额度', unit: 'lx·h', variant: 'bars', marks },
    plan,
  }
}
