/**
 * 图签网格操作：行列增删、合并 / 拆分。
 *
 * 纯函数，不依赖 vue；插入行列时单元格会自动展宽或拆开。
 */
import type { GridCell, TitleBlockGrid } from '../../plot/types/model'
import { trackId } from './gridModel'

export function insertGridRow(grid: TitleBlockGrid, index: number, size = 8): void {
  const at = Math.max(0, Math.min(grid.rows.length, index))
  grid.rows.splice(at, 0, { id: trackId('row', at), size: Math.max(1, size) })
  for (const cell of grid.cells) {
    if (cell.row >= at) cell.row += 1
    else if (cell.row + cell.rowSpan > at) cell.rowSpan += 1
  }
}

export function deleteGridRow(grid: TitleBlockGrid, index: number): void {
  if (grid.rows.length <= 1) return
  const at = Math.max(0, Math.min(grid.rows.length - 1, index))
  grid.rows.splice(at, 1)
  for (const cell of grid.cells) {
    if (cell.row > at) cell.row -= 1
    else if (cell.row <= at && cell.row + cell.rowSpan > at) cell.rowSpan -= 1
  }
  grid.cells = grid.cells.filter((cell) => cell.rowSpan > 0)
}

export function insertGridColumn(grid: TitleBlockGrid, index: number, size = 10): void {
  const at = Math.max(0, Math.min(grid.columns.length, index))
  grid.columns.splice(at, 0, { id: trackId('col', at), size: Math.max(1, size) })
  for (const cell of grid.cells) {
    if (cell.col >= at) cell.col += 1
    else if (cell.col + cell.colSpan > at) cell.colSpan += 1
  }
}

export function deleteGridColumn(grid: TitleBlockGrid, index: number): void {
  if (grid.columns.length <= 1) return
  const at = Math.max(0, Math.min(grid.columns.length - 1, index))
  grid.columns.splice(at, 1)
  for (const cell of grid.cells) {
    if (cell.col > at) cell.col -= 1
    else if (cell.col <= at && cell.col + cell.colSpan > at) cell.colSpan -= 1
  }
  grid.cells = grid.cells.filter((cell) => cell.colSpan > 0)
}

export interface GridRange {
  row: number
  col: number
  rowSpan: number
  colSpan: number
}

export interface MergeResult {
  ok: boolean
  reason?: string
  cell?: GridCell
}

export function mergeGridCells(grid: TitleBlockGrid, range: GridRange): MergeResult {
  const rowEnd = range.row + range.rowSpan
  const colEnd = range.col + range.colSpan
  if (range.row < 0 || range.col < 0 || rowEnd > grid.rows.length || colEnd > grid.columns.length) {
    return { ok: false, reason: '选区超出图签范围' }
  }
  if (range.rowSpan === 1 && range.colSpan === 1) {
    return { ok: false, reason: '至少选择两个单元格才能合并' }
  }
  const overlapping = grid.cells.filter(
    (cell) =>
      cell.row < rowEnd &&
      cell.row + cell.rowSpan > range.row &&
      cell.col < colEnd &&
      cell.col + cell.colSpan > range.col,
  )
  const partially = overlapping.find(
    (cell) =>
      cell.row < range.row ||
      cell.col < range.col ||
      cell.row + cell.rowSpan > rowEnd ||
      cell.col + cell.colSpan > colEnd,
  )
  if (partially) {
    return { ok: false, reason: '选区与已有合并单元格部分重叠，请先拆分' }
  }
  const topLeft = overlapping.find((cell) => cell.row === range.row && cell.col === range.col)
  grid.cells = grid.cells.filter((cell) => !overlapping.includes(cell))
  const merged: GridCell = {
    ...(topLeft ?? {
      id: `merged-${Date.now().toString(36)}`,
      label: '合并单元格',
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
      border: true,
    }),
    row: range.row,
    col: range.col,
    rowSpan: range.rowSpan,
    colSpan: range.colSpan,
  }
  grid.cells.push(merged)
  return { ok: true, cell: merged }
}

export function splitGridCell(grid: TitleBlockGrid, cellId: string): GridCell[] {
  const cell = grid.cells.find((item) => item.id === cellId)
  if (!cell) return []
  if (cell.rowSpan === 1 && cell.colSpan === 1) return [cell]
  grid.cells = grid.cells.filter((item) => item.id !== cellId)
  const created: GridCell[] = []
  for (let row = 0; row < cell.rowSpan; row += 1) {
    for (let col = 0; col < cell.colSpan; col += 1) {
      const isFirst = row === 0 && col === 0
      const next: GridCell = {
        ...cell,
        id: isFirst ? `${cell.id}-split` : `${cell.id}-${row}-${col}`,
        row: cell.row + row,
        col: cell.col + col,
        rowSpan: 1,
        colSpan: 1,
        label: isFirst ? cell.label : undefined,
        text: isFirst ? cell.text : undefined,
      }
      grid.cells.push(next)
      created.push(next)
    }
  }
  return created
}
