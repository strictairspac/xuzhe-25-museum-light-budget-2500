import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'startDate', label: '展期起始日', type: 'date' },
  { key: 'days', label: '每柜可排完整展日', type: 'number', unit: '日', min: 1, max: 180 },
  { key: 'lighting', label: '实测照度缩放', type: 'number', unit: '%', min: 1, max: 250 },
  { key: 'extraMinutes', label: '每日加亮时间', type: 'number', unit: '分钟', min: 0, max: 1440 },
  { key: 'extraLux', label: '加亮时段照度', type: 'number', unit: 'lx', min: 0, max: 300 },
  { key: 'reserve', label: '保留协议额度', type: 'number', unit: '%', min: 0, max: 90 },
]

export const scenarios: Scenario[] = [
  { name: '常规借展', description: '使用原始读数，12月7日起借展 18 日，留 5% 额度给借展末复核。', values: { startDate: '2026-12-07', days: 18, lighting: 100, extraMinutes: 0, extraLux: 0, reserve: 5 } },
  { name: '周末延长档', description: '导览延长 120 分钟，另按高照度试算 12 日展期。', values: { startDate: '2026-12-12', days: 12, lighting: 145, extraMinutes: 120, extraLux: 45, reserve: 5 } },
  { name: '拉帘低照档', description: '使用控帘复测比例，预留 10% 额度安排补拍。', values: { startDate: '2026-12-07', days: 14, lighting: 74, extraMinutes: 15, extraLux: 30, reserve: 10 } },
]
