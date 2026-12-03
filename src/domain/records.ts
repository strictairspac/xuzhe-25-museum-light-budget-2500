import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'kind', label: '登记类别', type: 'select', options: ['藏品', '照度时段'] },
  { key: 'case', label: '展柜', type: 'select', options: ['北柜', '东柜'] },
  { key: 'cap', label: '协议曝光上限', type: 'number', unit: 'lx·h', min: 0, max: 999999 },
  { key: 'used', label: '已用曝量', type: 'number', unit: 'lx·h', min: 0, max: 999999 },
  { key: 'required', label: '期望原件展期', type: 'number', unit: '日', min: 0, max: 180 },
  { key: 'priority', label: '展出优先级', type: 'number', min: 0, max: 10 },
  { key: 'start', label: '时段起点（距午夜）', type: 'number', unit: '分钟', min: 0, max: 1440 },
  { key: 'end', label: '时段终点（距午夜）', type: 'number', unit: '分钟', min: 0, max: 1440 },
  { key: 'startLux', label: '起点照度', type: 'number', unit: 'lx', min: 0, max: 300, step: 0.1 },
  { key: 'endLux', label: '终点照度', type: 'number', unit: 'lx', min: 0, max: 300, step: 0.1 },
]

const object = (place: string, cap: number, used: number, required: number, priority: number): Item['values'] =>
  ({ kind: '藏品', case: place, cap, used, required, priority, start: 0, end: 0, startLux: 0, endLux: 0 })

const reading = (place: string, start: number, end: number, startLux: number, endLux: number): Item['values'] =>
  ({ kind: '照度时段', case: place, cap: 0, used: 0, required: 0, priority: 0, start, end, startLux, endLux })

export const seedRecords: Item[] = [
  { id: 'L-201', name: '夏汛船班簿·蓝印页', group: '借展原件', values: object('北柜', 11000, 6400, 7, 9), note: '借展函附独立累计账，原件优先排首周。' },
  { id: 'L-205', name: '东汊手绘航线', group: '借展原件', values: object('北柜', 8200, 4000, 5, 8), note: '彩色页显示桥线；复制件已备。' },
  { id: 'L-208', name: '新埠便笺·黄票', group: '借展原件', values: object('北柜', 6000, 3500, 4, 5), note: '可先陈列复制件，再预约常设时段。' },
  { id: 'L-311', name: '拱桥访谈手记', group: '借展原件', values: object('东柜', 13500, 9200, 8, 9), note: '借出前复核前次拍摄的照明账。' },
  { id: 'L-313', name: '渔箔售票草印', group: '借展原件', values: object('东柜', 9000, 5500, 5, 6), note: '原稿侧折，限定东柜托架。' },
  { id: 'D-N1', name: '北柜·开门与控帘', group: '测光时段', values: reading('北柜', 540, 720, 28, 34), note: '门厅微亮，12:00 放下帘幕。' },
  { id: 'D-N2', name: '北柜·午后导览', group: '测光时段', values: reading('北柜', 720, 1020, 34, 42), note: '导览结束后记录末端值。' },
  { id: 'D-E1', name: '东柜·早班开馆', group: '测光时段', values: reading('东柜', 540, 780, 37, 45), note: '内侧挡帘已安装。' },
  { id: 'D-E2', name: '东柜·午班间照', group: '测光时段', values: reading('东柜', 780, 1020, 45, 36), note: '闭馆时开关回零；回零读数另存灯务册。' },
]
