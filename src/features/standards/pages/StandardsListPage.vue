<template>
  <section class="std-page">
    <WipNotice v-if="wipEntry" :entry="wipEntry" />
    <header class="std-head">
      <div class="head-copy">
        <p class="eyebrow">STANDARDS LIBRARY</p>
        <h1>标准库</h1>
        <p class="head-sub">
          通信工程标准目录
          <span class="dot-sep">·</span>
          <span class="readout">{{ meta?.records ?? '—' }}</span> 条
          <template v-if="meta">
            <span class="dot-sep">·</span>
            <span class="std-data-update" :title="meta?.bundleId">
              数据更新 {{ meta?.generatedAt.slice(0, 10) }}
            </span>
          </template>
        </p>
      </div>
      <div class="head-actions">
        <div class="search-box">
          <span class="search-icon" aria-hidden="true">⌕</span>
          <input
            id="std-search"
            v-model="searchInput"
            class="search-input"
            type="search"
            placeholder="标准号 / 标题 / 范围 / 标签"
            autocomplete="off"
            aria-label="搜索标准"
            @keydown.enter="applySearchNow"
          />
          <kbd class="search-kbd">/</kbd>
        </div>
        <button class="cart-trigger" type="button" @click="cartOpen = true">
          <span class="cart-icon" aria-hidden="true">▤</span>
          <span>引用篮</span>
          <span class="cart-badge" :class="{ empty: cartCount === 0 }">{{ cartCount }}</span>
        </button>
      </div>
    </header>

    <div v-if="loading" class="state-box" role="status">
      <span class="loading loading-spinner loading-md" />
      <span>正在加载标准库数据…</span>
      <span class="state-hint">首次加载约 1–2 MB，之后走浏览器缓存</span>
    </div>

    <div v-else-if="loadError" class="state-box state-error" role="alert">
      <p>{{ loadError }}</p>
      <p v-if="loadErrorKind === 'not-built'" class="state-hint">
        先运行 <code>npm run standards:build -- --source &lt;bundle 目录&gt;</code>
      </p>
      <button class="btn btn-sm" type="button" @click="loadData">重试</button>
    </div>

    <div v-else-if="dataset" class="std-layout">
      <aside class="filter-panel" :class="{ open: filterOpen }">
        <div class="filter-mobile-head">
          <span>筛选</span>
          <button class="icon-btn" type="button" aria-label="关闭筛选" @click="filterOpen = false">
            ×
          </button>
        </div>
        <FilterRail
          :filters="filters"
          :facets="facets"
          :taxonomy="dataset.taxonomy"
          @update="onFilterUpdate"
          @reset="resetFilters"
        />
        <div class="filter-mobile-foot">
          <button class="btn btn-sm btn-primary" type="button" @click="filterOpen = false">
            查看 {{ total }} 条结果
          </button>
        </div>
      </aside>
      <div v-if="filterOpen" class="filter-scrim" @click="filterOpen = false" />

      <main class="results-panel">
        <div class="result-bar">
          <div class="result-count">
            命中 <strong class="readout">{{ total }}</strong> 条
            <span v-if="selectedCount" class="result-selected">· 已选 {{ selectedCount }}</span>
          </div>
          <div class="result-tools">
            <button class="mobile-filter-btn" type="button" @click="filterOpen = true">
              筛选
              <span v-if="activeFilterCount" class="filter-count">{{ activeFilterCount }}</span>
            </button>
            <label class="tool-item">
              排序
              <select
                class="select select-bordered select-xs"
                :value="filters.sort"
                @change="onSortChange"
              >
                <option v-for="option in SORT_OPTIONS" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </label>
            <button
              class="type-order-btn"
              type="button"
              title="自定义标准类型排序"
              @click="typeOrderOpen = true"
            >
              类型顺序
            </button>
            <button
              class="dir-btn"
              type="button"
              :aria-label="filters.dir === 'asc' ? '切换为降序' : '切换为升序'"
              :title="filters.dir === 'asc' ? '升序' : '降序'"
              @click="toggleDirection"
            >
              {{ filters.dir === 'asc' ? '↑' : '↓' }}
            </button>
            <label class="tool-item">
              每页
              <select
                class="select select-bordered select-xs"
                :value="String(filters.size)"
                @change="onSizeChange"
              >
                <option v-for="size in PAGE_SIZE_OPTIONS" :key="size" :value="String(size)">
                  {{ size }}
                </option>
              </select>
            </label>
          </div>
        </div>

        <div v-if="activeChips.length" class="chips-row">
          <button
            v-for="chip in visibleChips"
            :key="chip.key"
            class="active-chip"
            type="button"
            :title="`移除：${chip.label}`"
            @click="removeChip(chip)"
          >
            {{ chip.label }} <span aria-hidden="true">×</span>
          </button>
          <span v-if="activeChips.length > visibleChips.length" class="chip-more">
            +{{ activeChips.length - visibleChips.length }}
          </span>
          <button class="chip-clear" type="button" @click="resetFilters">清空筛选</button>
        </div>

        <div v-if="dataset.meta.counts.review > 0" class="review-banner">
          <span>
            数据包中有 <strong>{{ dataset.meta.counts.review }}</strong> 条记录待人工复核
            （专业/标签/状态日期）。
          </span>
          <button class="link-btn" type="button" @click="showOnlyReview">
            {{ filters.review === 'only' ? '取消只看复核' : '仅看复核' }}
          </button>
        </div>

        <StandardsTable
          v-if="pageRows.length"
          :rows="pageRows"
          :dataset="dataset"
          :selected="selectedIds"
          :cart-ids="cart.ids"
          :sort="filters.sort"
          :dir="filters.dir"
          @open="openDetail"
          @toggle="toggleRow"
          @toggle-page="togglePage"
          @add="addOne"
          @review="filterReviewOnly"
          @sort="onSortKey"
        />

        <div v-else class="state-box empty-box">
          <p>没有符合条件的标准。</p>
          <div class="empty-actions">
            <button class="btn btn-sm" type="button" @click="resetFilters">清空筛选</button>
            <button class="btn btn-sm btn-ghost" type="button" @click="showOnlyCurrent">
              只看现行
            </button>
          </div>
        </div>

        <nav v-if="totalPages > 1" class="pager" aria-label="分页">
          <button class="pager-btn" type="button" :disabled="filters.page <= 1" @click="goPage(1)">
            首页
          </button>
          <button
            class="pager-btn"
            type="button"
            :disabled="filters.page <= 1"
            @click="goPage(filters.page - 1)"
          >
            上一页
          </button>
          <button
            v-for="page in pageNumbers"
            :key="page"
            class="pager-btn page-number"
            :class="{ active: page === filters.page }"
            type="button"
            @click="goPage(page)"
          >
            {{ page }}
          </button>
          <button
            class="pager-btn"
            type="button"
            :disabled="filters.page >= totalPages"
            @click="goPage(filters.page + 1)"
          >
            下一页
          </button>
          <button
            class="pager-btn"
            type="button"
            :disabled="filters.page >= totalPages"
            @click="goPage(totalPages)"
          >
            末页
          </button>
          <span class="pager-info readout">{{ filters.page }} / {{ totalPages }}</span>
        </nav>
      </main>
    </div>

    <div v-if="selectedCount" class="bulk-bar">
      <span>已选 <strong>{{ selectedCount }}</strong> 项</span>
      <div class="bulk-actions">
        <button class="btn btn-sm btn-primary" type="button" @click="addSelected">
          加入引用篮
        </button>
        <button class="btn btn-sm btn-ghost" type="button" @click="clearSelection">
          取消选择
        </button>
      </div>
    </div>

    <CartDrawer
      v-if="dataset"
      :open="cartOpen"
      :dataset="dataset"
      @close="cartOpen = false"
      @export="openExport"
      @open-item="openDetailFromCart"
      @type-order="typeOrderOpen = true"
    />

    <TypeOrderDialog :open="typeOrderOpen" @close="typeOrderOpen = false" />

    <ExportDialog
      v-if="dataset"
      :open="exportOpen"
      :rows="exportRows"
      :dataset="dataset"
      :scope-label="exportScopeLabel"
      :notes="exportNotes"
      @close="exportOpen = false"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WipNotice from '@/components/common/WipNotice.vue'
