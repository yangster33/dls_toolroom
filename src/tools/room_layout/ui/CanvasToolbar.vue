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
        <label class="layer-toggle"><input v-model="grid" type="checkbox" />网格</label>
        <label class="layer-toggle"><input v-model="labels" type="checkbox" />标签</label>
        <label class="layer-toggle"><input v-model="snap" type="checkbox" />吸附</label>
        <label class="layer-toggle"><input v-model="ortho" type="checkbox" />正交</label>
        <label class="layer-toggle"><input v-model="angles" type="checkbox" />角度</label>
        <label class="layer-toggle"><input v-model="guides" type="checkbox" />辅助线</label>
        <template v-if="showAdvancedLayers">
          <label class="layer-toggle"><input v-model="trays" type="checkbox" />走线架</label>
          <label class="layer-toggle"><input v-model="cables" type="checkbox" />线缆</label>
        </template>
        <label class="layer-toggle"><input v-model="dimensions" type="checkbox" />尺寸</label>
      </div>

      <div class="tool-group">
        <button type="button" class="tool-button" title="缩小" @click="emit('zoom-out')">−</button>
        <button type="button" class="tool-button" title="放大" @click="emit('zoom-in')">+</button>
        <button type="button" class="tool-button" title="适应窗口" @click="emit('fit')">
          适应
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ToolMode } from '../model/types'
import { TOOL_ORDER, toolsFor } from './toolSpecs'

const props = defineProps<{
  tool: ToolMode
  showGrid: boolean
  showLabels: boolean
  showTrays: boolean
  showCables: boolean
  showDimensions: boolean
  snapEnabled: boolean
  orthoEnabled: boolean
  showAngles: boolean
  showGuides: boolean
  /** 只显示当前步骤允许的工具；不传则显示全部。 */
  tools?: ToolMode[]
  /** 是否显示走线架/线缆图层开关；房间步骤不需要。 */
  showAdvancedLayers?: boolean
}>()

const emit = defineEmits<{
  'update:tool': [tool: ToolMode]
  'update:showGrid': [value: boolean]
  'update:showLabels': [value: boolean]
  'update:showTrays': [value: boolean]
  'update:showCables': [value: boolean]
  'update:showDimensions': [value: boolean]
  'update:snapEnabled': [value: boolean]
  'update:orthoEnabled': [value: boolean]
  'update:showAngles': [value: boolean]
  'update:showGuides': [value: boolean]
  fit: []
  'zoom-in': []
  'zoom-out': []
}>()

const tools = computed(() => toolsFor(props.tools ?? TOOL_ORDER))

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
const snap = computed({
  get: () => props.snapEnabled,
  set: (value: boolean) => emit('update:snapEnabled', value),
})
const ortho = computed({
  get: () => props.orthoEnabled,
  set: (value: boolean) => emit('update:orthoEnabled', value),
})
const angles = computed({
  get: () => props.showAngles,
  set: (value: boolean) => emit('update:showAngles', value),
})
const guides = computed({
  get: () => props.showGuides,
  set: (value: boolean) => emit('update:showGuides', value),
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

.layer-toggle {
  display: flex;
  gap: 0.2rem;
  align-items: center;
  padding: 0 0.2rem;
  font-size: 0.66rem;
  color: var(--color-base-content);
  opacity: 0.75;
  cursor: pointer;
}

.layer-toggle input {
  width: 0.8rem;
  height: 0.8rem;
}
</style>
