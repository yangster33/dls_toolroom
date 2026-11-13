<template>
  <span class="tag-chip" :class="`axis-${axis}`" :title="fullLabel">
    <span v-if="showAxis" class="tag-axis">{{ axisLabel }}</span>
    <span class="tag-name">{{ name }}</span>
    <button
      v-if="removable"
      class="tag-remove"
      type="button"
      :aria-label="`移除标签 ${name}`"
      @click.stop="emit('remove')"
    >
      ×
    </button>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { tagAxisLabel } from '../constants'
import type { TagNode } from '../types'

const props = withDefaults(
  defineProps<{
    tagKey: string
    tagByKey: ReadonlyMap<string, TagNode>
    showAxis?: boolean
    removable?: boolean
  }>(),
  { showAxis: false, removable: false },
)

const emit = defineEmits<{ remove: [] }>()

const axis = computed(() => props.tagKey.split(':')[0] ?? 'tech')
const tag = computed(() => props.tagByKey.get(props.tagKey))
const name = computed(() => tag.value?.name ?? props.tagKey)
const axisLabel = computed(() => tagAxisLabel(axis.value))
const fullLabel = computed(() => `${axisLabel.value}：${name.value}`)
</script>

<style scoped>
.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  max-width: 100%;
  border: 1px solid var(--color-base-300);
  border-radius: 999px;
  padding: 0.05rem 0.4rem;
  font-size: 0.68rem;
  line-height: 1.35;
  color: color-mix(in srgb, var(--color-base-content) 80%, transparent);
  background: var(--color-base-100);
}

.tag-axis {
  opacity: 0.55;
  font-size: 0.62rem;
}

.tag-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag-remove {
  border: 0;
  background: transparent;
  color: inherit;
  opacity: 0.65;
  cursor: pointer;
  padding: 0 0.1rem;
  font-size: 0.8rem;
  line-height: 1;
}

.tag-remove:hover {
  opacity: 1;
}

.axis-tech {
  border-color: color-mix(in srgb, var(--color-primary) 35%, var(--color-base-300));
  background: color-mix(in srgb, var(--color-primary) 7%, var(--color-base-100));
}

.axis-deliverable {
  border-color: color-mix(in srgb, var(--color-success) 35%, var(--color-base-300));
  background: color-mix(in srgb, var(--color-success) 7%, var(--color-base-100));
}

.axis-scene {
  border-color: color-mix(in srgb, var(--color-info) 35%, var(--color-base-300));
  background: color-mix(in srgb, var(--color-info) 7%, var(--color-base-100));
}

.axis-institution {
  border-color: color-mix(in srgb, var(--color-accent) 40%, var(--color-base-300));
  background: color-mix(in srgb, var(--color-accent) 8%, var(--color-base-100));
}
</style>
