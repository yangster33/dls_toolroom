<template>
  <span class="wip-badge" :class="{ 'wip-badge-compact': compact }" :title="title" role="note">
    <PhTrafficCone class="wip-badge-icon" aria-hidden="true" />
    <span class="wip-badge-text">{{ WIP_BADGE_TEXT }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { PhTrafficCone } from '@phosphor-icons/vue'
import { WIP_BADGE_TEXT, type WipEntry } from '@/config/wip'

const props = withDefaults(
  defineProps<{
    /** 施工中条目；不传则只显示通用文案 */
    entry?: WipEntry | null
    /** 紧凑模式：侧栏、表格单元格里用，只留图标与短文案 */
    compact?: boolean
  }>(),
  { entry: null, compact: false },
)

const title = computed(() =>
  props.entry
    ? `${WIP_BADGE_TEXT} · ${props.entry.label}：${props.entry.scope}（${props.entry.eta}）`
    : `${WIP_BADGE_TEXT}：该功能尚未完成验收`,
)
</script>

<style scoped>
.wip-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.06rem 0.4rem 0.06rem 0.3rem;
  border: 1px dashed color-mix(in srgb, var(--color-warning) 62%, transparent);
  border-radius: 999px;
  background-color: color-mix(in srgb, var(--color-warning) 14%, transparent);
  color: var(--color-warning);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: 0.02em;
  white-space: nowrap;
  vertical-align: middle;
  cursor: help;
}

/* 斜纹底：一排小标签里也能一眼挑出来 */
.wip-badge::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-image: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--color-warning) 20%, transparent) 0 4px,
    transparent 4px 8px
  );
  opacity: 0.55;
  pointer-events: none;
}

.wip-badge {
  position: relative;
  overflow: hidden;
}

.wip-badge-icon {
  width: 0.82rem;
  height: 0.82rem;
  flex: none;
  position: relative;
}

.wip-badge-text {
  position: relative;
}

.wip-badge-compact {
  padding: 0.05rem 0.28rem;
  gap: 0.14rem;
  font-size: 0.64rem;
}

.wip-badge-compact .wip-badge-icon {
  width: 0.72rem;
  height: 0.72rem;
}
</style>
