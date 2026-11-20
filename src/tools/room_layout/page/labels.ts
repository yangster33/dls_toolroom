/**
 * 引擎阶段的中文标签与“下一步生成什么”。
 */
import type { StageKey } from '../model/types'

export const STAGE_LABELS: Record<StageKey, string> = {
  room: '基础',
  rows: '机柜列',
  cabinets: '机柜',
  support: '配套设备',
  trays: '走线架',
  cables: '线缆 / 校核',
}

export const STAGE_SEQUENCE: StageKey[] = ['room', 'rows', 'cabinets', 'support', 'trays', 'cables']

export const NEXT_STAGE: Partial<Record<StageKey, { stage: StageKey; label: string }>> = {
  room: { stage: 'rows', label: '生成机柜列' },
  rows: { stage: 'cabinets', label: '生成机柜' },
  cabinets: { stage: 'support', label: '生成配套' },
  support: { stage: 'trays', label: '生成走线架' },
  trays: { stage: 'cables', label: '生成线缆/校核' },
  cables: { stage: 'cables', label: '重新校核' },
}
