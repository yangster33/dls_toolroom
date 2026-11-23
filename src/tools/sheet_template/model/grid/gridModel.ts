/**
 * 图签网格模型：轨道 ↔ 绝对坐标互转、同矩形合并、cell 镜像同步与旧模板迁移。
 *
 * 纯函数，不依赖 vue；所有函数只操作传入的 grid / template。
 *
 * 「网格 → 绝对坐标单元格」在 `plot/layout/resolveCells.ts`（出图内核），
 * 这里只保留编辑器需要的行列数据、旧模板迁移与镜像同步。
 */
import type {
  GridCell,
  GridTrack,
  SheetTemplate,
  TitleBlockCell,
  TitleBlockGrid,
} from '../../plot/types/model'
import { gridToAbsoluteCells } from '../../plot/layout/resolveCells'

export function trackId(prefix: string, index: number): string {
  return `${prefix}-${index}-${Date.now().toString(36)}`
}

function rectKey(cell: TitleBlockCell): string {
  return `${cell.x},${cell.y},${cell.w},${cell.h}`
}

/**
 * 把绝对坐标单元格按矩形分组。
 * 同一个矩形上的“预设文字格 + 用户文字格”会合并成一个单元格，
 * 用 labelAlign / valueAlign 分别控制左右对齐。
 */
function mergeCellsByRect(cells: TitleBlockCell[]): TitleBlockCell[] {
  const groups = new Map<string, TitleBlockCell[]>()
  for (const cell of cells) {
    const key = rectKey(cell)
    const list = groups.get(key)
    if (list) list.push(cell)
    else groups.set(key, [cell])
  }
  const merged: TitleBlockCell[] = []
  for (const group of groups.values()) {
    if (group.length === 1) {
      merged.push({ ...group[0]! })
      continue
    }
    const labelCell = group.find((cell) => Boolean(cell.label) && !cell.text)
    const valueCell = group.find((cell) => Boolean(cell.text) && !cell.label)
    if (labelCell && valueCell) {
      merged.push({
        ...labelCell,
        text: valueCell.text,
        labelAlign: labelCell.align ?? 'left',
        valueAlign: valueCell.align ?? 'right',
      })
    } else {
      merged.push({ ...group[0]! })
    }
  }
  return merged
}

export function gridFromAbsolute(
  cells: TitleBlockCell[],
  width: number,
  height: number,
): TitleBlockGrid {
  const merged = mergeCellsByRect(cells)
  const xs = Array.from(
    new Set([0, width, ...merged.map((cell) => cell.x), ...merged.map((cell) => cell.x + cell.w)]),
  )
    .filter((value) => value >= 0 && value <= width)
    .sort((a, b) => a - b)
  const ys = Array.from(
    new Set([0, height, ...merged.map((cell) => cell.y), ...merged.map((cell) => cell.y + cell.h)]),
  )
    .filter((value) => value >= 0 && value <= height)
    .sort((a, b) => a - b)
  const columns: GridTrack[] = []
  for (let index = 0; index < xs.length - 1; index += 1) {
    columns.push({ id: `col-${index}`, size: Math.max(0.1, xs[index + 1]! - xs[index]!) })
  }
  const rows: GridTrack[] = []
  for (let index = 0; index < ys.length - 1; index += 1) {
    rows.push({ id: `row-${index}`, size: Math.max(0.1, ys[index + 1]! - ys[index]!) })
  }
  const gridCells: GridCell[] = []
  for (const cell of merged) {
    const col = xs.indexOf(cell.x)
    const row = ys.indexOf(cell.y)
    if (col < 0 || row < 0) continue
    const colEnd = xs.indexOf(cell.x + cell.w)
    const rowEnd = ys.indexOf(cell.y + cell.h)
    const colSpan = Math.max(1, (colEnd > col ? colEnd : col + 1) - col)
    const rowSpan = Math.max(1, (rowEnd > row ? rowEnd : row + 1) - row)
    gridCells.push({
      id: cell.id,
      row,
      col,
      rowSpan,
      colSpan,
      label: cell.label,
      text: cell.text,
      textStyle: cell.textStyle,
      align: cell.align,
      valign: cell.valign,
      labelAlign: cell.labelAlign,
      valueAlign: cell.valueAlign,
      border: cell.border,
      showLabel: cell.showLabel,
      fontFamily: cell.fontFamily,
      fontSize: cell.fontSize,
      bold: cell.bold,
    })
  }
  return { columns, rows, cells: gridCells }
}

export function syncCellsFromGrid(template: SheetTemplate): void {
  const titleBlock = template.titleBlock
  if (titleBlock.layoutMode === 'grid' && titleBlock.grid) {
    titleBlock.cells = gridToAbsoluteCells(titleBlock.grid)
  }
}

export function migrateToGrid(template: SheetTemplate): SheetTemplate {
  const titleBlock = template.titleBlock
  if (titleBlock.layoutMode === 'grid' && titleBlock.grid) return template
  const grid = gridFromAbsolute(titleBlock.cells, titleBlock.width, titleBlock.height)
  titleBlock.layoutMode = 'grid'
  titleBlock.grid = grid
  titleBlock.cells = gridToAbsoluteCells(grid)
  return template
}
