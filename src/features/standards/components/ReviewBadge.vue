<template>
  <button
    v-if="reasons.length"
    class="review-badge"
    type="button"
    :title="titleText"
    :aria-label="`待复核：${titleText}`"
    @click.stop="emit('click')"
  >
    <span class="review-dot" aria-hidden="true" />
    <span v-if="!compact" class="review-count">{{ reasons.length }}</span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { reviewReasonLabels } from '../constants'

const props = withDefaults(
  defineProps<{
    reasons: readonly string[]
    compact?: boolean
  }>(),
  { compact: false },
)

const emit = defineEmits<{ click: [] }>()

const titleText = computed(() => reviewReasonLabels(props.reasons).join('；'))
</script>

<style scoped>
.review-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border: 1px solid color-mix(in srgb, var(--color-warning) 45%, transparent);
  background: color-mix(in srgb, var(--color-warning) 12%, transparent);
  color: var(--color-warning);
  border-radius: 999px;
  padding: 0.05rem 0.35rem;
  font-size: 0.68rem;
  line-height: 1.2;
  cursor: help;
}

.review-dot {
  width: 0.35rem;
  height: 0.35rem;
  border-radius: 999px;
  background: currentColor;
}

.review-count {
  font-variant-numeric: tabular-nums;
}
</style>
