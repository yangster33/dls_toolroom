<template>
  <div class="grid-editor">
    <GridToolbar />
    <GridTable :template="template" />

    <div class="grid-footer">
      <span
        >已选 {{ selectionApi.selection.value.rowSpan }} 行 ×
        {{ selectionApi.selection.value.colSpan }} 列 · 行
        {{ selectionApi.selection.value.row + 1 }}，列
        {{ columnName(selectionApi.selection.value.col) }}</span
      >
      <span>Shift+点击或按住拖动选择多个单元格；拖动列标/行号右侧手柄调整宽高。</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, provide, ref, toRef } from 'vue'
import type { GridRange } from './model/grid'
import type { SheetTemplate } from './model/types/model'
import { SHEET_GRID_KEY, type SheetGridActions, type SheetGridContext } from './grid/gridContext'
import { useGridSelection } from './grid/composables/useGridSelection'
import { columnName } from './sheetGridLabels'
import GridToolbar from './grid/GridToolbar.vue'
import GridTable from './grid/GridTable.vue'

const props = defineProps<{
  template: SheetTemplate
  selectedCellId: string | null
}>()

const emit = defineEmits<{
  (e: 'select-cell', id: string | null): void
  (e: 'select-cells', ids: string[]): void
  (e: 'begin-edit'): void
  (e: 'end-edit'): void
  (e: 'insert-row', index: number, position: 'above' | 'below'): void
  (e: 'delete-row', index: number): void
  (e: 'insert-column', index: number, position: 'left' | 'right'): void
  (e: 'delete-column', index: number): void
  (e: 'merge', range: GridRange): void
  (e: 'split', cellId: string | null): void
  (e: 'resize-column', index: number, size: number): void
  (e: 'resize-row', index: number, size: number): void
  (e: 'equalize-columns'): void
  (e: 'equalize-rows'): void
  (e: 'auto-fit'): void
  (e: 'normalize'): void
  (e: 'add-cell-at', row: number, col: number): void
  (e: 'update-cell-text', cellId: string, value: string, target: 'label' | 'text'): void
}>()

const grid = computed(() => props.template.titleBlock.grid!)
const scale = ref(4)

function setScale(next: number): void {
  scale.value = Math.min(8, Math.max(2, Math.round(next)))
}

/** 子组件通过 inject 直接调这些动作，facade 只做「动作 → emit」这一层。 */
const actions: SheetGridActions = {
  selectCell: (id) => emit('select-cell', id),
  selectCells: (ids) => emit('select-cells', ids),
  beginEdit: () => emit('begin-edit'),
  endEdit: () => emit('end-edit'),
  insertRow: (index, position) => emit('insert-row', index, position),
  deleteRow: (index) => emit('delete-row', index),
  insertColumn: (index, position) => emit('insert-column', index, position),
  deleteColumn: (index) => emit('delete-column', index),
  merge: (range) => emit('merge', range),
  split: (cellId) => emit('split', cellId),
  resizeColumn: (index, size) => emit('resize-column', index, size),
  resizeRow: (index, size) => emit('resize-row', index, size),
  equalizeColumns: () => emit('equalize-columns'),
  equalizeRows: () => emit('equalize-rows'),
  autoFit: () => emit('auto-fit'),
  normalize: () => emit('normalize'),
  addCellAt: (row, col) => emit('add-cell-at', row, col),
  updateCellText: (cellId, value, target) => emit('update-cell-text', cellId, value, target),
}

const selectionApi = useGridSelection({
  grid,
  selectedCellId: toRef(props, 'selectedCellId'),
  onSelectCell: actions.selectCell,
  onSelectCells: actions.selectCells,
})

const context: SheetGridContext = { actions, grid, selectionApi, scale, setScale }
provide(SHEET_GRID_KEY, context)
</script>

<style scoped>
.grid-editor {
  display: flex;
  flex-direction: column;
  min-height: 520px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  border: 1px solid var(--color-base-300);
  border-radius: var(--radius-box, 0.25rem);
  overflow: hidden;
}
.grid-footer {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 10px;
  border-top: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  font-size: 9px;
  color: var(--text-muted);
}
</style>
