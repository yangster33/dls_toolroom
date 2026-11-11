<template>
  <div class="panel check-panel">
    <div class="panel-head compact">
      <span class="panel-no">✓</span>
      <h2>{{ title }}</h2>
      <span class="panel-hint">{{ hint }}</span>
    </div>

    <div class="check-list">
      <details
        v-for="check in details"
        :key="check.key"
        class="check-item"
        :class="{ 'is-fail': !check.pass && !check.confirmed, 'is-confirmed': check.confirmed }"
      >
        <summary class="check-item-head">
          <span class="check-item-label">{{ check.label }}</span>
          <span class="check-item-key">{{ check.keyValue }}</span>
          <span v-if="check.controlling" class="check-item-flag">控制</span>
          <span class="check-status" :class="statusClass(check)">
            {{ statusText(check) }}
          </span>
        </summary>

        <div class="check-item-body">
          <p class="check-formula">{{ check.formula }}</p>
          <p class="check-substitution">{{ check.substitution }}</p>
          <p class="check-line"><span class="check-line-label">要求</span>{{ check.required }}</p>
          <p class="check-line"><span class="check-line-label">实际</span>{{ check.actual }}</p>
          <p class="check-line"><span class="check-line-label">裕度</span>{{ check.margin }}</p>

          <div v-if="check.symbols.length" class="calc-symbols">
            <SymbolChip
              v-for="symbol in check.symbols"
              :key="`${check.key}-${symbol.symbol}`"
              :symbol="symbol"
              :active="chipActive(symbol)"
              @activate="(item) => emit('activate', item)"
              @deactivate="emit('deactivate')"
            />
          </div>

          <p class="check-why">{{ check.why }}</p>

          <label v-if="canConfirm(check)" class="check-confirm">
            <input
              type="checkbox"
              :checked="check.confirmed === true"
              @change="onToggle(check.key, $event)"
            />
            <span>人工确认通过（保留原始不通过记录）</span>
          </label>
          <p v-if="check.confirmed" class="check-confirmed-note">
            已人工确认：按通过计入总体结论，原始不通过证据保留。
          </p>

          <button
            v-if="check.stepKey"
            type="button"
            class="check-link"
            @click="emit('open-step', check.stepKey)"
          >
            查看计算书 {{ check.stepLabel }}
          </button>
        </div>
      </details>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CalcSymbol, CheckDetail } from '../calcTrace'
import SymbolChip from './SymbolChip.vue'

const props = withDefaults(
  defineProps<{
    details: ReadonlyArray<CheckDetail>
    activeSymbol?: string
    title?: string
    hint?: string
  }>(),
  { activeSymbol: '', title: '校核明细', hint: '取最大约束' },
)

const emit = defineEmits<{
  activate: [symbol: CalcSymbol]
  deactivate: []
  'open-step': [key: string]
  'toggle-confirm': [key: string, confirmed: boolean]
}>()

function chipActive(symbol: CalcSymbol): boolean {
  return (
    props.activeSymbol === symbol.symbol ||
    (symbol.inputSymbol !== undefined && props.activeSymbol === symbol.inputSymbol)
  )
}

function canConfirm(check: CheckDetail): boolean {
  return check.confirmable === true && !check.pass
}

function statusText(check: CheckDetail): string {
  if (check.confirmed) return '人工确认'
  return check.pass ? '通过' : '不通过'
}

function statusClass(check: CheckDetail): string {
  if (check.confirmed) return 'is-confirmed'
  return check.pass ? 'is-pass' : 'is-fail'
}

function onToggle(key: string, event: Event) {
  const target = event.target as HTMLInputElement | null
  emit('toggle-confirm', key, target?.checked ?? false)
}
</script>
