<template>
  <div class="grid-scroll">
    <div ref="tableRef" class="grid-table" :style="gridStyle" tabindex="0" @keydown="onGridKeydown">
      <div class="grid-corner" :style="{ gridColumn: 1, gridRow: 1 }"></div>

      <div
        v-for="(column, index) in grid.columns"
        :key="`col-${column.id}`"
        class="grid-col-header"
        :style="{ gridColumn: index + 2, gridRow: 1 }"
      >
        <span>{{ columnName(index) }}</span>
        <span
          class="resize-handle resize-col"
          title="拖动调整列宽"
          @pointerdown.stop.prevent="startResizeColumn($event, index)"
        ></span>
      </div>

      <div
        v-for="(row, index) in grid.rows"
        :key="`row-${row.id}`"
        class="grid-row-header"
        :style="{ gridColumn: 1, gridRow: index + 2 }"
      >
        <span>{{ index + 1 }}</span>
        <span
          class="resize-handle resize-row"
          title="拖动调整行高"
          @pointerdown.stop.prevent="startResizeRow($event, index)"
        ></span>
      </div>

      <div
        v-for="cell in sortedCells"
        :key="cell.id"
        class="grid-cell"
        :class="{
          selected: isSelected(cell),
          merged: cell.rowSpan > 1 || cell.colSpan > 1,
          'no-border': cell.border === false,
          inline: cellTypography(cell).inline,
        }"
        :style="cellStyle(cell)"
        :title="cellTitle(cell)"
        @pointerdown.stop.prevent="handleCellDown($event, cell)"
        @pointerenter="onCellEnter(cell)"
        @dblclick.stop.prevent="startEdit(cell)"
      >
        <input
          v-if="editingCellId === cell.id"
          v-model="editingValue"
          class="cell-editor"
          :style="valueStyle(cell)"
          @pointerdown.stop
          @click.stop
          @keydown.enter.prevent="commitEdit"
          @keydown.esc.prevent="cancelEdit"
          @blur="commitEdit"
        />
        <template v-else>
          <span
            v-if="cell.label && cellTypography(cell).showLabel"
            class="cell-label"
            :style="labelStyle(cell)"
            >{{ cell.label }}</span
          >
          <span v-if="cell.text" class="cell-value" :style="valueStyle(cell)">{{
            cellValue(cell)
          }}</span>
        </template>
      </div>

      <div
        v-for="slot in emptySlots"
        :key="`empty-${slot.row}-${slot.col}`"
        class="grid-empty-slot"
        :style="{ gridColumn: slot.col + 2, gridRow: slot.row + 2 }"
        title="双击添加单元格"
        @dblclick.stop.prevent="actions.addCellAt(slot.row, slot.col)"
      >
        <span>+</span>
      </div>

      <div class="grid-selection" :style="selectionStyle" pointer-events="none"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { GridCell, SheetTemplate } from '../model/types/model'
import { resolveCellTypography } from '../model/layout/cellTypography'
import { columnName } from '../sheetGridLabels'
import { useSheetGridContext } from './gridContext'
import { useGridResize } from './composables/useGridResize'

const props = defineProps<{ template: SheetTemplate }>()
const { grid, scale, actions, selectionApi } = useSheetGridContext()
const { selection, sortedCells, emptySlots, selectionStyle, isSelected, onCellDown, onCellEnter } =
  selectionApi

const tableRef = ref<HTMLElement | null>(null)
const editingCellId = ref<string | null>(null)
const editingValue = ref('')

const gridStyle = computed(() => ({
  gridTemplateColumns: `30px ${grid.value.columns
    .map((column) => `${Math.max(22, column.size * scale.value)}px`)
    .join(' ')}`,
  gridTemplateRows: `26px ${grid.value.rows
    .map((row) => `${Math.max(22, row.size * scale.value)}px`)
    .join(' ')}`,
}))

const { startResizeColumn, startResizeRow } = useGridResize({
  grid,
  scale,
  onBeginEdit: actions.beginEdit,
  onEndEdit: actions.endEdit,
  onResizeColumn: actions.resizeColumn,
  onResizeRow: actions.resizeRow,
})

function handleCellDown(event: PointerEvent, cell: GridCell): void {
  onCellDown(event, cell)
  tableRef.value?.focus()
}

function cellValue(cell: GridCell): string {
  return cell.text ?? cell.label ?? ''
}

