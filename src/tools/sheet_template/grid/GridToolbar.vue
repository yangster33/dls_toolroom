<template>
  <div class="grid-toolbar">
    <div class="toolbar-group">
      <span class="toolbar-label">行</span>
      <button type="button" class="mini-btn" @click="actions.insertRow(selection.row, 'above')">
        上方插入
      </button>
      <button
        type="button"
        class="mini-btn"
        @click="actions.insertRow(selection.row + selection.rowSpan, 'below')"
      >
        下方插入
      </button>
      <button
        type="button"
        class="mini-btn danger"
        :disabled="grid.rows.length <= 1"
        @click="actions.deleteRow(selection.row)"
      >
        删除行
      </button>
    </div>
    <div class="toolbar-group">
      <span class="toolbar-label">列</span>
      <button type="button" class="mini-btn" @click="actions.insertColumn(selection.col, 'left')">
        左侧插入
      </button>
      <button
        type="button"
        class="mini-btn"
        @click="actions.insertColumn(selection.col + selection.colSpan, 'right')"
      >
        右侧插入
      </button>
      <button
        type="button"
        class="mini-btn danger"
        :disabled="grid.columns.length <= 1"
        @click="actions.deleteColumn(selection.col)"
      >
        删除列
      </button>
    </div>
    <div class="toolbar-group">
      <button
        type="button"
        class="mini-btn"
        :disabled="!selectionApi.canMerge.value"
        title="Shift+点击或拖动选择多个单元格后合并"
        @click="actions.merge(selection)"
      >
        合并
      </button>
      <button
        type="button"
        class="mini-btn"
        :disabled="!selectionApi.canSplit.value"
        @click="actions.split(selectionApi.currentCellId.value)"
      >
        拆分
      </button>
    </div>
    <div class="toolbar-group">
      <button type="button" class="mini-btn" @click="actions.equalizeColumns()">等宽列</button>
      <button type="button" class="mini-btn" @click="actions.equalizeRows()">等高行</button>
      <button type="button" class="mini-btn" @click="actions.autoFit()">内容自适应</button>
      <button type="button" class="mini-btn" @click="actions.normalize()">归一化</button>
    </div>
    <div class="toolbar-group zoom-group">
      <button type="button" class="mini-btn" @click="setScale(scale - 1)">−</button>
      <span class="zoom-label">{{ Math.round(scale * 25) }}%</span>
      <button type="button" class="mini-btn" @click="setScale(scale + 1)">+</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useSheetGridContext } from './gridContext'

const { actions, grid, selectionApi, scale, setScale } = useSheetGridContext()
const { selection } = selectionApi
</script>

<style scoped>
.grid-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--color-base-300);
  background: var(--color-base-200);
}
.toolbar-group {
  display: flex;
  align-items: center;
  gap: 3px;
  padding-right: 8px;
  border-right: 1px solid var(--color-base-300);
}
.toolbar-group:last-child {
  border-right: 0;
}
.toolbar-label {
  font-size: 9px;
  color: var(--text-muted);
  margin-right: 2px;
}
.zoom-group {
  margin-left: auto;
}
.zoom-label {
  min-width: 34px;
  text-align: center;
  font-size: 9px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.mini-btn {
  appearance: none;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: var(--color-base-content);
  border-radius: 5px;
  padding: 3px 6px;
  font-size: 10px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.mini-btn:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.mini-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.mini-btn:disabled:hover {
  border-color: var(--color-base-300);
  color: var(--color-base-content);
}
.mini-btn.danger:hover {
  border-color: var(--color-error);
  color: var(--color-error);
}
</style>
