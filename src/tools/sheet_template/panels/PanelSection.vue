<template>
  <section class="panel-section">
    <div class="panel-head">
      <h2>{{ title }}</h2>
      <span v-if="collapsible" class="panel-head-actions">
        <span v-if="hint" class="panel-hint">{{ hint }}</span>
        <button
          type="button"
          class="panel-toggle"
          :aria-expanded="open"
          :aria-controls="groupId"
          :aria-label="`${open ? '收起' : '展开'}${label || title}`"
          @click="open = !open"
        >
          <PhCaretDown class="panel-toggle-icon" :class="{ 'is-open': open }" aria-hidden="true" />
        </button>
      </span>
      <span v-else-if="hint" class="panel-hint">{{ hint }}</span>
    </div>
    <div v-show="open" :id="groupId">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { PhCaretDown } from '@phosphor-icons/vue'

const props = withDefaults(
  defineProps<{
    title: string
    groupId: string
    /** aria-label 用的组名（与标题不同时传入，如「图签模板」） */
    label?: string
    hint?: string
    collapsible?: boolean
    defaultOpen?: boolean
  }>(),
  { label: '', hint: '', collapsible: true, defaultOpen: true },
)

const open = ref(props.defaultOpen)
</script>
