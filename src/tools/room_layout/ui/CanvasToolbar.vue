<template>
  <div class="canvas-toolbar">
    <div class="tool-group tool-group-tools" role="group" aria-label="画布工具">
      <button
        v-for="item in tools"
        :key="item.key"
        type="button"
        class="tool-button"
        :class="{ 'is-active': tool === item.key }"
        :title="item.hint"
        @click="emit('update:tool', item.key)"
      >
        {{ item.label }}
      </button>
    </div>

    <div class="toolbar-options">
      <div class="tool-group">
        <label class="toggle"><input v-model="grid" type="checkbox" />网格</label>
        <label class="toggle"><input v-model="labels" type="checkbox" />标签</label>
        <label class="toggle"><input v-model="trays" type="checkbox" />走线架</label>
        <label class="toggle"><input v-model="cables" type="checkbox" />线缆</label>
        <label class="toggle"><input v-model="dimensions" type="checkbox" />尺寸</label>
      </div>

      <div class="tool-group">
        <button type="button" class="tool-button" title="缩小" @click="emit('zoom-out')">−</button>
        <button type="button" class="tool-button" title="放大" @click="emit('zoom-in')">+</button>
        <button type="button" class="tool-button" title="适应窗口" @click="emit('fit')">适应</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ToolMode } from '../model/types'

const props = defineProps<{
  tool: ToolMode
  showGrid: boolean
  showLabels: boolean
  showTrays: boolean
  showCables: boolean
  showDimensions: boolean
}>()

const emit = defineEmits<{
  'update:tool': [tool: ToolMode]
  'update:showGrid': [value: boolean]
  'update:showLabels': [value: boolean]
  'update:showTrays': [value: boolean]
  'update:showCables': [value: boolean]
  'update:showDimensions': [value: boolean]
  fit: []
  'zoom-in': []
  'zoom-out': []
}>()

const tools: Array<{ key: ToolMode; label: string; hint: string }> = [
  { key: 'select', label: '选择', hint: '选择并拖动设备/行带；拖动顶点修改房间' },
  { key: 'draw-room', label: '画墙', hint: '绘制任意多边形房间' },
  { key: 'place-row', label: '行带', hint: '手工放置一条机柜行带' },
  { key: 'place-cabinet', label: '机柜', hint: '在行带槽位放置并锁定机柜' },
  { key: 'place-power', label: '电源', hint: '放置电源柜' },
  { key: 'place-battery', label: '电池', hint: '放置电池架' },
  { key: 'place-ac', label: '空调', hint: '放置空调' },
  { key: 'place-feeder', label: '馈线窗', hint: '放置馈线窗' },
  { key: 'place-column', label: '柱', hint: '放置结构柱' },
  { key: 'place-keepout', label: '禁布', hint: '放置禁布/预留区' },
  { key: 'draw-tray', label: '走线', hint: '手工绘制主干走线架' },
  { key: 'pan', label: '平移', hint: '拖动画布' },
]

const grid = computed({
  get: () => props.showGrid,
  set: (value: boolean) => emit('update:showGrid', value),
})
const labels = computed({
  get: () => props.showLabels,
  set: (value: boolean) => emit('update:showLabels', value),
})
const trays = computed({
  get: () => props.showTrays,
  set: (value: boolean) => emit('update:showTrays', value),
})
const cables = computed({
  get: () => props.showCables,
  set: (value: boolean) => emit('update:showCables', value),
})
const dimensions = computed({
  get: () => props.showDimensions,
  set: (value: boolean) => emit('update:showDimensions', value),
})
</script>

<style scoped>
.canvas-toolbar {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  align-items: stretch;
  padding: 0.35rem 0.45rem;
  background: var(--color-base-200);
  border: 1px solid var(--color-base-300);
  border-bottom: 0;
  border-radius: 0.35rem 0.35rem 0 0;
}

.tool-group {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  align-items: center;
}

.tool-group-tools {
  gap: 3px;
}

.toolbar-options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  align-items: center;
  justify-content: space-between;
  padding-top: 0.1rem;
  border-top: 1px dashed var(--color-base-300);
}

.tool-button {
  padding: 0.2rem 0.45rem;
  font-size: 0.7rem;
  color: var(--color-base-content);
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 0.2rem;
  cursor: pointer;
}

.tool-button:hover {
  border-color: var(--color-primary);
}

.tool-button.is-active {
  color: var(--color-primary-content);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.toggle {
  display: flex;
  gap: 0.2rem;
  align-items: center;
  padding: 0 0.2rem;
  font-size: 0.66rem;
  color: var(--color-base-content);
  opacity: 0.75;
  cursor: pointer;
}

.toggle input {
  width: 0.8rem;
  height: 0.8rem;
}
</style>
