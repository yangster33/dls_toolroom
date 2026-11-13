/**
 * 标准库引用篮（购物车）。
 *
 * 只存 id/备注/加入时间，不存整条标准快照：数据包更新后以 core 为准；
 * 失效 id 不静默删除，由页面提示用户清理。
 */

import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  CART_STORAGE_KEY,
  MAX_CART_ITEMS,
} from '../constants'
import {
  DEFAULT_STANDARD_TYPE_ORDER,
  standardTypeKey,
} from '../data/typeOrder'
import type { CartItem, StandardRow, StandardTypeKey } from '../types'

export type CartSortMode = 'manual' | 'code' | 'effective' | 'added' | 'category'

interface StoredCart {
  version: 1
  bundleId: string
  items: CartItem[]
  updatedAt: number
}

export interface ImportResult {
  added: number
  skipped: number
  invalid: number
  overflow: number
  missing: string[]
}

function normalizeItem(item: unknown): CartItem | null {
  if (typeof item === 'string') {
    const id = item.trim()
    return id ? { id, note: '', addedAt: Date.now() } : null
  }
  if (!item || typeof item !== 'object') return null
  const record = item as Record<string, unknown>
  const id = typeof record.id === 'string' ? record.id.trim() : ''
  if (!id) return null
  return {
    id,
    note: typeof record.note === 'string' ? record.note : '',
    addedAt:
      typeof record.addedAt === 'number' && Number.isFinite(record.addedAt)
        ? record.addedAt
        : Date.now(),
  }
}

function dedupe(items: readonly CartItem[]): CartItem[] {
  const seen = new Set<string>()
  const result: CartItem[] = []
  for (const item of items) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    result.push(item)
    if (result.length >= MAX_CART_ITEMS) break
  }
  return result
}

function readStorage(): { items: CartItem[]; bundleId: string } {
  if (typeof window === 'undefined') return { items: [], bundleId: '' }
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY)
    if (!raw) return { items: [], bundleId: '' }
    const parsed = JSON.parse(raw) as Partial<StoredCart>
    if (parsed.version !== 1 || !Array.isArray(parsed.items)) {
      return { items: [], bundleId: '' }
    }
    const items = dedupe(
      parsed.items
        .map((item) => normalizeItem(item))
        .filter((item): item is CartItem => item !== null),
    )
    return {
      items,
      bundleId: typeof parsed.bundleId === 'string' ? parsed.bundleId : '',
    }
  } catch {
    return { items: [], bundleId: '' }
  }
}

function writeStorage(bundleId: string, items: readonly CartItem[]): void {
  if (typeof window === 'undefined') return
  const snapshot: StoredCart = {
    version: 1,
    bundleId,
    items: [...items],
    updatedAt: Date.now(),
  }
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // localStorage 满/隐私模式：不阻断页面，下一次操作会再尝试。
  }
}

