/**
 * 引擎阶段的中文标签与“下一步生成什么”。
 *
 * 阶段顺序以 `model/stage.ts` 的 `STAGE_ORDER` 为唯一真相（`room → support → rows → cabinets →
 * trays → cables`）；这里只放文案与**按用户步骤**推进的下一步，不再复制一份顺序数组。
 */
import type { StageKey } from '../model/types'

export const STAGE_LABELS: Record<StageKey, string> = {
  room: '基础',
  support: '配套设备',
  rows: '机柜列',
  cabinets: '机柜',
  trays: '走线架',
  cables: '线缆 / 校核',
}

/**
 * 「生成下一步」点下去要生成到哪个阶段。
 *
 * 按**用户步骤**给目标，不按引擎阶段逐个推进：`rows` 是内部阶段（机柜步骤的内部子阶段），
 * 所以它和 `support` 的下一步都直接是 `cabinets`——第 3 步之后就是第 4 步「机柜」，
 * 不该让按钮上出现「生成机柜列」这种步骤轨上不存在的名字。
 */
export const NEXT_STAGE: Partial<Record<StageKey, { stage: StageKey; label: string }>> = {
  room: { stage: 'support', label: '生成配套' },
  support: { stage: 'cabinets', label: '生成机柜' },
  rows: { stage: 'cabinets', label: '生成机柜' },
  cabinets: { stage: 'trays', label: '生成走线架' },
  trays: { stage: 'cables', label: '生成线缆/校核' },
  cables: { stage: 'cables', label: '重新校核' },
}
