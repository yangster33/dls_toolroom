import type { GridCell, SheetFieldValues, TitleBlockCell } from './sheetTemplate'

export type CellContentMode = 'field' | 'text'

type CellContent = Pick<TitleBlockCell | GridCell, 'label' | 'field' | 'text'>

/** 有绑定字段就是预设字段单元格，否则是用户自己填写的文字。 */
export function cellContentMode(cell: CellContent | null | undefined): CellContentMode {
  return cell?.field ? 'field' : 'text'
}

/** 单元格当前显示的内容（字段优先，其次静态文字，最后模板标签）。 */
export function cellContentText(
  cell: CellContent | null | undefined,
  values: SheetFieldValues,
): string {
  if (!cell) return ''
  if (cell.field) return values[cell.field] ?? ''
  return cell.text ?? cell.label ?? ''
}

/**
 * 切换内容来源：
 * - 预设 → 自定义：先把当前显示值复制到 text，再解绑字段，避免内容突然变空；
 * - 自定义 → 预设：保留标签，设置 field（由调用方保证 field 有效）。
 *
 * 只改单元格对象，调用方负责放进 mutate() 以支持撤销。
 */
export function setCellContentMode(
  cell: CellContent,
  mode: CellContentMode,
  values: SheetFieldValues,
  fallbackField = 'projectName',
): void {
  if (mode === 'field') {
    if (!cell.field) cell.field = fallbackField
    return
  }
  if (!cell.field) return
  const current = values[cell.field] ?? ''
  if (current) cell.text = current
  else if (cell.text === undefined && cell.label === undefined) cell.text = ''
  cell.field = undefined
}

/** 写自定义文字：模板固定标签继续写 label，普通自定义文字写 text。 */
export function setCellContentText(cell: CellContent, value: string): void {
  if (cell.text !== undefined || cell.label === undefined) {
    cell.text = value
    return
  }
  cell.label = value
}
