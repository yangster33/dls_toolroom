<template>
  <span v-if="visible" class="trace-locator">
    <button
      ref="buttonRef"
      type="button"
      class="trace-locator-btn"
      :aria-label="`定位 ${symbol} 参与的计算书或校核`"
      aria-haspopup="menu"
      :aria-expanded="open"
      :title="`定位 ${symbol} 参与的计算书/校核`"
      @click.stop.prevent="toggle"
      @mouseenter="navigation?.previewSymbol(symbol)"
      @mouseleave="navigation?.clearPreview()"
      @focus="navigation?.previewSymbol(symbol)"
      @blur="navigation?.clearPreview()"
      @keydown.esc.stop.prevent="close(true)"
    >
      <PhCrosshair aria-hidden="true" />
    </button>

    <Teleport to="body">
      <div
        v-if="open"
        ref="menuRef"
        class="trace-locator-menu"
        :style="menuStyle"
        role="menu"
        :aria-label="`${symbol} 的定位目标`"
        @keydown.esc.stop.prevent="close(true)"
      >
        <p class="trace-locator-title">{{ symbol }} 参与</p>
        <button
          v-for="target in targets"
          :key="`${target.type}-${target.key}`"
          type="button"
          class="trace-locator-item"
          role="menuitem"
          @click="choose(target)"
        >
          <span class="trace-locator-kind">{{ target.type === 'step' ? '计算书' : '校核' }}</span>
          <span class="trace-locator-label">{{ target.label }}</span>
          <span class="check-status" :class="statusClass(target.status)">
            {{ statusText(target.status) }}
          </span>
        </button>
      </div>
    </Teleport>
  </span>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { PhCrosshair } from '@phosphor-icons/vue'
import { injectTraceNavigation } from '../useTraceNavigation'
import type { TraceTarget, TraceTargetStatus } from '../useTraceIndex'

const props = defineProps<{
  symbol: string
}>()

const navigation = injectTraceNavigation()
const buttonRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const open = ref(false)
const menuStyle = ref<Record<string, string>>({})

const targets = computed(() => navigation?.targetsFor(props.symbol) ?? [])
const visible = computed(() => targets.value.length > 0)

function statusText(status: TraceTargetStatus): string {
  if (status === 'confirmed') return '人工确认'
  if (status === 'fail') return '不通过'
  if (status === 'pass') return '通过'
  return '—'
}

function statusClass(status: TraceTargetStatus): string {
  if (status === 'confirmed') return 'is-confirmed'
  if (status === 'fail') return 'is-fail'
  if (status === 'pass') return 'is-pass'
  return 'is-info'
}

function placeMenu() {
  const rect = buttonRef.value?.getBoundingClientRect()
  if (!rect) return

  const width = 280
  const gap = 6
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportWidth - width - 8))
  const estimatedHeight = Math.min(300, 52 + targets.value.length * 42)

  menuStyle.value =
    rect.bottom + gap + estimatedHeight <= viewportHeight
      ? {
          top: `${rect.bottom + gap}px`,
          left: `${left}px`,
          width: `${width}px`,
        }
      : {
          bottom: `${viewportHeight - rect.top + gap}px`,
          left: `${left}px`,
          width: `${width}px`,
        }
}

function toggle() {
  if (open.value) {
    close()
    return
  }
  placeMenu()
  open.value = true
  navigation?.previewSymbol(props.symbol)
  nextTick(() => menuRef.value?.querySelector<HTMLButtonElement>('button')?.focus())
}

function close(restoreFocus = false) {
  open.value = false
  navigation?.clearPreview()
  if (restoreFocus) buttonRef.value?.focus()
}

function choose(target: TraceTarget) {
  close()
  navigation?.locateTarget(target)
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!open.value) return
  const target = event.target as Node | null
  if (buttonRef.value?.contains(target) || menuRef.value?.contains(target)) return
  close()
}

function onWindowChange() {
  if (open.value) close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  window.addEventListener('resize', onWindowChange)
  window.addEventListener('scroll', onWindowChange, true)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  window.removeEventListener('resize', onWindowChange)
  window.removeEventListener('scroll', onWindowChange, true)
})
</script>
