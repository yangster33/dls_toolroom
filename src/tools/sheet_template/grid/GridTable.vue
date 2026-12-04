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
          :style="inputStyle(cell)"
          @pointerdown.stop
          @click.stop
          @keydown.enter.prevent="commitEdit"
          @keydown.esc.prevent="cancelEdit"
          @blur="commitEdit"
        />
        <template v-else>
          <!-- 文本只给 DOM / e2e / 可访问性；可见文字统一由下方 SVG 叠层绘制 -->
          <span v-if="showLabel(cell)" class="cell-label sr-only">{{ cell.label }}</span>
          <span v-if="cell.text" class="cell-value sr-only">{{ cell.text }}</span>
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

      <!--
        文字叠层：viewBox 取图签矩形原点 + 设计宽高 × 图签 scale，元素尺寸取设计宽高 × px/mm。
        图签统一等比缩放后，两者只差一个比例；即使拖动列宽让轨道和暂时偏离 titleBlock.width，
        文字仍与轨道边界逐 px 对齐。
      -->
      <svg
        class="grid-text-layer"
        :viewBox="textViewBox"
        :style="textLayerStyle"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <text
          v-for="(run, index) in visibleTextRuns"
          :key="`run-${index}`"
          :x="run.x"
          :y="run.y"
          :font-size="run.fontSize"
          :fill="run.color"
          :text-anchor="textAnchor(run.anchor)"
          :dominant-baseline="baselineAttr(run.baseline)"
          :font-weight="run.bold ? 700 : 400"
          :font-family="run.fontFamily || template.styles.fontFamily"
          :data-cell-id="run.cellId"
          :data-group="run.group"
        >
          {{ run.text }}
        </text>
      </svg>

      <div class="grid-selection" :style="selectionStyle" pointer-events="none"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  buildSheetLayout,
  resolveCellTypography,
  type GridCell,
  type SheetTemplate,
  type TextAlign,
  type TextVAlign,
} from '../plot'

import { columnName } from '../sheetGridLabels'
import { useSheetGridContext } from './gridContext'
import { useGridResize } from './composables/useGridResize'

const HEADER_W = 30
const HEADER_H = 26

const props = defineProps<{ template: SheetTemplate }>()
const { grid, scale, actions, selectionApi } = useSheetGridContext()
const { selection, sortedCells, emptySlots, selectionStyle, isSelected, onCellDown, onCellEnter } =
  selectionApi

const tableRef = ref<HTMLElement | null>(null)
const editingCellId = ref<string | null>(null)
const editingValue = ref('')

const layout = computed(() => buildSheetLayout(props.template))
const designWidth = computed(() =>
  grid.value.columns.reduce((sum, column) => sum + Math.max(0, column.size), 0),
)
const designHeight = computed(() =>
  grid.value.rows.reduce((sum, row) => sum + Math.max(0, row.size), 0),
)
const textRuns = computed(() => layout.value.texts.filter((text) => Boolean(text.cellId)))
const visibleTextRuns = computed(() =>
  textRuns.value.filter((text) => text.cellId !== editingCellId.value),
)

const gridStyle = computed(() => ({
  gridTemplateColumns: `${HEADER_W}px ${grid.value.columns
    .map((column) => `${Math.max(0, column.size) * scale.value}px`)
    .join(' ')}`,
  gridTemplateRows: `${HEADER_H}px ${grid.value.rows
    .map((row) => `${Math.max(0, row.size) * scale.value}px`)
    .join(' ')}`,
}))

const titleBlockScale = computed(() => {
  const width = props.template.titleBlock.width
  return width > 0 ? layout.value.titleBlock.w / width : 1
})

const textViewBox = computed(() => {
  // 用“设计宽高 × 图签 scale”而不是 layout.titleBlock 的宽高：
  // 拖动列宽后网格轨道和可能暂时不等于 titleBlock.width，这样叠层仍与轨道逐 px 对齐。
  const titleBlock = layout.value.titleBlock
  const scaleRatio = titleBlockScale.value
  return `${titleBlock.x} ${titleBlock.y} ${designWidth.value * scaleRatio} ${designHeight.value * scaleRatio}`
})

const textLayerStyle = computed(() => ({
  left: `${HEADER_W}px`,
  top: `${HEADER_H}px`,
  width: `${designWidth.value * scale.value}px`,
  height: `${designHeight.value * scale.value}px`,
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

function cellTitle(cell: GridCell): string {
  return (
    [cell.label ? `预设：${cell.label}` : '', cell.text ?? ''].filter(Boolean).join(' · ') ||
    cell.id
  )
}

function showLabel(cell: GridCell): boolean {
  return cell.showLabel !== false && Boolean(cell.label)
}

function textAnchor(anchor: TextAlign): string {
  return anchor === 'left' ? 'start' : anchor === 'right' ? 'end' : 'middle'
}

function baselineAttr(baseline: TextVAlign): string {
  if (baseline === 'top') return 'text-before-edge'
  if (baseline === 'bottom') return 'text-after-edge'
  return 'middle'
}

function spanSize(tracks: Array<{ size: number }>, start: number, span: number): number {
  let total = 0
  for (let index = start; index < start + span && index < tracks.length; index += 1) {
    total += tracks[index]!.size
  }
  return total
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

function cellStyle(cell: GridCell): Record<string, string> {
  return {
    gridColumn: `${cell.col + 2} / span ${cell.colSpan}`,
    gridRow: `${cell.row + 2} / span ${cell.rowSpan}`,
  }
}

function inputStyle(cell: GridCell): Record<string, string> {
  const width = spanSize(grid.value.columns, cell.col, cell.colSpan)
  const height = spanSize(grid.value.rows, cell.row, cell.rowSpan)
  const typography = resolveCellTypography(cell, {
    template: props.template,
    width,
    height,
  })
  return {
    fontFamily: typography.fontFamily,
    fontSize: `${typography.fontSize * scale.value}px`,
    fontWeight: typography.bold ? '700' : '400',
    lineHeight: String(typography.style.lineHeight),
    textAlign: typography.valueAlign,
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
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-right: 1px solid var(--sheet-cell-line);
  border-bottom: 1px solid var(--sheet-cell-line);
  background: var(--color-base-100);
  color: var(--color-base-content);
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
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
.grid-text-layer {
  position: absolute;
  z-index: 1;
  overflow: visible;
  pointer-events: none;
}
.cell-editor {
  position: absolute;
  z-index: 4;
  inset: 0;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 20px;
  box-sizing: border-box;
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