function cellTitle(cell: GridCell): string {
  return (
    [cell.label ? `预设：${cell.label}` : '', cell.text ?? ''].filter(Boolean).join(' · ') ||
    cell.id
  )
}

function startEdit(cell: GridCell, initialValue?: string, selectAll = true): void {
  editingCellId.value = cell.id
  editingValue.value = initialValue ?? cell.text ?? cell.label ?? ''
  nextTick(() => {
    const input = document.querySelector('.cell-editor') as HTMLInputElement | null
    if (!input) return
    input.focus()
    if (selectAll) input.select()
    else input.setSelectionRange(input.value.length, input.value.length)
  })
}

function commitEdit(): void {
  const id = editingCellId.value
  if (!id) return
  const cell = grid.value.cells.find((item) => item.id === id)
  const value = editingValue.value
  editingCellId.value = null
  editingValue.value = ''
  if (!cell) return
  // 预设格（有 label 无 text）写回 label，避免 label + text 重复
  if (cell.text !== undefined || cell.label === undefined) {
    actions.updateCellText(id, value, 'text')
  } else {
    actions.updateCellText(id, value, 'label')
  }
}

function cancelEdit(): void {
  editingCellId.value = null
  editingValue.value = ''
}

function onGridKeydown(event: KeyboardEvent): void {
  if (
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement ||
    event.target instanceof HTMLSelectElement
  ) {
    return
  }
  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
    const cell = selectionApi.findCellAt(selection.value.row, selection.value.col)
    if (cell) {
      event.preventDefault()
      event.stopPropagation()
      startEdit(cell, event.key, false)
    }
    return
  }
  let deltaRow = 0
  let deltaCol = 0
  if (event.key === 'ArrowLeft') deltaCol = -1
  else if (event.key === 'ArrowRight') deltaCol = 1
  else if (event.key === 'ArrowUp') deltaRow = -1
  else if (event.key === 'ArrowDown') deltaRow = 1
  else return
  event.preventDefault()
  event.stopPropagation()
  selectionApi.moveSelection(deltaRow, deltaCol)
}

function cellTypography(cell: GridCell) {
  const cellWidth = grid.value.columns
    .slice(cell.col, cell.col + cell.colSpan)
    .reduce((sum, column) => sum + column.size, 0)
  const cellHeight = grid.value.rows
    .slice(cell.row, cell.row + cell.rowSpan)
    .reduce((sum, row) => sum + row.size, 0)
  // 与 buildSheetLayout 同源：同一份字号、标签缩放与 inline 判定
  const typography = resolveCellTypography(cell, {
    template: props.template,
    width: cellWidth,
    height: cellHeight,
  })
  return {
    fontFamily: typography.fontFamily,
    fontSize: typography.fontSize * scale.value,
    labelFontSize: typography.labelFont * scale.value,
    fontWeight: typography.bold ? '700' : '400',
    lineHeight: typography.style.lineHeight,
    align: typography.align,
    valign: typography.valign,
    labelAlign: typography.labelAlign,
    valueAlign: typography.valueAlign,
    showLabel: typography.showLabel,
    inline: typography.canInline,
  }
}

function cellStyle(cell: GridCell): Record<string, string> {
  const typography = cellTypography(cell)
  return {
    gridColumn: `${cell.col + 2} / span ${cell.colSpan}`,
    gridRow: `${cell.row + 2} / span ${cell.rowSpan}`,
    flexDirection: typography.inline ? 'row' : 'column',
    justifyContent: typography.inline
      ? 'space-between'
      : typography.valign === 'top'
        ? 'flex-start'
        : typography.valign === 'bottom'
          ? 'flex-end'
          : 'center',
    alignItems: typography.inline
      ? 'center'
      : typography.align === 'left'
        ? 'flex-start'
        : typography.align === 'right'
          ? 'flex-end'
          : 'center',
    textAlign: typography.align,
    fontFamily: typography.fontFamily,
  }
}

function valueStyle(cell: GridCell): Record<string, string> {
  const typography = cellTypography(cell)
  return {
    fontFamily: typography.fontFamily,
    fontSize: `${typography.fontSize}px`,
    fontWeight: typography.fontWeight,
    lineHeight: String(typography.lineHeight),
    textAlign: typography.valueAlign,
  }
}

