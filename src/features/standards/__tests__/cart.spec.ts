import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { CART_STORAGE_KEY, MAX_CART_ITEMS } from '../constants'
import { useStandardsCartStore } from '../stores/cart'
import { makeDataset } from './fixtures'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.get(key) ?? null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}

describe('standards cart store', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    })
    setActivePinia(createPinia())
  })

  it('加入时去重并保留顺序', () => {
    const store = useStandardsCartStore()
    const result = store.add(['a1', 'b2', 'a1'])
    expect(result).toEqual({ added: 2, existing: 0, overflow: 0 })
    expect(store.items.map((item) => item.id)).toEqual(['a1', 'b2'])
    expect(store.add(['a1'])).toEqual({ added: 0, existing: 1, overflow: 0 })
  })

  it('上限 500', () => {
    const store = useStandardsCartStore()
    const ids = Array.from({ length: MAX_CART_ITEMS + 2 }, (_, index) => `id-${index}`)
    const result = store.add(ids)
    expect(store.count).toBe(MAX_CART_ITEMS)
    expect(result.added).toBe(MAX_CART_ITEMS)
    expect(result.overflow).toBe(2)
  })

  it('备注写入并可持久化', () => {
    const store = useStandardsCartStore()
    store.add(['a1'])
    store.setNote('a1', '用于第五章')
    expect(store.items[0]?.note).toBe('用于第五章')
    const raw = window.localStorage.getItem(CART_STORAGE_KEY)
    expect(raw).toContain('用于第五章')
  })

  it('上下移动与 setOrder', () => {
    const store = useStandardsCartStore()
    store.add(['a1', 'b2', 'c3'])
    store.move('c3', -1)
    expect(store.items.map((item) => item.id)).toEqual(['a1', 'c3', 'b2'])
    store.setOrder(['b2', 'a1', 'c3'])
    expect(store.items.map((item) => item.id)).toEqual(['b2', 'a1', 'c3'])
  })

  it('按加入时间/标准号排序', () => {
    const store = useStandardsCartStore()
    store.add(['b2', 'a1'])
    const rowsById = makeDataset().byId
    store.sortBy('code', rowsById)
    expect(store.items.map((item) => item.id)).toEqual(['a1', 'b2'])
    store.sortBy('effective', rowsById)
    expect(store.items.map((item) => item.id)).toEqual(['a1', 'b2'])
  })

  it('按标准类型排序，支持自定义顺序', () => {
    const store = useStandardsCartStore()
    store.add(['c3', 'b2', 'a1'])
    const rowsById = makeDataset().byId
    store.sortBy('category', rowsById)
    expect(store.items.map((item) => item.id)).toEqual(['a1', 'b2', 'c3'])
    store.sortBy('category', rowsById, ['group', 'industry', 'national-recommended'])
    expect(store.items.map((item) => item.id)).toEqual(['c3', 'b2', 'a1'])
  })

  it('导入 / 导出 JSON', () => {
    const store = useStandardsCartStore()
    store.add(['a1'])
    store.setNote('a1', '备注')
    const json = store.exportJson()
    expect(JSON.parse(json).items).toHaveLength(1)

    const imported = store.importJson(
      JSON.stringify({ items: [{ id: 'b2', note: '新备注' }, 'c3', { nope: true }] }),
      new Set(['a1', 'b2', 'c3']),
    )
    expect(imported.added).toBe(2)
    expect(imported.invalid).toBe(1)
    expect(store.items.map((item) => item.id)).toEqual(['a1', 'b2', 'c3'])
  })

  it('失效 id 提示与清理', () => {
    const store = useStandardsCartStore()
    store.add(['a1', 'gone'])
    const valid = new Set(['a1'])
    expect(store.missingIds(valid)).toEqual(['gone'])
    expect(store.pruneMissing(valid)).toBe(1)
    expect(store.items.map((item) => item.id)).toEqual(['a1'])
  })

  it('清空', () => {
    const store = useStandardsCartStore()
    store.add(['a1', 'b2'])
    store.clear()
    expect(store.count).toBe(0)
  })
})
