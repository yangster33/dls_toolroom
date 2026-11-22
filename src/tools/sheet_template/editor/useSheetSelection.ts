/**
 * 选中态：选中 id、派生的单元格对象、多选判定与「第 N 行 · 列」提示。
 *
 * 只读文档，不改文档；所有写操作由 cellEdit / grid 命令负责。
 */
import { computed, ref, type Ref } from 'vue'
import type { GridCell, SheetDocument, TitleBlockCell } from '../model/types/model'
import { resolveTitleBlockCells } from '../model/grid'
import { columnName } from '../sheetGridLabels'

export function useSheetSelection(options: { doc: Ref<SheetDocument> }) {
  const { doc } = options
  const selectedCellId = ref<string | null>(null)
  const selectedCellIds = ref<string[]>([])

  const titleBlockCells = computed(() => resolveTitleBlockCells(doc.value.template))
  const selectedCell = computed<TitleBlockCell | null>(
    () => titleBlockCells.value.find((cell) => cell.id === selectedCellId.value) ?? null,
  )
  const selectedGridCell = computed<GridCell | null>(
    () =>
      doc.value.template.titleBlock.grid?.cells.find((cell) => cell.id === selectedCellId.value) ??
      null,
  )
  const editCell = computed<GridCell | TitleBlockCell | null>(
    () => selectedGridCell.value ?? selectedCell.value,
  )
  const selectedCells = computed<(GridCell | TitleBlockCell)[]>(() => {
    const ids = new Set(selectedCellIds.value)
    if (!ids.size) return editCell.value ? [editCell.value] : []
    const gridCells = doc.value.template.titleBlock.grid?.cells
    if (gridCells?.length) {
      const matched = gridCells.filter((cell) => ids.has(cell.id))
      if (matched.length) return matched
    }
    return titleBlockCells.value.filter((cell) => ids.has(cell.id))
  })
  const isMultiSelection = computed(() => selectedCells.value.length > 1)
  const selectedCellPosition = computed(() => {
    if (isMultiSelection.value) return `已选 ${selectedCells.value.length} 个单元格`
    const gridCell = selectedGridCell.value
    if (gridCell) return `第 ${gridCell.row + 1} 行 · ${columnName(gridCell.col)} 列`
    const cell = selectedCell.value
    return cell ? `X ${cell.x} · Y ${cell.y}` : ''
  })

  function selectCell(id: string | null): void {
    selectedCellId.value = id
    selectedCellIds.value = id ? [id] : []
  }

  function selectCells(ids: string[]): void {
    selectedCellIds.value = ids
    if (!ids.length) {
      selectedCellId.value = null
      return
    }
    if (!selectedCellId.value || !ids.includes(selectedCellId.value)) {
      selectedCellId.value = ids[0] ?? null
    }
  }

  return {
    selectedCellId,
    selectedCellIds,
    titleBlockCells,
    selectedCell,
    selectedGridCell,
    selectedCells,
    isMultiSelection,
    editCell,
    selectedCellPosition,
    selectCell,
    selectCells,
  }
}