import { getWipPage } from '@/config/wip'
import { useSeo } from '@/composables/useSeo'
import { useToast } from '@/composables/useToast'
import '../standards-ui.css'
import {
  MISSING_OPTIONS,
  PAGE_SIZE_OPTIONS,
  SORT_OPTIONS,
  reviewReasonLabel,
  sortDefaultDir,
} from '../constants'
import {
  loadStandardsDataset,
  StandardsDataError,
  type StandardsDataErrorKind,
} from '../data/loader'
import { computeFacets, emptyFacets } from '../data/facets'
import { countActiveFilters, filterRows } from '../data/query'
import { sortRows } from '../data/sort'
import { useStandardFilters } from '../data/url'
import { useStandardsCartStore } from '../stores/cart'
import { useStandardTypeOrderStore } from '../stores/typeOrder'
import type { Facets, PreparedDataset, SortKey, StandardFilters, StandardRow } from '../types'
import FilterRail from '../components/FilterRail.vue'
import StandardsTable from '../components/StandardsTable.vue'
import CartDrawer from '../components/CartDrawer.vue'
import ExportDialog from '../components/ExportDialog.vue'
import TypeOrderDialog from '../components/TypeOrderDialog.vue'

useSeo({
  title: '标准库',
  description: '通信工程标准目录：按标准号、标题、专业、标签、日期与状态检索，支持引用篮与 Word/Excel 导出。',
  path: '/standards',
})

