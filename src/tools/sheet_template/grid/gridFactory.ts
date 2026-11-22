/**
 * 网格单元格工厂：默认新格、占位判定、空位查找。
 *
 * 纯函数；新格 id 带时间戳与随机后缀，避免同毫秒连点撞号。
 */
import type { GridCell, TitleBlockGrid } from '../model/types/model'

function newGridCellId(): string {
  return `cell-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function createGridCell(
  row: number,
  col: number,
  rowSpan = 1,
  colSpan = 1,
  patch: Partial<GridCell> = {},
): GridCell {
  return {
    id: newGridCellId(),
    row,
    col,
    rowSpan,
    colSpan,
    label: '新单元格',
    textStyle: 'body',
    align: 'center',
    valign: 'middle',
    border: true,
    ...patch,
  }
}

/** 该格是否落在某个已有单元格的跨行 / 跨列范围内。 */
export function isSlotOccupied(grid: TitleBlockGrid, row: number, col: number): boolean {
  return grid.cells.some(
    (cell) =>
      row >= cell.row &&
      row < cell.row + cell.rowSpan &&
      col >= cell.col &&
      col < cell.col + cell.colSpan,
  )
}

/** 行列扫描出的第一个空格；没有空位时返回 null。 */
export function findFreeSlot(grid: TitleBlockGrid): { row: number; col: number } | null {
  for (let row = 0; row < grid.rows.length; row += 1) {
    for (let col = 0; col < grid.columns.length; col += 1) {
      if (!isSlotOccupied(grid, row, col)) return { row, col }
    }
  }
  return null
}