function labelStyle(cell: GridCell): Record<string, string> {
  const typography = cellTypography(cell)
  return {
    fontFamily: typography.fontFamily,
    fontSize: `${typography.labelFontSize}px`,
    fontWeight: '400',
    lineHeight: '1.2',
    textAlign: typography.labelAlign,
  }
}
</script>

<style scoped>
.grid-scroll {
  flex: 1;
  overflow: auto;
  padding: 14px;
  background: var(--color-base-200);
}
.grid-table {
  position: relative;
  display: grid;
  width: max-content;
  min-width: 100%;
  background: var(--color-base-100);
  border: 1px solid var(--sheet-cell-line);
  user-select: none;
  outline: none;
}
.grid-table:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.grid-corner {
  background: var(--color-base-200);
  border-right: 1px solid var(--sheet-cell-line);
  border-bottom: 1px solid var(--sheet-cell-line);
}
.grid-col-header,
.grid-row-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-base-200);
  color: var(--text-muted);
  font-size: 9px;
  font-family: var(--font-mono);
}
.grid-col-header {
  border-right: 1px solid var(--sheet-cell-line);
  border-bottom: 1px solid var(--sheet-cell-line);
}
.grid-row-header {
  border-right: 1px solid var(--sheet-cell-line);
  border-bottom: 1px solid var(--sheet-cell-line);
}
.resize-handle {
  position: absolute;
  z-index: 3;
}
.resize-col {
  top: 0;
  right: -3px;
  width: 6px;
  height: 100%;
  cursor: col-resize;
}
.resize-row {
  left: 0;
  bottom: -3px;
  width: 100%;
  height: 6px;
  cursor: row-resize;
}
.resize-handle:hover {
  background: color-mix(in oklab, var(--color-primary) 30%, transparent);
}
.grid-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  min-width: 0;
  min-height: 0;
  padding: 2px 3px;
  overflow: hidden;
  border-right: 1px solid var(--sheet-cell-line);
  border-bottom: 1px solid var(--sheet-cell-line);
  background: var(--color-base-100);
  color: var(--color-base-content);
  font-size: 9px;
  line-height: 1.25;
  cursor: pointer;
}
.grid-empty-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 0;
  color: transparent;
  border-right: 1px dashed transparent;
  border-bottom: 1px dashed transparent;
  cursor: cell;
}
.grid-empty-slot:hover {
  color: var(--color-primary);
  background: color-mix(in oklab, var(--color-primary) 8%, var(--color-base-100));
  border-right-color: color-mix(in oklab, var(--color-primary) 30%, var(--color-base-300));
  border-bottom-color: color-mix(in oklab, var(--color-primary) 30%, var(--color-base-300));
}
.grid-empty-slot span {
  font-size: 13px;
  font-weight: 300;
  line-height: 1;
}
.grid-cell:hover {
  background: color-mix(in oklab, var(--color-primary) 6%, var(--color-base-100));
}
.grid-cell.selected {
  background: color-mix(in oklab, var(--color-primary) 14%, var(--color-base-100));
}
.grid-cell.merged {
  background: color-mix(in oklab, var(--color-warning) 18%, var(--color-base-100));
}
.grid-cell.no-border {
  border-right-style: dashed;
  border-bottom-style: dashed;
  border-right-color: color-mix(in oklab, var(--color-base-content) 18%, transparent);
  border-bottom-color: color-mix(in oklab, var(--color-base-content) 18%, transparent);
}
.grid-cell.inline {
  gap: 2px;
  padding-inline: 3px;
}
.grid-cell.inline .cell-label,
.grid-cell.inline .cell-value {
  white-space: nowrap;
  overflow: visible;
  text-overflow: clip;
}
.grid-cell.inline .cell-value {
  text-align: right;
}
.cell-label {
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.cell-value {
  color: var(--color-base-content);
  white-space: normal;
  overflow-wrap: anywhere;
  overflow: hidden;
  max-width: 100%;
}
.cell-editor {
  width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 20px;
  padding: 0 2px;
  border: 1px solid var(--color-primary);
  border-radius: 2px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  font-family: inherit;
  outline: none;
  text-align: center;
}
.grid-selection {
  border: 2px solid var(--color-primary);
  background: color-mix(in oklab, var(--color-primary) 6%, transparent);
  pointer-events: none;
  z-index: 2;
}
</style>
