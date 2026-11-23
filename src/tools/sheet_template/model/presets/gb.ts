/**
 * GB 风格图签（180×56）的单元格数据：参考 GB/T 14689 / GB/T 10609.1 常用格式。
 * 按区域拆到 gb/ 下，纯数据，坐标单位 mm；改默认值只影响 createTemplate('gb')。
 */
import type { TitleBlockCell } from '../../plot/types/model'
import { gbChangeAreaCells } from './gb/changeArea'
import { gbNameAreaCells } from './gb/nameArea'
import { gbOtherAreaCells } from './gb/otherArea'
import { gbSignatureAreaCells } from './gb/signatureArea'

export function gbTitleBlockCells(): TitleBlockCell[] {
  return [
    ...gbChangeAreaCells(),
    ...gbSignatureAreaCells(),
    ...gbOtherAreaCells(),
    ...gbNameAreaCells(),
  ]
}
