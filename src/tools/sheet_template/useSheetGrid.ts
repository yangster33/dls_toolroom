/**
 * 图框图签的网格编辑（从 SheetTemplatePage.vue 抽出）。
 *
 * 负责行列增删、合并拆分、尺寸调整、自适应与归一化。
 */
import type { ComputedRef, Ref } from 'vue'
import {
  autoFitGridColumns,
  autoFitGridRows,
  deleteGridColumn,
  deleteGridRow,
  equalizeGridColumns,
  equalizeGridRows,
  insertGridColumn,
  insertGridRow,
  mergeGridCells,
  normalizeGrid,
  splitGridCell,
  syncCellsFromGrid,
} from './model/grid'
import type { GridCell, SheetDocument, TitleBlockGrid } from './model/types/model'
import type { GridRange } from './model/grid'
import { createGridCell } from './grid/gridFactory'
import { useSheetGridCells } from './grid/useSheetGridCells'

export interface SheetGridOptions {
  doc: Ref<SheetDocument>
  selectedCellId: Ref<string | null>
  selectedCellIds: Ref<string[]>
  selectedGridCell: ComputedRef<GridCell | null>
  centerTab: Ref<'grid' | 'preview'>
  mutate: (fn: () => boolean | void) => void
  flash: (message: string) => void
}

