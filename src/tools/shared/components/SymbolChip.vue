<template>
  <button
    type="button"
    class="symbol-chip"
    :class="{ 'is-symbol-active': active }"
    :data-symbol="symbol.inputSymbol"
    :title="chipTitle"
    @mouseenter="emit('activate', symbol)"
    @mouseleave="emit('deactivate')"
    @focus="emit('activate', symbol)"
    @blur="emit('deactivate')"
    @click="onClick"
  >
    <span class="symbol-name">{{ symbol.symbol }}</span>
    <span class="symbol-value">{{ symbol.value }}{{ symbol.unit ? ` ${symbol.unit}` : '' }}</span>
    <span class="symbol-label">{{ symbol.name }}</span>
    <span class="symbol-source" :class="`is-${symbol.source}`">
      {{ sourceLabel(symbol.source) }}
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { sourceLabel, sourceTitle, type CalcSymbol } from '../calcTrace'

const props = withDefaults(
  defineProps<{
    symbol: CalcSymbol
    active?: boolean
  }>(),
  { active: false },
)

const emit = defineEmits<{
  activate: [symbol: CalcSymbol]
  deactivate: []
  locate: [symbol: CalcSymbol]
}>()

const chipTitle = computed(() =>
  props.symbol.inputSymbol
    ? `${sourceTitle(props.symbol)} · 点击定位输入框`
    : sourceTitle(props.symbol),
)

function onClick() {
  if (props.symbol.inputSymbol) emit('locate', props.symbol)
}
</script>