const route = useRoute()
const router = useRouter()

/** 标准库未完成验收：页面顶部挂「施工中」，摘牌见 src/config/wip.ts */
const wipEntry = getWipPage('Standards')
const toast = useToast()
const cart = useStandardsCartStore()
const typeOrderStore = useStandardTypeOrderStore()
const { filters, setFilters, resetFilters } = useStandardFilters()

const dataset = shallowRef<PreparedDataset | null>(null)
const loading = ref(true)
const loadError = ref('')
const loadErrorKind = ref<StandardsDataErrorKind | ''>('')
const cartOpen = ref(false)
const filterOpen = ref(false)
const selectedIds = ref<Set<string>>(new Set())
const searchInput = ref(filters.value.q)
const typeOrderOpen = ref(false)
const exportOpen = ref(false)
const exportRows = ref<StandardRow[]>([])
const exportNotes = ref<Map<string, string>>(new Map())
const exportScopeLabel = ref('')

let abortController: AbortController | null = null
let searchTimer: ReturnType<typeof setTimeout> | undefined

const meta = computed(() => dataset.value?.meta ?? null)
const cartCount = computed(() => cart.count)
const facets = computed<Facets>(() =>
  dataset.value
    ? computeFacets(
        dataset.value.rows,
        filters.value,
        dataset.value.searchIndex,
        dataset.value.taxonomy.axes,
      )
    : emptyFacets(),
)

const filteredRows = computed(() => {
  if (!dataset.value) return []
  return filterRows(dataset.value.rows, filters.value, dataset.value.searchIndex)
})

const sortedRows = computed(() => {
  if (!dataset.value) return []
  return sortRows(
    filteredRows.value,
    filters.value.sort,
    filters.value.dir,
    filters.value.q,
    typeOrderStore.order,
  )
})

const total = computed(() => sortedRows.value.length)
const totalPages = computed(() =>
  Math.max(1, Math.ceil(total.value / Math.max(1, filters.value.size))),
)
const pageRows = computed(() => {
  const start = (filters.value.page - 1) * filters.value.size
  return sortedRows.value.slice(start, start + filters.value.size)
})
const selectedCount = computed(() => selectedIds.value.size)
const activeFilterCount = computed(() => countActiveFilters(filters.value))

const pageNumbers = computed(() => {
  const pages: number[] = []
  const current = filters.value.page
  const start = Math.max(1, current - 2)
  const end = Math.min(totalPages.value, current + 2)
  for (let page = start; page <= end; page += 1) pages.push(page)
  if (!pages.includes(1)) pages.unshift(1)
  if (!pages.includes(totalPages.value)) pages.push(totalPages.value)
  return [...new Set(pages)].sort((a, b) => a - b)
})

