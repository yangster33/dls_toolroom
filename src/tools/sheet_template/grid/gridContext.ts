/**
 * 网格编辑器的注入上下文：动作 + 选中状态 + 缩放。
 *
 * 工具条与表格都从 `inject` 取动作，直接调用；facade 只把动作转成 emit，
 * 避免「子组件 emit → facade 再 emit」的二次转发层。
 */
import { inject, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import type { GridCell, TitleBlockGrid } from '../model/types/model'
import type { GridRange } from '../model/grid/gridOps'

export interface SheetGridActions {
  selectCell: (id: string | null) => void
  selectCells: (ids: string[]) => void
  beginEdit: () => void
  endEdit: () => void
  insertRow: (index: number, position: 'above' | 'below') => void
  deleteRow: (index: number) => void
  insertColumn: (index: number, position: 'left' | 'right') => void
  deleteColumn: (index: number) => void
  merge: (range: GridRange) => void
  split: (cellId: string | null) => void
  resizeColumn: (index: number, size: number) => void
  resizeRow: (index: number, size: number) => void
  equalizeColumns: () => void
  equalizeRows: () => void
  autoFit: () => void
  normalize: () => void
  addCellAt: (row: number, col: number) => void
  updateCellText: (cellId: string, value: string, target: 'label' | 'text') => void
}

export interface GridSelectionApi {
  selection: Ref<GridRange>
  currentCellId: ComputedRef<string | null>
  currentCell: ComputedRef<GridCell | null>
  canMerge: ComputedRef<boolean>
  canSplit: ComputedRef<boolean>
  sortedCells: ComputedRef<GridCell[]>
  emptySlots: ComputedRef<Array<{ row: number; col: number }>>
  selectionStyle: ComputedRef<Record<string, string>>
  isSelected: (cell: GridCell) => boolean
  selectCell: (cell: GridCell) => void
  onCellDown: (event: PointerEvent, cell: GridCell) => void
  onCellEnter: (cell: GridCell) => void
  findCellAt: (row: number, col: number) => GridCell | null
  moveSelection: (deltaRow: number, deltaCol: number) => void
}

export interface SheetGridContext {
  actions: SheetGridActions
  grid: ComputedRef<TitleBlockGrid>
  selectionApi: GridSelectionApi
  scale: Ref<number>
  setScale: (next: number) => void
}

export const SHEET_GRID_KEY: InjectionKey<SheetGridContext> = Symbol('sheet-grid-context')

export function useSheetGridContext(): SheetGridContext {
  const context = inject(SHEET_GRID_KEY)
  if (!context) throw new Error('网格编辑器上下文未注入')
  return context
}
