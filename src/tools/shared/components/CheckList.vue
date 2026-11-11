<template>
  <details ref="panelRef" class="panel check-panel" open>
    <summary class="panel-head compact" :title="hint">
      <span class="panel-no">✓</span>
      <h2>{{ title }}</h2>
      <span class="panel-hint">{{ summaryText }}</span>
    </summary>

    <div class="check-list">
      <details
        v-for="check in details"
        :id="`check-${check.key}`"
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
              @locate="(item) => emit('locate', item)"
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
          <button
            v-if="firstInputSymbol(check)"
            type="button"
            class="check-link"
            @click="locateFirstInput(check)"
          >
            定位输入 {{ firstInputSymbol(check)?.symbol }}
          </button>
        </div>
      </details>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { CalcSymbol, CheckDetail } from '../calcTrace'
import { flashElement, scrollToElement } from '../traceFlash'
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
  locate: [symbol: CalcSymbol]
  'open-step': [key: string]
  'toggle-confirm': [key: string, confirmed: boolean]
}>()

const panelRef = ref<HTMLDetailsElement | null>(null)

const summaryText = computed(() => {
  const failCount = props.details.filter((detail) => !detail.pass && !detail.confirmed).length
  const confirmedCount = props.details.filter((detail) => detail.confirmed).length
  const parts = [`${props.details.length} 项`]
  if (failCount) parts.push(`${failCount} 不通过`)
  if (confirmedCount) parts.push(`${confirmedCount} 人工确认`)
  return parts.join(' · ')
})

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

function firstInputSymbol(check: CheckDetail): CalcSymbol | undefined {
  return check.symbols.find((symbol) => symbol.inputSymbol !== undefined)
}

function locateFirstInput(check: CheckDetail) {
  const symbol = firstInputSymbol(check)
  if (symbol) emit('locate', symbol)
}

/** 展开校核明细并定位到指定校核卡：供输入定位菜单调用。 */
function openCheck(key: string) {
  if (panelRef.value) panelRef.value.open = true
  nextTick(() => {
    const target = document.getElementById(`check-${key}`)
    if (target instanceof HTMLDetailsElement) target.open = true
    scrollToElement(target)
    flashElement(target)
  })
}

defineExpose({ openCheck })
</script>
