<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const {
  multiSelected,
  multiCount,
  multiBox,
  multiSummary,
  multiSize,
  multiSizeChange,
  clearSelection,
} = api.selection
const { alignMulti, rotateMulti, pickBrushFromPrimary } = api.selection
const { deleteSelection } = api.items
</script>

<template>
  <template v-if="multiSelected">
    <div class="selection-head">
      <strong>已选 {{ multiCount }} 项</strong>
      <span class="badge badge-xs">多选</span>
    </div>
    <p class="rl-hint">{{ multiSummary }}</p>
    <p v-if="multiBox" class="rl-hint">
      包围盒 {{ Math.round(multiBox.width) }} × {{ Math.round(multiBox.height) }} mm
    </p>

    <div v-if="multiSize" class="field-grid">
      <label class="field">
        <span>宽 mm</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="100"
          step="50"
          :value="multiSize.w ?? ''"
          :placeholder="multiSize.w === null ? '—' : ''"
          @change="multiSizeChange('w', $event)"
        />
      </label>
      <label class="field">
        <span>深 mm</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="100"
          step="50"
          :value="multiSize.h ?? ''"
          :placeholder="multiSize.h === null ? '—' : ''"
          @change="multiSizeChange('h', $event)"
        />
      </label>
    </div>

    <div class="multi-align">
      <button class="btn btn-xs" type="button" @click="alignMulti('left')">左对齐</button>
      <button class="btn btn-xs" type="button" @click="alignMulti('hcenter')">水平居中</button>
      <button class="btn btn-xs" type="button" @click="alignMulti('right')">右对齐</button>
      <button class="btn btn-xs" type="button" @click="alignMulti('top')">上对齐</button>
      <button class="btn btn-xs" type="button" @click="alignMulti('vcenter')">垂直居中</button>
      <button class="btn btn-xs" type="button" @click="alignMulti('bottom')">下对齐</button>
    </div>

    <div class="selection-actions">
      <button class="btn btn-xs" type="button" @click="rotateMulti">旋转 90°</button>
      <button class="btn btn-xs" type="button" @click="pickBrushFromPrimary">
        用主选中当格式源
      </button>
      <button class="btn btn-xs btn-ghost" type="button" @click="deleteSelection">删除选中</button>
      <button class="btn btn-xs btn-ghost" type="button" @click="clearSelection">取消选择</button>
    </div>
    <p class="rl-hint">
      Ctrl/⌘ 单击加选、Shift 并入、空白拖框框选；拖动集合内任一图元整组平移（自动项会转固定）。
    </p>
  </template>
</template>
