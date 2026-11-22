/**
 * 单元格命令：在空位新增、指定位置新增、复制当前格。
 *
 * 只处理单元格本身；行列结构命令留在 `useSheetGrid`。
 */
import type { Ref } from 'vue'
import type { GridCell, SheetDocument, TitleBlockCell, TitleBlockGrid } from '../model/types/model'
import { syncCellsFromGrid } from '../sheetTemplate'
import { createGridCell, findFreeSlot, isSlotOccupied } from './gridFactory'

export interface SheetGridCellsOptions {
  doc: Ref<SheetDocument>
  mutate: (fn: () => boolean | void) => void
  flash: (message: string) => void
  selectGridCell: (id: string | null) => void
}

export function useSheetGridCells(options: SheetGridCellsOptions) {
  const { doc, mutate, flash, selectGridCell } = options

  function gridOf(): TitleBlockGrid | null {
    return doc.value.template.titleBlock.grid ?? null
  }

  function commit(cell: GridCell): void {
    const grid = gridOf()
    if (!grid) return
    mutate(() => {
      grid.cells.push(cell)
      selectGridCell(cell.id)
      syncCellsFromGrid(doc.value.template)
    })
  }

  function addGridCell(): void {
    const grid = gridOf()
    if (!grid) return
    const slot = findFreeSlot(grid)
    if (!slot) {
      flash('没有空位，请先插入行列')
      return
    }
    commit(createGridCell(slot.row, slot.col))
  }

  function gridAddCellAt(row: number, col: number): void {
    const grid = gridOf()
    if (!grid) return
    if (isSlotOccupied(grid, row, col)) {
      flash('该位置已有单元格')
      return
    }
    commit(createGridCell(row, col))
    flash('已添加单元格')
  }

  function duplicateGridCell(current: TitleBlockCell): void {
    const grid = gridOf()
    if (!grid) return
    const slot = findFreeSlot(grid)
    if (!slot) {
      flash('没有空位，请先插入行列')
      return
    }
    const source = grid.cells.find((cell) => cell.id === current.id)
    const base: Partial<GridCell> = source
      ? { ...source }
      : {
          label: current.label,
          text: current.text,
          textStyle: current.textStyle,
          align: current.align,
          valign: current.valign,
          border: current.border,
        }
    commit(
      createGridCell(slot.row, slot.col, 1, 1, {
        ...base,
        id: `${current.id}-copy-${Date.now().toString(36)}`,
      }),
    )
  }

  return { addGridCell, gridAddCellAt, duplicateGridCell }
}
