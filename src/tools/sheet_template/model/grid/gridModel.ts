/**
 * 图签网格模型：轨道 ↔ 绝对坐标互转、同矩形合并、cell 镜像同步与旧模板迁移。
 *
 * 纯函数，不依赖 vue；所有函数只操作传入的 grid / template。
 */
import type {
  GridCell,
  GridTrack,
  SheetTemplate,
  TitleBlockCell,
  TitleBlockGrid,
} from '../../plot/types/model'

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
