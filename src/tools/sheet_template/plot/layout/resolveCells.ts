/**
 * 图签网格 → 绝对坐标单元格：布局引擎唯一需要的网格能力。
 *
 * 从 `model/grid/gridModel.ts` 切出：内核只做「算单元格矩形」，
 * 行列增删、合并拆分、迁移与镜像同步都留在编辑器侧，避免 plot → grid 反向依赖。
 */
import type { GridTrack, SheetTemplate, TitleBlockCell, TitleBlockGrid } from '../types/model'

function trackOffsets(tracks: GridTrack[]): number[] {
  const offsets: number[] = [0]
  for (const track of tracks) {
    offsets.push(offsets[offsets.length - 1]! + Math.max(0, track.size))
  }
  return offsets
}

function spanSize(tracks: GridTrack[], start: number, span: number): number {
  let total = 0
  for (let index = start; index < start + span && index < tracks.length; index += 1) {
    total += tracks[index]!.size
  }
  return total
}

export function gridToAbsoluteCells(grid: TitleBlockGrid): TitleBlockCell[] {
  const colOffsets = trackOffsets(grid.columns)
  const rowOffsets = trackOffsets(grid.rows)
  return grid.cells
    .map((cell) => {
      const x = colOffsets[cell.col] ?? 0
      const y = rowOffsets[cell.row] ?? 0
      const w = spanSize(grid.columns, cell.col, cell.colSpan)
      const h = spanSize(grid.rows, cell.row, cell.rowSpan)
      return {
        id: cell.id,
        label: cell.label,
        text: cell.text,
        x,
        y,
        w,
        h,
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
        gridRow: cell.row,
        gridCol: cell.col,
        gridRowSpan: cell.rowSpan,
        gridColSpan: cell.colSpan,
      } satisfies TitleBlockCell
    })
    .sort((a, b) => a.y - b.y || a.x - b.x)
}

export function resolveTitleBlockCells(template: SheetTemplate): TitleBlockCell[] {
  const titleBlock = template.titleBlock
  if (titleBlock.layoutMode === 'grid' && titleBlock.grid) {
    return gridToAbsoluteCells(titleBlock.grid)
  }
  return titleBlock.cells
}
