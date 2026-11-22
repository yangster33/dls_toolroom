/**
 * 网格选区：范围、锚点、拖选、方向键导航与派生状态。
 *
 * 只改选中范围，不改文档；选中结果通过回调交给 facade 转 emit。
 */
import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import type { GridCell, TitleBlockGrid } from '../../model/types/model'
import type { GridRange } from '../../model/grid/gridOps'
import type { GridSelectionApi } from '../gridContext'

export interface GridSelectionOptions {
  grid: ComputedRef<TitleBlockGrid>
  selectedCellId: Ref<string | null>
  onSelectCell: (id: string | null) => void
  onSelectCells: (ids: string[]) => void
}

export function useGridSelection(options: GridSelectionOptions): GridSelectionApi {
  const { grid, selectedCellId, onSelectCell, onSelectCells } = options

  const selection = ref<GridRange>({ row: 0, col: 0, rowSpan: 1, colSpan: 1 })
  const anchor = ref<{ row: number; col: number } | null>(null)
  const dragging = ref(false)

  const currentCell = computed(
    () => grid.value.cells.find((item) => item.id === selectedCellId.value) ?? null,
  )
  const currentCellId = computed(() => currentCell.value?.id ?? null)
  const sortedCells = computed(() =>
    [...grid.value.cells].sort((a, b) => a.row - b.row || a.col - b.col),
  )
  const canMerge = computed(() => {
    const range = selection.value
    if (range.rowSpan === 1 && range.colSpan === 1) return false
    const cell = currentCell.value
    if (
      cell &&
      cell.row === range.row &&
      cell.col === range.col &&
      cell.rowSpan === range.rowSpan &&
      cell.colSpan === range.colSpan
    ) {
      return false
    }
    return true
  })
  const canSplit = computed(() => {
    const cell = currentCell.value
    return Boolean(cell && (cell.rowSpan > 1 || cell.colSpan > 1))
  })
  const emptySlots = computed(() => {
    const slots: Array<{ row: number; col: number }> = []
    for (let row = 0; row < grid.value.rows.length; row += 1) {
      for (let col = 0; col < grid.value.columns.length; col += 1) {
        if (!findCellAt(row, col)) slots.push({ row, col })
      }
    }
    return slots
  })
  const selectionStyle = computed(() => ({
    gridColumn: `${selection.value.col + 2} / span ${selection.value.colSpan}`,
    gridRow: `${selection.value.row + 2} / span ${selection.value.rowSpan}`,
  }))

  function findCellAt(row: number, col: number): GridCell | null {
    return (
      grid.value.cells.find(
        (cell) =>
          row >= cell.row &&
          row < cell.row + cell.rowSpan &&
          col >= cell.col &&
          col < cell.col + cell.colSpan,
      ) ?? null
    )
  }

  function isSelected(cell: GridCell): boolean {
    const range = selection.value
    return (
      cell.row === range.row &&
      cell.col === range.col &&
      cell.rowSpan === range.rowSpan &&
      cell.colSpan === range.colSpan
    )
  }

  function selectedIds(): string[] {
    const range = selection.value
    return grid.value.cells
      .filter(
        (cell) =>
          cell.row < range.row + range.rowSpan &&
          cell.row + cell.rowSpan > range.row &&
          cell.col < range.col + range.colSpan &&
          cell.col + cell.colSpan > range.col,
      )
      .map((cell) => cell.id)
  }

  function emitSelection(): void {
    onSelectCells(selectedIds())
  }

  function selectCell(cell: GridCell): void {
    selection.value = { row: cell.row, col: cell.col, rowSpan: cell.rowSpan, colSpan: cell.colSpan }
    onSelectCell(cell.id)
    emitSelection()
  }

  function onCellDown(event: PointerEvent, cell: GridCell): void {
    const extend = event.shiftKey || event.ctrlKey || event.metaKey
    if (extend && anchor.value) {
      const rowStart = Math.min(anchor.value.row, cell.row)
      const colStart = Math.min(anchor.value.col, cell.col)
      const rowEnd = Math.max(anchor.value.row + 1, cell.row + cell.rowSpan)
      const colEnd = Math.max(anchor.value.col + 1, cell.col + cell.colSpan)
      selection.value = {
        row: rowStart,
        col: colStart,
        rowSpan: rowEnd - rowStart,
        colSpan: colEnd - colStart,
      }
      onSelectCell(cell.id)
      emitSelection()
      return
    }
    anchor.value = { row: cell.row, col: cell.col }
    dragging.value = true
    selectCell(cell)
    window.addEventListener('pointerup', endDrag, { once: true })
  }

  function onCellEnter(cell: GridCell): void {
    if (!dragging.value || !anchor.value) return
    const rowStart = Math.min(anchor.value.row, cell.row)
    const colStart = Math.min(anchor.value.col, cell.col)
    const rowEnd = Math.max(anchor.value.row + 1, cell.row + cell.rowSpan)
    const colEnd = Math.max(anchor.value.col + 1, cell.col + cell.colSpan)
    selection.value = {
      row: rowStart,
      col: colStart,
      rowSpan: rowEnd - rowStart,
      colSpan: colEnd - colStart,
    }
    emitSelection()
  }

  function endDrag(): void {
    dragging.value = false
  }

  function moveSelection(deltaRow: number, deltaCol: number): void {
    const current = selection.value
    if (deltaRow !== 0) {
      let row = deltaRow > 0 ? current.row + current.rowSpan : current.row - 1
      while (row >= 0 && row < grid.value.rows.length) {
        const cell = findCellAt(row, current.col)
        if (cell) {
          selectCell(cell)
          return
        }
        row += deltaRow > 0 ? 1 : -1
      }
      return
    }
    let col = deltaCol > 0 ? current.col + current.colSpan : current.col - 1
    while (col >= 0 && col < grid.value.columns.length) {
      const cell = findCellAt(current.row, col)
      if (cell) {
        selectCell(cell)
        return
      }
      col += deltaCol > 0 ? 1 : -1
    }
  }

  // 外部选中（画布点选 / 撤销清空）回填到选区；多选范围内不打断
  watch(
    () => selectedCellId.value,
    (id) => {
      if (!id) return
      const cell = grid.value.cells.find((item) => item.id === id)
      if (!cell) return
      const current = selection.value
      const withinCurrent =
        cell.row >= current.row &&
        cell.row + cell.rowSpan <= current.row + current.rowSpan &&
        cell.col >= current.col &&
        cell.col + cell.colSpan <= current.col + current.colSpan
      if (withinCurrent && (current.rowSpan > 1 || current.colSpan > 1)) return
      selection.value = {
        row: cell.row,
        col: cell.col,
        rowSpan: cell.rowSpan,
        colSpan: cell.colSpan,
      }
    },
    { immediate: true },
  )

  return {
    selection,
    currentCellId,
    currentCell,
    canMerge,
    canSplit,
    sortedCells,
    emptySlots,
    selectionStyle,
    isSelected,
    selectCell,
    onCellDown,
    onCellEnter,
    findCellAt,
    moveSelection,
  }
}
