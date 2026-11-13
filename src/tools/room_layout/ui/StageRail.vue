<template>
  <nav class="stage-rail" aria-label="布局阶段">
    <button
      v-for="(item, index) in stages"
      :key="item.key"
      type="button"
      class="stage-item"
      :class="{
        'is-active': item.key === stage,
        'has-error': errorCount(item.key) > 0,
        'is-pending': index >= through,
        'is-stale': dirty && index < through,
      }"
      @click="emit('update:stage', item.key)"
    >
      <span class="stage-no">{{ item.no }}</span>
      <span class="stage-body">
        <span class="stage-label">{{ item.label }}</span>
        <span class="stage-meta">
          {{ metaFor(item.key) }}
          <em v-if="index >= through" class="stage-state">待生成</em>
          <em v-else-if="dirty" class="stage-state is-dirty">待更新</em>
        </span>
      </span>
      <span v-if="issueCount(item.key)" class="stage-badge">{{ issueCount(item.key) }}</span>
    </button>
  </nav>
</template>

<script setup lang="ts">
import type { LayoutScene, StageKey } from '../model/types'

const props = defineProps<{
  stage: StageKey
  scene: LayoutScene
  through: number
  dirty: boolean
}>()

const emit = defineEmits<{
  'update:stage': [stage: StageKey]
}>()

const stages: Array<{ key: StageKey; no: string; label: string }> = [
  { key: 'room', no: '①', label: '房间轮廓' },
  { key: 'rows', no: '②', label: '机柜列' },
  { key: 'cabinets', no: '③', label: '机柜' },
  { key: 'support', no: '④', label: '配套设备' },
  { key: 'trays', no: '⑤', label: '走线架' },
  { key: 'cables', no: '⑥', label: '线缆 / 校核' },
]

function issueCount(stage: StageKey): number {
  return props.scene.issues.filter(
    (issue) => issue.stage === stage && issue.severity !== 'info',
  ).length
}

function errorCount(stage: StageKey): number {
  return props.scene.issues.filter(
    (issue) => issue.stage === stage && issue.severity === 'error',
  ).length
}

function metaFor(key: StageKey): string {
  const metrics = props.scene.metrics
  switch (key) {
    case 'room':
      return `${(props.scene.area / 1e6).toFixed(1)} m²`
    case 'rows':
      return `${metrics.rowCount} 列`
    case 'cabinets':
      return `${metrics.cabinetCount} / ${metrics.targetCabinets} 台`
    case 'support':
      return `电源 ${metrics.supportCounts.power} · 电池 ${metrics.supportCounts.battery} · 空调 ${metrics.supportCounts.ac}`
    case 'trays':
      return `${metrics.trayLengthM.toFixed(1)} m`
    default:
      return `${metrics.cableLengthM.toFixed(1)} m`
  }
}
</script>

<style scoped>
.stage-rail {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stage-item {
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

.stage-item:hover {
  background: var(--color-base-200);
}

.stage-item.is-pending {
  opacity: 0.62;
}

.stage-state {
  margin-left: 0.25rem;
  font-family: var(--font-mono);
  font-size: 0.55rem;
  font-style: normal;
  color: var(--color-warning);
}

.stage-state.is-dirty {
  color: var(--color-warning);
}

.stage-item.is-active {
  background: var(--color-base-100);
  border-color: var(--color-primary);
  box-shadow: inset 3px 0 0 var(--color-primary);
}

.stage-item.has-error .stage-no {
  color: var(--color-error);
}

.stage-no {
  flex: 0 0 auto;
  width: 1.3rem;
  font-family: var(--font-mono);
  font-size: 0.95rem;
  color: var(--color-base-content);
  opacity: 0.6;
}

.stage-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.stage-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--color-base-content);
}

.stage-meta {
  overflow: hidden;
  font-size: 0.62rem;
  color: var(--color-base-content);
  opacity: 0.55;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stage-badge {
  margin-left: auto;
  padding: 0 0.3rem;
  font-size: 0.6rem;
  color: var(--color-error);
  border: 1px solid currentColor;
  border-radius: 999px;
}
</style>