interface ActiveChip {
  key: string
  label: string
  patch: Partial<StandardFilters>
}

const activeChips = computed<ActiveChip[]>(() => {
  const chips: ActiveChip[] = []
  const current = filters.value
  if (current.q) {
    chips.push({ key: 'q', label: `搜索：${current.q}`, patch: { q: '' } })
  }
  for (const value of current.statuses) {
    chips.push({
      key: `status:${value}`,
      label: `状态：${value}`,
      patch: { statuses: current.statuses.filter((item) => item !== value) },
    })
  }
  for (const value of current.levels) {
    chips.push({
      key: `level:${value}`,
      label: `层级：${value}`,
      patch: { levels: current.levels.filter((item) => item !== value) },
    })
  }
  for (const value of current.natures) {
    chips.push({
      key: `nature:${value}`,
      label: `性质：${value}`,
      patch: { natures: current.natures.filter((item) => item !== value) },
    })
  }
  for (const value of current.domains) {
    chips.push({
      key: `domain:${value}`,
      label: `领域：${value || '未标注'}`,
      patch: { domains: current.domains.filter((item) => item !== value) },
    })
  }
  for (const value of current.specs) {
    const name = dataset.value?.specialtyByPath.get(value)?.name ?? value
    chips.push({
      key: `spec:${value}`,
      label: `专业：${name}`,
      patch: { specs: current.specs.filter((item) => item !== value) },
    })
  }
  for (const value of current.tags) {
    const name = dataset.value?.tagByKey.get(value)?.name ?? value
    chips.push({
      key: `tag:${value}`,
      label: `标签：${name}`,
      patch: { tags: current.tags.filter((item) => item !== value) },
    })
  }
  if (current.effectiveFrom || current.effectiveTo) {
    chips.push({
      key: 'effective-range',
      label: `有效：${current.effectiveFrom || '…'} ~ ${current.effectiveTo || '…'}`,
      patch: { effectiveFrom: '', effectiveTo: '' },
    })
  }
  if (current.issuedFrom || current.issuedTo) {
    chips.push({
      key: 'issued-range',
      label: `发布：${current.issuedFrom || '…'} ~ ${current.issuedTo || '…'}`,
      patch: { issuedFrom: '', issuedTo: '' },
    })
  }
  if (current.includeUnknownDates) {
    chips.push({
      key: 'unknown-dates',
      label: '含日期未知',
      patch: { includeUnknownDates: false },
    })
  }
  if (current.review !== 'all') {
    chips.push({
      key: 'review',
      label: current.review === 'only' ? '仅看复核' : '排除复核',
      patch: { review: 'all' },
    })
  }
  for (const value of current.reasons) {
    chips.push({
      key: `reason:${value}`,
      label: `复核：${reviewReasonLabel(value)}`,
      patch: { reasons: current.reasons.filter((item) => item !== value) },
    })
  }
  for (const value of current.missing) {
    const label = MISSING_OPTIONS.find((option) => option.value === value)?.label ?? value
    chips.push({
      key: `missing:${value}`,
      label: `缺口：${label}`,
      patch: { missing: current.missing.filter((item) => item !== value) },
    })
  }
  for (const value of current.kinds) {
    chips.push({
      key: `kind:${value}`,
      label: `类型：${value}`,
      patch: { kinds: current.kinds.filter((item) => item !== value) },
    })
  }
  return chips
})

const visibleChips = computed(() => activeChips.value.slice(0, 8))

async function loadData(): Promise<void> {
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  loading.value = true
  loadError.value = ''
  loadErrorKind.value = ''
  try {
    const data = await loadStandardsDataset(controller.signal)
    if (controller.signal.aborted) return
    dataset.value = data
    cart.setBundleId(data.meta.bundleId)
  } catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof StandardsDataError) {
      loadError.value = error.message
      loadErrorKind.value = error.kind
    } else {
      loadError.value = error instanceof Error ? error.message : '标准库数据加载失败'
    }
    dataset.value = null
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

function onFilterUpdate(patch: Partial<StandardFilters>): void {
  setFilters(patch)
}

function onSortChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as SortKey
  setFilters({ sort: value, dir: sortDefaultDir(value) })
}

function onSortKey(key: SortKey): void {
  if (filters.value.sort === key) {
    toggleDirection()
    return
  }
  setFilters({ sort: key, dir: sortDefaultDir(key) })
}

function toggleDirection(): void {
  setFilters({ dir: filters.value.dir === 'asc' ? 'desc' : 'asc' })
}

function onSizeChange(event: Event): void {
  const size = Number.parseInt((event.target as HTMLSelectElement).value, 10)
  if (Number.isFinite(size)) setFilters({ size })
}

function goPage(page: number): void {
  if (page < 1 || page > totalPages.value) return
  setFilters({ page })
}

function toggleRow(id: string): void {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function togglePage(): void {
  const pageIds = pageRows.value.map((row) => row.id)
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.value.has(id))
  const next = new Set(selectedIds.value)
  for (const id of pageIds) {
    if (allSelected) next.delete(id)
    else next.add(id)
  }
  selectedIds.value = next
}

function clearSelection(): void {
  selectedIds.value = new Set()
}

function addIds(ids: readonly string[]): void {
  if (!ids.length) return
  const result = cart.add(ids)
  if (result.added) toast.success(`已加入引用篮 ${result.added} 项`)
  if (result.existing) toast.info(`${result.existing} 项已在引用篮中`)
  if (result.overflow) toast.warning(`引用篮上限 500 项，${result.overflow} 项未加入`)
}

function addOne(id: string): void {
  addIds([id])
}

function addSelected(): void {
  addIds([...selectedIds.value])
  clearSelection()
}

function openDetail(id: string): void {
  void router.push({
    name: 'StandardDetail',
    params: { sourceId: id },
    query: route.query,
  })
}

function openDetailFromCart(id: string): void {
  cartOpen.value = false
  openDetail(id)
}

function showOnlyReview(): void {
  setFilters({
    review: filters.value.review === 'only' ? 'all' : 'only',
  })
}

function filterReviewOnly(): void {
  setFilters({ review: 'only' })
}

function showOnlyCurrent(): void {
  setFilters({ statuses: ['现行'] })
}

function removeChip(chip: ActiveChip): void {
  setFilters(chip.patch)
}

function openExport(scope: 'selected' | 'all', ids: readonly string[]): void {
  if (!dataset.value) return
  const allowed = new Set(ids)
  const requested = cart.items.filter(
    (item) => scope === 'all' || allowed.has(item.id),
  )
  const rows = requested
    .map((item) => dataset.value?.byId.get(item.id))
    .filter((row): row is StandardRow => Boolean(row))
  if (rows.length === 0) {
    toast.warning(scope === 'selected' ? '引用篮中没有选中的项' : '引用篮是空的')
    return
  }
  exportRows.value = rows
  exportNotes.value = new Map(requested.map((item) => [item.id, item.note]))
  exportScopeLabel.value = scope === 'selected' ? '引用篮选中项' : '引用篮全部'
  exportOpen.value = true
}

function applySearchNow(): void {
  if (searchTimer) clearTimeout(searchTimer)
  setFilters({ q: searchInput.value.trim() })
}

function onSearchKeydown(event: KeyboardEvent): void {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  event.preventDefault()
  document.querySelector<HTMLInputElement>('#std-search')?.focus()
}

watch(searchInput, (value) => {
  if (value === filters.value.q) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    setFilters({ q: value.trim() })
  }, 240)
})

watch(
  () => filters.value.q,
  (value) => {
    if (value === searchInput.value) return
    searchInput.value = value
  },
)

watch(total, () => {
  if (filters.value.page > totalPages.value) {
    setFilters({ page: totalPages.value })
  }
})

onMounted(() => {
  window.addEventListener('keydown', onSearchKeydown)
  void loadData()
})

onUnmounted(() => {
  abortController?.abort()
  if (searchTimer) clearTimeout(searchTimer)
  window.removeEventListener('keydown', onSearchKeydown)
})
</script>

