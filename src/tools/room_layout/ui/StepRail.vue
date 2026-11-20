<template>
  <nav class="step-rail" aria-label="设计步骤">
    <button
      v-for="item in steps"
      :key="item.key"
      type="button"
      class="step-item"
      :class="{ 'is-active': item.key === step }"
      @click="emit('update:step', item.key)"
    >
      <span class="step-no">{{ item.no }}</span>
      <span class="step-body">
        <span class="step-label">{{ item.label }}</span>
        <span class="step-meta">{{ metaFor(item) }}</span>
      </span>
    </button>

    <p v-if="hiddenCount > 0" class="step-hint">
      {{ hintText }}
    </p>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { LayoutScene } from '../model/types'
import { STEP_SPECS, type StepKey, type StepSpec } from '../model/steps'

const props = defineProps<{
  step: StepKey
  steps: StepSpec[]
  scene: LayoutScene
}>()

const emit = defineEmits<{
  'update:step': [step: StepKey]
}>()

const hiddenCount = computed(() => {
  // 计划共 8 步；这里只提示还有多少步没露出来。
  return Math.max(0, STEP_SPECS.length - props.steps.length)
})

const hintText = computed(() =>
  props.steps.length <= 1
    ? `当前仅开放第 1 步；其余 ${hiddenCount.value} 步按验收逐步开放。`
    : `还有 ${hiddenCount.value} 步按验收逐步开放。`,
)

function metaFor(step: StepSpec): string {
  const metrics = props.scene.metrics
  switch (step.key) {
    case 'room':
      return `${props.scene.levels.length} 层 · ${(props.scene.area / 1e6).toFixed(1)} m² · ${props.scene.outline.length} 点`
    case 'floor': {
      const floor = props.scene.floor
      if (!floor) return '待开发'
      if (floor.kind === 'none') return '已跳过（不铺）'
      return `h=${floor.height} · ${(floor.bom.areaMm2 / 1e6).toFixed(1)} m² · ${floor.bom.buyPanels} 块`
    }
    case 'support':
      return `电源 ${metrics.supportCounts.power} · 电池 ${metrics.supportCounts.battery} · 空调 ${metrics.supportCounts.ac}`
    case 'cabinets':
      return `${metrics.cabinetCount} / ${metrics.targetCabinets} 台`
    case 'trays':
      return `${metrics.trayLengthM.toFixed(1)} m`
    case 'cables':
      return `${metrics.cableLengthM.toFixed(1)} m`
    default:
      return '待开发'
  }
}
</script>

<style scoped>
.step-rail {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.step-item {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  padding: 0.5rem 0.55rem;
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 0.3rem;
  cursor: pointer;
}

.step-item:hover {
  background: var(--color-base-200);
}

.step-item.is-active {
  background: var(--color-base-100);
  border-color: var(--color-primary);
  box-shadow: inset 3px 0 0 var(--color-primary);
}

.step-no {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.35rem;
  height: 1.35rem;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--color-base-content);
  background: var(--color-base-200);
  border-radius: 999px;
  opacity: 0.75;
}

.step-item.is-active .step-no {
  color: var(--color-primary-content);
  background: var(--color-primary);
  opacity: 1;
}

.step-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.step-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--color-base-content);
}

.step-meta {
  overflow: hidden;
  font-size: 0.62rem;
  color: var(--color-base-content);
  opacity: 0.55;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.step-hint {
  margin: 0.35rem 0.15rem 0;
  padding-top: 0.4rem;
  font-size: 0.62rem;
  line-height: 1.5;
  color: var(--color-base-content);
  border-top: 1px dashed var(--color-base-300);
  opacity: 0.55;
}
</style>
