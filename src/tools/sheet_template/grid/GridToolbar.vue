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