<style scoped>
.std-page {
  padding: 1.25rem 1rem 4rem;
  max-width: 1440px;
  margin: 0 auto;
}

.std-head {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 1rem;
}

.eyebrow {
  margin: 0 0 0.2rem;
  font-size: 0.62rem;
  letter-spacing: 0.22em;
  opacity: 0.45;
}

.std-head h1 {
  margin: 0;
  font-size: 1.7rem;
  font-weight: 650;
  letter-spacing: 0.02em;
}

.head-sub {
  margin: 0.25rem 0 0;
  font-size: 0.78rem;
  opacity: 0.65;
}

.dot-sep {
  margin: 0 0.3rem;
  opacity: 0.4;
}

.meta-version {
  font-size: 0.7rem;
  opacity: 0.65;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.search-box {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 0.55rem;
  font-size: 1rem;
  opacity: 0.45;
  pointer-events: none;
}

.search-input {
  width: min(340px, 60vw);
  height: 2.1rem;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  padding: 0 2.2rem 0 1.9rem;
  font-size: 0.8rem;
  border-radius: 0.125rem;
}

.search-input:focus {
  outline: 2px solid var(--color-primary);
  outline-offset: -1px;
}

.search-kbd {
  position: absolute;
  right: 0.45rem;
  font-size: 0.62rem;
  opacity: 0.35;
  border: 1px solid var(--color-base-300);
  padding: 0 0.2rem;
  border-radius: 0.125rem;
}

.cart-trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  height: 2.1rem;
  padding: 0 0.6rem;
  font-size: 0.78rem;
  cursor: pointer;
  border-radius: 0.125rem;
}

.cart-trigger:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.cart-icon {
  font-size: 0.95rem;
  opacity: 0.7;
}

.cart-badge {
  min-width: 1.15rem;
  height: 1.15rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  background: var(--color-primary);
  color: var(--color-primary-content);
  font-size: 0.62rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-variant-numeric: tabular-nums;
}

.cart-badge.empty {
  background: var(--color-base-300);
  color: var(--color-base-content);
  opacity: 0.6;
}

.std-layout {
  display: grid;
  grid-template-columns: 16.5rem minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

.filter-panel {
  position: sticky;
  top: 4.5rem;
  max-height: calc(100vh - 5.5rem);
  overflow: auto;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  padding: 0.6rem 0.75rem 0.8rem;
  border-radius: 0.125rem;
}

.filter-mobile-head,
.filter-mobile-foot,
.filter-scrim {
  display: none;
}

.results-panel {
  min-width: 0;
}

.result-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.5rem;
}

.result-count {
  font-size: 0.78rem;
  opacity: 0.75;
}

.result-count strong {
  font-size: 1rem;
  opacity: 1;
}

.result-selected {
  color: var(--color-primary);
}

.result-tools {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.tool-item {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.7rem;
  opacity: 0.8;
  white-space: nowrap;
}

.dir-btn {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  width: 1.8rem;
  height: 1.55rem;
  cursor: pointer;
  font-size: 0.75rem;
}

.type-order-btn {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  height: 1.55rem;
  padding: 0 0.45rem;
  font-size: 0.68rem;
  cursor: pointer;
  white-space: nowrap;
}

.type-order-btn:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.mobile-filter-btn {
  display: none;
  align-items: center;
  gap: 0.25rem;
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  height: 1.7rem;
  padding: 0 0.5rem;
  font-size: 0.72rem;
  cursor: pointer;
}

.filter-count {
  background: var(--color-primary);
  color: var(--color-primary-content);
  border-radius: 999px;
  padding: 0 0.25rem;
  font-size: 0.6rem;
}

.chips-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  margin: 0.4rem 0 0.55rem;
}

.active-chip {
  border: 1px solid color-mix(in srgb, var(--color-primary) 35%, var(--color-base-300));
  background: color-mix(in srgb, var(--color-primary) 6%, var(--color-base-100));
  color: inherit;
  border-radius: 999px;
  font-size: 0.68rem;
  padding: 0.08rem 0.45rem;
  cursor: pointer;
}

.active-chip:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.chip-more {
  font-size: 0.65rem;
  opacity: 0.5;
}