export const useStandardsCartStore = defineStore('standardsCart', () => {
  const initial = readStorage()
  const items = ref<CartItem[]>(initial.items)
  const bundleId = ref(initial.bundleId)

  const count = computed(() => items.value.length)
  const ids = computed(() => new Set(items.value.map((item) => item.id)))

  function setBundleId(value: string): void {
    if (!value || bundleId.value === value) return
    bundleId.value = value
    writeStorage(bundleId.value, items.value)
  }

  function has(id: string): boolean {
    return items.value.some((item) => item.id === id)
  }

  function add(idsToAdd: readonly string[]): {
    added: number
    existing: number
    overflow: number
  } {
    const unique = [...new Set(idsToAdd.filter(Boolean))]
    const existingIds = new Set(items.value.map((item) => item.id))
    const fresh = unique.filter((id) => !existingIds.has(id))
    const available = Math.max(0, MAX_CART_ITEMS - items.value.length)
    const accepted = fresh.slice(0, available)
    const now = Date.now()
    items.value = [
      ...items.value,
      ...accepted.map((id, index) => ({ id, note: '', addedAt: now + index })),
    ]
    writeStorage(bundleId.value, items.value)
    return {
      added: accepted.length,
      existing: unique.length - fresh.length,
      overflow: fresh.length - accepted.length,
    }
  }

  function remove(idsToRemove: readonly string[]): number {
    const removeSet = new Set(idsToRemove)
    const before = items.value.length
    items.value = items.value.filter((item) => !removeSet.has(item.id))
    writeStorage(bundleId.value, items.value)
    return before - items.value.length
  }

  function clear(): void {
    items.value = []
    writeStorage(bundleId.value, items.value)
  }

  function setNote(id: string, note: string): void {
    const item = items.value.find((entry) => entry.id === id)
    if (!item) return
    item.note = note
    writeStorage(bundleId.value, items.value)
  }

  function setOrder(orderedIds: readonly string[]): void {
    const byId = new Map(items.value.map((item) => [item.id, item]))
    const next: CartItem[] = []
    for (const id of orderedIds) {
      const item = byId.get(id)
      if (!item) continue
      next.push(item)
      byId.delete(id)
    }
    for (const item of items.value) {
      if (byId.has(item.id)) next.push(item)
    }
    items.value = next
    writeStorage(bundleId.value, items.value)
  }

  function move(id: string, delta: number): void {
    const index = items.value.findIndex((item) => item.id === id)
    if (index < 0) return
    const target = index + delta
    if (target < 0 || target >= items.value.length) return
    const next = [...items.value]
    const current = next[index]
    const other = next[target]
    if (!current || !other) return
    next[index] = other
    next[target] = current
    items.value = next
    writeStorage(bundleId.value, items.value)
  }

  function sortBy(
    mode: CartSortMode,
    rowsById: ReadonlyMap<string, StandardRow>,
    typeOrder: readonly StandardTypeKey[] = DEFAULT_STANDARD_TYPE_ORDER,
  ): void {
    if (mode === 'manual') return
    const typeRank = new Map<StandardTypeKey, number>(
      typeOrder.map((key, position) => [key, position]),
    )
    const codeCompare = (left: StandardRow, right: StandardRow) =>
      left.code.localeCompare(right.code, 'en', { numeric: true })
    const next = [...items.value]
    next.sort((a, b) => {
      if (mode === 'added') return a.addedAt - b.addedAt
      const left = rowsById.get(a.id)
      const right = rowsById.get(b.id)
      if (!left && !right) return a.id.localeCompare(b.id)
      if (!left) return 1
      if (!right) return -1
      if (mode === 'code') return codeCompare(left, right)
      if (mode === 'category') {
        const rankA = typeRank.get(standardTypeKey(left)) ?? 999
        const rankB = typeRank.get(standardTypeKey(right)) ?? 999
        if (rankA !== rankB) return rankA - rankB
        return codeCompare(left, right)
      }
      const leftDate = left.effective ?? ''
      const rightDate = right.effective ?? ''
      if (!leftDate && !rightDate) return codeCompare(left, right)
      if (!leftDate) return 1
      if (!rightDate) return -1
      return rightDate.localeCompare(leftDate)
    })
    items.value = next
    writeStorage(bundleId.value, items.value)
  }

  function importJson(raw: string, validIds?: ReadonlySet<string>): ImportResult {
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { added: 0, skipped: 0, invalid: 1, overflow: 0, missing: [] }
    }

    const source =
      Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
          ? ((parsed as { items: unknown[] }).items)
          : null
    if (!source) {
      return { added: 0, skipped: 0, invalid: 1, overflow: 0, missing: [] }
    }

    let invalid = 0
    const incoming: CartItem[] = []
    for (const entry of source) {
      const normalized = normalizeItem(entry)
      if (!normalized) {
        invalid += 1
        continue
      }
      incoming.push(normalized)
    }

    const existing = new Set(items.value.map((item) => item.id))
    const missing: string[] = []
    if (validIds) {
      for (const item of incoming) {
        if (!validIds.has(item.id)) missing.push(item.id)
      }
    }

    const uniqueIncoming = dedupe(incoming)
    const fresh = uniqueIncoming.filter((item) => !existing.has(item.id))
    const available = Math.max(0, MAX_CART_ITEMS - items.value.length)
    const accepted = fresh.slice(0, available)
    items.value = [...items.value, ...accepted]
    writeStorage(bundleId.value, items.value)

    return {
      added: accepted.length,
      skipped: incoming.length - fresh.length,
      invalid,
      overflow: fresh.length - accepted.length,
      missing,
    }
  }

  function exportJson(): string {
    return JSON.stringify(
      {
        version: 1,
        bundleId: bundleId.value,
        exportedAt: new Date().toISOString(),
        items: items.value,
      },
      null,
      2,
    )
  }

  function missingIds(validIds: ReadonlySet<string>): string[] {
    return items.value.filter((item) => !validIds.has(item.id)).map((item) => item.id)
  }

  function pruneMissing(validIds: ReadonlySet<string>): number {
    const before = items.value.length
    items.value = items.value.filter((item) => validIds.has(item.id))
    writeStorage(bundleId.value, items.value)
    return before - items.value.length
  }

  function reloadFromStorage(): void {
    const next = readStorage()
    items.value = next.items
    bundleId.value = next.bundleId
  }

  watch(
    items,
    () => {
      writeStorage(bundleId.value, items.value)
    },
    { deep: true },
  )

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.key !== CART_STORAGE_KEY) return
      reloadFromStorage()
    })
  }

  return {
    items,
    bundleId,
    count,
    ids,
    has,
    add,
    remove,
    clear,
    setNote,
    setOrder,
    move,
    sortBy,
    importJson,
    exportJson,
    missingIds,
    pruneMissing,
    setBundleId,
    reloadFromStorage,
  }
})
