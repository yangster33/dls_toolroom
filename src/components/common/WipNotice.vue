<template>
  <aside
    class="wip-notice"
    :class="{ 'wip-notice-dense': dense }"
    role="note"
    :aria-label="ariaLabel"
  >
    <PhTrafficCone class="wip-notice-icon" aria-hidden="true" />
    <div class="wip-notice-body">
      <p class="wip-notice-head">
        <span class="wip-notice-tag">{{ WIP_BADGE_TEXT }}</span>
        <span class="wip-notice-title">{{ entry.label }}</span>
        <span class="wip-notice-eta">{{ entry.eta }}</span>
      </p>
      <p class="wip-notice-scope">{{ entry.scope }}</p>
      <p v-if="!dense" class="wip-notice-tail">
        结果仅供参考，别直接拿去交付；发现问题或想先要哪一块，跟我说一声。
      </p>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { PhTrafficCone } from '@phosphor-icons/vue'
import { WIP_BADGE_TEXT, type WipEntry } from '@/config/wip'

const props = withDefaults(
  defineProps<{
    entry: WipEntry
    /** 紧凑模式：页面内嵌，不显示尾部说明 */
    dense?: boolean
  }>(),
  { dense: false },
)

const ariaLabel = computed(() => `${WIP_BADGE_TEXT}：${props.entry.label}，${props.entry.scope}`)
</script>

<style scoped>
.wip-notice {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  margin: 0 0 0.9rem;
  padding: 0.62rem 0.85rem;
  border: 1px dashed color-mix(in srgb, var(--color-warning) 60%, transparent);
  border-left: 3px solid var(--color-warning);
  border-radius: 0.4rem;
  background-color: color-mix(in srgb, var(--color-warning) 10%, var(--color-base-100));
  color: var(--color-base-content);
  overflow: hidden;
}

.wip-notice::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--color-warning) 12%, transparent) 0 6px,
    transparent 6px 12px
  );
  opacity: 0.5;
  pointer-events: none;
}

.wip-notice-icon {
  position: relative;
  z-index: 1;
  width: 1.1rem;
  height: 1.1rem;
  flex: none;
  margin-top: 0.1rem;
  color: var(--color-warning);
}

.wip-notice-body {
  position: relative;
  z-index: 1;
  min-width: 0;
}

.wip-notice-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem;
  margin: 0;
}

.wip-notice-tag {
  padding: 0.02rem 0.4rem;
  border-radius: 0.2rem;
  background-color: var(--color-warning);
  color: var(--color-warning-content, #fff);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.wip-notice-title {
  font-size: 0.86rem;
  font-weight: 700;
}

.wip-notice-eta {
  font-size: 0.72rem;
  opacity: 0.72;
}

.wip-notice-scope {
  margin: 0.2rem 0 0;
  font-size: 0.78rem;
  line-height: 1.55;
  opacity: 0.88;
}

.wip-notice-tail {
  margin: 0.18rem 0 0;
  font-size: 0.74rem;
  line-height: 1.5;
  opacity: 0.66;
}

.wip-notice-dense {
  margin-bottom: 0.55rem;
  padding: 0.45rem 0.7rem;
}
</style>