.chip-clear {
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font-size: 0.68rem;
  cursor: pointer;
  margin-left: 0.2rem;
}

.review-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  border: 1px solid color-mix(in srgb, var(--color-warning) 35%, transparent);
  background: color-mix(in srgb, var(--color-warning) 8%, transparent);
  padding: 0.4rem 0.6rem;
  font-size: 0.72rem;
  margin-bottom: 0.55rem;
}

.link-btn {
  border: 0;
  background: transparent;
  color: var(--color-warning);
  text-decoration: underline;
  cursor: pointer;
  font-size: 0.7rem;
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.65rem;
  padding: 4rem 1rem;
  opacity: 0.75;
}

.state-error {
  color: var(--color-error);
  opacity: 1;
}

.state-hint {
  font-size: 0.72rem;
  opacity: 0.6;
}

.state-hint code {
  font-size: 0.68rem;
  background: var(--color-base-200);
  padding: 0.1rem 0.25rem;
}

.empty-box {
  border: 1px dashed var(--color-base-300);
  margin-top: 0.5rem;
}

.empty-actions {
  display: flex;
  gap: 0.5rem;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  flex-wrap: wrap;
  padding: 1rem 0 0.5rem;
}

.pager-btn {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  min-width: 1.7rem;
  height: 1.65rem;
  padding: 0 0.35rem;
  font-size: 0.7rem;
  cursor: pointer;
  border-radius: 0.125rem;
}

.pager-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.pager-btn.active {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: var(--color-primary-content);
}

.pager-info {
  margin-left: 0.4rem;
  font-size: 0.68rem;
  opacity: 0.5;
}

.bulk-bar {
  position: fixed;
  left: 50%;
  bottom: 1.1rem;
  transform: translateX(-50%);
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 1rem;
  background: var(--color-neutral);
  color: var(--color-neutral-content);
  border: 1px solid color-mix(in srgb, var(--color-neutral-content) 18%, transparent);
  padding: 0.5rem 0.75rem;
  box-shadow: 0 8px 30px rgb(0 0 0 / 22%);
  font-size: 0.78rem;
  max-width: calc(100vw - 1.5rem);
}

.bulk-actions {
  display: flex;
  gap: 0.4rem;
}

.icon-btn {
  border: 0;
  background: transparent;
  font-size: 1.3rem;
  cursor: pointer;
  color: inherit;
  opacity: 0.6;
}

@media (max-width: 960px) {
  .std-layout {
    grid-template-columns: 1fr;
  }

  .filter-panel {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 70;
    width: min(22rem, 88vw);
    max-height: none;
    transform: translateX(-105%);
    transition: transform 160ms ease;
    box-shadow: 12px 0 40px rgb(0 0 0 / 18%);
    padding-bottom: 0;
  }

  .filter-panel.open {
    transform: translateX(0);
  }

  .filter-mobile-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-weight: 600;
    border-bottom: 1px solid var(--color-base-300);
    padding-bottom: 0.5rem;
    margin-bottom: 0.4rem;
  }

  .filter-mobile-foot {
    display: block;
    position: sticky;
    bottom: 0;
    background: var(--color-base-100);
    border-top: 1px solid var(--color-base-300);
    padding: 0.6rem 0;
  }

  .filter-mobile-foot .btn {
    width: 100%;
    white-space: nowrap;
  }

  .filter-scrim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgb(0 0 0 / 35%);
  }

  .mobile-filter-btn {
    display: inline-flex;
  }
}

@media (max-width: 720px) {
  .std-page {
    padding: 0.9rem 0.6rem 4.5rem;
  }

  .std-head h1 {
    font-size: 1.4rem;
  }

  .head-actions {
    width: 100%;
  }

  .search-box {
    flex: 1;
  }

  .search-input {
    width: 100%;
  }

  .search-kbd {
    display: none;
  }

  .cart-trigger {
    flex: none;
  }

  .result-tools {
    width: 100%;
    justify-content: space-between;
  }

  .bulk-bar {
    left: 0.6rem;
    right: 0.6rem;
    bottom: 0.6rem;
    transform: none;
    max-width: none;
    justify-content: space-between;
  }
}
</style>
