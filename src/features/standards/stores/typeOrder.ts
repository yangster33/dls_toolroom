import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  DEFAULT_STANDARD_TYPE_ORDER,
  normalizeTypeOrder,
} from '../data/typeOrder'
import type { StandardTypeKey } from '../types'

const STORAGE_KEY = 'dls-toolroom-standards-type-order-v1'

function loadOrder(): StandardTypeKey[] {
  if (typeof window === 'undefined') return [...DEFAULT_STANDARD_TYPE_ORDER]
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return [...DEFAULT_STANDARD_TYPE_ORDER]
    return normalizeTypeOrder(JSON.parse(raw))
  } catch {
    return [...DEFAULT_STANDARD_TYPE_ORDER]
  }
}

function saveOrder(order: readonly StandardTypeKey[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(order))
  } catch {
    // localStorage 不可用时只在当前会话生效。
  }
}

export const useStandardTypeOrderStore = defineStore('standardsTypeOrder', () => {
  const order = ref<StandardTypeKey[]>(loadOrder())

  function setOrder(next: readonly StandardTypeKey[]): void {
    order.value = normalizeTypeOrder(next)
    saveOrder(order.value)
  }

  function move(key: StandardTypeKey, delta: number): void {
    const index = order.value.indexOf(key)
    const target = index + delta
    if (index < 0 || target < 0 || target >= order.value.length) return
    const next = [...order.value]
    const current = next[index]
    const other = next[target]
    if (!current || !other) return
    next[index] = other
    next[target] = current
    order.value = next
    saveOrder(order.value)
  }

  function reset(): void {
    order.value = [...DEFAULT_STANDARD_TYPE_ORDER]
    saveOrder(order.value)
  }

  watch(
    order,
    (value) => {
      saveOrder(value)
    },
    { deep: true },
  )

  return { order, setOrder, move, reset }
})
