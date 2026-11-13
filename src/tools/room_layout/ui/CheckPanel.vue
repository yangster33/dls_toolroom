<template>
  <div class="check-panel">
    <div v-if="issues.length" class="issue-list">
      <p class="panel-subtitle">问题 · {{ issues.length }}</p>
      <button
        v-for="issue in issues"
        :key="issue.id"
        type="button"
        class="issue-item"
        :class="`severity-${issue.severity}`"
        @click="locate(issue.elementIds)"
      >
        <span class="issue-dot" aria-hidden="true"></span>
        <span>{{ issue.message }}</span>
      </button>
    </div>

    <p class="panel-subtitle">校核 · {{ checks.length }}</p>
    <details
      v-for="check in checks"
      :key="check.key"
      class="check-item"
      :class="{
        'is-fail': !check.pass && check.severity === 'error',
        'is-warn': !check.pass && check.severity === 'warning',
        'is-info': check.severity === 'info',
      }"
    >
      <summary class="check-head">
        <span class="check-label">{{ check.label }}</span>
        <span class="check-actual">{{ check.actual }}</span>
        <span class="check-status">{{
          check.pass ? '通过' : check.severity === 'info' ? '参考' : check.severity === 'warning' ? '注意' : '不通过'
        }}</span>
      </summary>
      <div class="check-body">
        <p><span class="check-key">要求</span>{{ check.required }}</p>
        <p><span class="check-key">实际</span>{{ check.actual }}</p>
        <p class="check-message">{{ check.message }}</p>
        <button
          v-if="check.elementIds.length"
          type="button"
          class="locate-button"
          @click="locate(check.elementIds)"
        >
          定位到画布
        </button>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import type { Issue, SceneCheck } from '../model/types'

defineProps<{
  checks: SceneCheck[]
  issues: Issue[]
}>()

const emit = defineEmits<{
  locate: [ids: string[]]
}>()

function locate(ids: string[]): void {
  if (ids.length) emit('locate', ids)
}
</script>

<style scoped>
.check-panel {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.panel-subtitle {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.62rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--color-base-content);
  opacity: 0.55;
  text-transform: uppercase;
}

.issue-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.35rem;
}

.issue-item {
  display: flex;
  gap: 0.35rem;
  align-items: flex-start;
  width: 100%;
  padding: 0.3rem 0.4rem;
  font-size: 0.68rem;
  line-height: 1.4;
  color: var(--color-base-content);
  text-align: left;
  background: var(--color-base-200);
  border-left: 2px solid var(--color-warning);
  border-radius: 0.2rem;
  cursor: pointer;
}

.issue-item.severity-error {
  border-left-color: var(--color-error);
}

.issue-dot {
  flex: 0 0 auto;
  width: 0.35rem;
  height: 0.35rem;
  margin-top: 0.28rem;
  background: currentColor;
  border-radius: 999px;
  opacity: 0.55;
}

.check-item {
  font-size: 0.7rem;
  border: 1px solid var(--color-base-300);
  border-radius: 0.25rem;
}

.check-item.is-fail {
  border-color: color-mix(in oklab, var(--color-error) 45%, var(--color-base-300));
}

.check-item.is-warn {
  border-color: color-mix(in oklab, var(--color-warning) 50%, var(--color-base-300));
}

.is-warn .check-status {
  color: var(--color-warning);
  opacity: 1;
}

.check-head {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  padding: 0.3rem 0.4rem;
  cursor: pointer;
  list-style: none;
}

.check-head::-webkit-details-marker {
  display: none;
}

.check-label {
  font-weight: 600;
}

.check-actual {
  overflow: hidden;
  color: var(--color-base-content);
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.65;
}

.check-status {
  margin-left: auto;
  font-size: 0.6rem;
  white-space: nowrap;
  opacity: 0.7;
}

.is-fail .check-status {
  color: var(--color-error);
  opacity: 1;
}

.check-body {
  padding: 0 0.4rem 0.4rem;
  color: var(--color-base-content);
  opacity: 0.8;
}

.check-body p {
  margin: 0.12rem 0;
}

.check-key {
  display: inline-block;
  width: 2.2em;
  color: var(--color-base-content);
  opacity: 0.55;
}

.check-message {
  margin-top: 0.25rem !important;
  padding-top: 0.25rem;
  border-top: 1px dashed var(--color-base-300);
}

.locate-button {
  margin-top: 0.3rem;
  padding: 0;
  font-size: 0.65rem;
  color: var(--color-primary);
  background: none;
  border: 0;
  cursor: pointer;
}
</style>