export function useSheetGrid(options: SheetGridOptions) {
  const { doc, selectedCellId, selectedCellIds, selectedGridCell, centerTab, mutate, flash } =
    options

  function selectGridCell(id: string | null): void {
    selectedCellId.value = id
    selectedCellIds.value = id ? [id] : []
  }

  function gridOf(): TitleBlockGrid | null {
    return doc.value.template.titleBlock.grid ?? null
  }

  function withGrid(fn: (grid: TitleBlockGrid) => void, message?: string): void {
    const grid = gridOf()
    if (!grid) {
      flash('当前不是网格模式')
      return
    }
    mutate(() => {
      fn(grid)
      syncCellsFromGrid(doc.value.template)
      if (message) flash(message)
    })
  }

  function splitCellsAcrossRow(grid: TitleBlockGrid, index: number): number {
    const additions: GridCell[] = []
    let count = 0
    for (const cell of grid.cells) {
      if (cell.row < index && cell.row + cell.rowSpan > index) {
        const bottomSpan = cell.row + cell.rowSpan - index
        cell.rowSpan = index - cell.row
        additions.push({
          ...cell,
          id: `${cell.id}-split-${index}`,
          row: index,
          rowSpan: bottomSpan,
          label: undefined,
          text: undefined,
        })
        count += 1
      }
    }
    grid.cells.push(...additions)
    return count
  }

  function splitCellsAcrossColumn(grid: TitleBlockGrid, index: number): number {
    const additions: GridCell[] = []
    let count = 0
    for (const cell of grid.cells) {
      if (cell.col < index && cell.col + cell.colSpan > index) {
        const rightSpan = cell.col + cell.colSpan - index
        cell.colSpan = index - cell.col
        additions.push({
          ...cell,
          id: `${cell.id}-split-${index}`,
          col: index,
          colSpan: rightSpan,
          label: undefined,
          text: undefined,
        })
        count += 1
      }
    }
    grid.cells.push(...additions)
    return count
  }

  function gridInsertRow(index: number): void {
    const grid = gridOf()
    if (!grid) return
    const selected = selectedGridCell.value
    mutate(() => {
      const split = splitCellsAcrossRow(grid, index)
      insertGridRow(grid, index)
      normalizeGrid(grid, doc.value.template.titleBlock.width, doc.value.template.titleBlock.height)
      const cell = createGridCell(index, selected?.col ?? 0, 1, selected?.colSpan ?? 1)
      grid.cells.push(cell)
      selectGridCell(cell.id)
      syncCellsFromGrid(doc.value.template)
      flash(split > 0 ? '已插入行并创建新单元格（跨行合并单元格已拆分）' : '已插入行并创建新单元格')
    })
  }

  function gridDeleteRow(index: number): void {
    withGrid((grid) => {
      deleteGridRow(grid, index)
      normalizeGrid(grid, doc.value.template.titleBlock.width, doc.value.template.titleBlock.height)
    }, '已删除行')
  }

  function gridInsertColumn(index: number): void {
    const grid = gridOf()
    if (!grid) return
    const selected = selectedGridCell.value
    mutate(() => {
      const split = splitCellsAcrossColumn(grid, index)
      insertGridColumn(grid, index)
      normalizeGrid(grid, doc.value.template.titleBlock.width, doc.value.template.titleBlock.height)
      const cell = createGridCell(selected?.row ?? 0, index, selected?.rowSpan ?? 1, 1)
      grid.cells.push(cell)
      selectGridCell(cell.id)
      syncCellsFromGrid(doc.value.template)
      flash(split > 0 ? '已插入列并创建新单元格（跨列合并单元格已拆分）' : '已插入列并创建新单元格')
    })
  }

  function gridDeleteColumn(index: number): void {
    withGrid((grid) => {
      deleteGridColumn(grid, index)
      normalizeGrid(grid, doc.value.template.titleBlock.width, doc.value.template.titleBlock.height)
    }, '已删除列')
  }

  function gridUpdateCellText(cellId: string, value: string, target: 'label' | 'text'): void {
    const grid = gridOf()
    if (!grid) return
    mutate(() => {
      const cell = grid.cells.find((item) => item.id === cellId)
      if (!cell) return false
      if (target === 'text') cell.text = value
      else cell.label = value
      syncCellsFromGrid(doc.value.template)
    })
  }

  function gridMerge(range: GridRange): void {
    const grid = gridOf()
    if (!grid) return
    mutate(() => {
      const result = mergeGridCells(grid, range)
      if (!result.ok) {
        flash(result.reason ?? '无法合并')
        return false
      }
      if (result.cell) selectGridCell(result.cell.id)
      syncCellsFromGrid(doc.value.template)
    })
  }

  function gridSplit(cellId: string | null): void {
    if (!cellId) return
    const grid = gridOf()
    const cell = grid?.cells.find((item) => item.id === cellId)
    if (!cell) return
    if (cell.rowSpan === 1 && cell.colSpan === 1) {
      flash('该单元格不是合并单元格')
      return
    }
    withGrid((gridValue) => {
      splitGridCell(gridValue, cellId)
      selectGridCell(null)
    }, '已拆分单元格')
  }

  function gridResizeColumn(index: number, size: number): void {
    const grid = gridOf()
    const track = grid?.columns[index]
    if (track) track.size = Math.max(2, Math.round(size * 10) / 10)
  }

  function gridResizeRow(index: number, size: number): void {
    const grid = gridOf()
    const track = grid?.rows[index]
    if (track) track.size = Math.max(2, Math.round(size * 10) / 10)
  }

  function gridEqualizeColumns(): void {
    withGrid((grid) => equalizeGridColumns(grid, doc.value.template.titleBlock.width), '已等宽列')
  }

  function gridEqualizeRows(): void {
    withGrid((grid) => equalizeGridRows(grid, doc.value.template.titleBlock.height), '已等高行')
  }

  function gridAutoFit(): void {
    const grid = gridOf()
    if (!grid) return
    const bodySize = doc.value.template.styles.textStyles.body?.fontSize ?? 5
    withGrid((gridValue) => {
      autoFitGridColumns(
        gridValue,
        doc.value.template.titleBlock.width,
        doc.value.template.styles.fontFamily,
        bodySize,
      )
      autoFitGridRows(gridValue, doc.value.template.titleBlock.height, bodySize)
    }, '已按内容自适应')
  }

  function gridNormalize(): void {
    withGrid(
      (grid) =>
        normalizeGrid(
          grid,
          doc.value.template.titleBlock.width,
          doc.value.template.titleBlock.height,
        ),
      '已归一化到图签尺寸',
    )
  }

  function setCenterTab(tab: 'grid' | 'preview'): void {
    centerTab.value = tab
  }

  const cells = useSheetGridCells({
    doc,
    mutate,
    flash,
    selectGridCell,
  })

  return {
    withGrid,
    gridInsertRow,
    gridDeleteRow,
    gridInsertColumn,
    gridDeleteColumn,
    gridUpdateCellText,
    gridMerge,
    gridSplit,
    gridResizeColumn,
    gridResizeRow,
    gridEqualizeColumns,
    gridEqualizeRows,
    gridAutoFit,
    gridNormalize,
    setCenterTab,
    ...cells,
  }
}
