/**
 * 图签网格尺寸：归一化、等宽等高、按内容自适应。
 *
 * 纯函数，不依赖 vue；自适应复用 `model/text.ts` 的同一套文字度量。
 */
import type { GridTrack, TitleBlockGrid } from '../../plot/types/model'
import { measureTextWidth } from '../../plot/text'

function normalizeTracks(tracks: GridTrack[], total: number): void {
  if (!tracks.length) return
  const current = tracks.reduce((sum, track) => sum + Math.max(0.1, track.size), 0)
  const factor = current > 0 ? total / current : 1
  let used = 0
  for (let index = 0; index < tracks.length; index += 1) {
    const track = tracks[index]!
    if (index === tracks.length - 1) {
      track.size = Math.max(0.1, Math.round((total - used) * 10) / 10)
    } else {
      track.size = Math.max(0.1, Math.round(track.size * factor * 10) / 10)
      used += track.size
    }
  }
}

export function normalizeGrid(grid: TitleBlockGrid, width: number, height: number): void {
  normalizeTracks(grid.columns, width)
  normalizeTracks(grid.rows, height)
}

export function equalizeGridColumns(grid: TitleBlockGrid, width: number): void {
  const size = width / Math.max(1, grid.columns.length)
  for (const track of grid.columns) track.size = Math.round(size * 10) / 10
  normalizeTracks(grid.columns, width)
}

export function equalizeGridRows(grid: TitleBlockGrid, height: number): void {
  const size = height / Math.max(1, grid.rows.length)
  for (const track of grid.rows) track.size = Math.round(size * 10) / 10
  normalizeTracks(grid.rows, height)
}

export function autoFitGridColumns(
  grid: TitleBlockGrid,
  width: number,
  fontFamily: string,
  fontSize = 5,
): void {
  const required = grid.columns.map(() => 8)
  for (const cell of grid.cells) {
    const text = cell.text ?? cell.label ?? ''
    if (!text) continue
    const effectiveSize = cell.fontSize ?? fontSize
    const textWidth = measureTextWidth(text, effectiveSize, cell.fontFamily ?? fontFamily) + 3
    const perColumn = textWidth / Math.max(1, cell.colSpan)
    for (let index = 0; index < cell.colSpan; index += 1) {
      const target = cell.col + index
      if (target < required.length) required[target] = Math.max(required[target]!, perColumn)
    }
  }
  for (let index = 0; index < grid.columns.length; index += 1) {
    grid.columns[index]!.size = Math.round(required[index]! * 10) / 10
  }
  normalizeTracks(grid.columns, width)
}

export function autoFitGridRows(grid: TitleBlockGrid, height: number, fontSize = 5): void {
  const required = grid.rows.map(() => 5)
  for (const cell of grid.cells) {
    const text = cell.text ?? cell.label ?? ''
    const lines = Math.max(1, text.split('\n').length)
    const textHeight = lines * (cell.fontSize ?? fontSize) * 1.25 + 2
    const perRow = textHeight / Math.max(1, cell.rowSpan)
    for (let index = 0; index < cell.rowSpan; index += 1) {
      const target = cell.row + index
      if (target < required.length) required[target] = Math.max(required[target]!, perRow)
    }
  }
  for (let index = 0; index < grid.rows.length; index += 1) {
    grid.rows[index]!.size = Math.round(required[index]! * 10) / 10
  }
  normalizeTracks(grid.rows, height)
}
