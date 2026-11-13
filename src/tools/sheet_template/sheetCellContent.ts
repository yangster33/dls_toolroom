import type { GridCell, TitleBlockCell } from './sheetTemplate'

type CellContent = Pick<TitleBlockCell | GridCell, 'label' | 'text'>

/** 单元格当前显示的文字：用户输入优先，其次模板预设。 */
export function cellText(cell: CellContent | null | undefined): string {
  if (!cell) return ''
  return cell.text ?? cell.label ?? ''
}

/** 模板预设文字；没有预设时为空。 */
export function cellPresetText(cell: CellContent | null | undefined): string {
  return cell?.label ?? ''
}

/** 用户是否已经输入过文字。 */
export function hasUserText(cell: CellContent | null | undefined): boolean {
  return Boolean(cell?.text)
}

/**
 * 写单元格文字：
 * - 已有用户文字，或没有任何预设 → 写 text；
 * - 只有模板预设文字的格子 → 写回 label，保持“预设文字”的弱化样式，避免 label + text 重复。
 */
export function setCellText(cell: CellContent, value: string): void {
  if (cell.text !== undefined || cell.label === undefined) {
    cell.text = value
    return
  }
  cell.label = value
}

/** 清空用户文字，恢复模板预设。 */
export function resetCellText(cell: CellContent): void {
  cell.text = undefined
}
