/**
 * 设备填色与图例项：画布与图例共用一份，避免两处颜色漂移。
 */
import type { PowerFamily } from '../model/types'
import type { EquipmentKind } from '../types'

export interface LegendItem {
  key: string
  label: string
  fill: string
  /** 线型图例（铜管这类） */
  line?: { stroke: string; dash?: boolean }
}

export const EQUIPMENT_FILLS: Record<EquipmentKind, string> = {
  cabinet: '#dbe7f3',
  power: '#f7c873',
  battery: '#9ad0c2',
  ac: '#b9c2ff',
  'ac-outdoor': '#c7d2fe',
  column: '#8b8b8b',
  generator: '#f4a261',
  'ground-bar': '#a3b18a',
}

/** 电源按家族再细分一档颜色，图上一眼能分出整流/配电/列头 */
const POWER_FAMILY_FILLS: Record<PowerFamily, string> = {
  rectifier: '#f7c873',
  distribution: '#e9b45c',
  'column-head': '#f6d79a',
}

export function equipmentFill(kind: EquipmentKind | string, family?: PowerFamily): string {
  if (kind === 'power' && family) return POWER_FAMILY_FILLS[family] ?? EQUIPMENT_FILLS.power
  return EQUIPMENT_FILLS[kind as EquipmentKind] ?? '#e5e7eb'
}

export const SUPPORT_LEGEND: LegendItem[] = [
  { key: 'rectifier', label: '整流柜', fill: POWER_FAMILY_FILLS.rectifier },
  { key: 'distribution', label: '配电柜/箱', fill: POWER_FAMILY_FILLS.distribution },
  { key: 'column-head', label: '列头柜', fill: POWER_FAMILY_FILLS['column-head'] },
  { key: 'battery', label: '电池', fill: EQUIPMENT_FILLS.battery },
  { key: 'ac', label: '空调', fill: EQUIPMENT_FILLS.ac },
  { key: 'ac-outdoor', label: '空调室外机', fill: EQUIPMENT_FILLS['ac-outdoor'] },
  { key: 'generator', label: '油机', fill: EQUIPMENT_FILLS.generator },
  { key: 'ground-bar', label: '接地排', fill: EQUIPMENT_FILLS['ground-bar'] },
]

export const CABINET_LEGEND: LegendItem = {
  key: 'cabinet',
  label: '机柜',
  fill: EQUIPMENT_FILLS.cabinet,
}

export const PIPE_LEGEND: LegendItem[] = [
  { key: 'pipe-liquid', label: '冷媒液管', fill: 'transparent', line: { stroke: '#0f766e' } },
  {
    key: 'pipe-gas',
    label: '冷媒气管',
    fill: 'transparent',
    line: { stroke: '#14b8a6', dash: true },
  },
]
