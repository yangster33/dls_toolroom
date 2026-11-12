<template>
  <section class="standards-page">
    <header class="page-head">
      <div>
        <h1 class="page-title">标准库</h1>
        <p class="page-sub">
          通信工程标准目录 · 共
          <span class="readout">{{ total }}</span>
          条
          <template v-if="filters.q">（搜索：{{ filters.q }}）</template>
        </p>
      </div>
      <div class="page-head-actions">
        <label class="sr-only" for="std-search">搜索标准</label>
        <input
          id="std-search"
          v-model="searchInput"
          class="input input-bordered input-sm w-64"
          type="search"
          placeholder="标准号 / 标题 / CCS / 标签"
          autocomplete="off"
        />
      </div>
    </header>

    <div class="filter-bar">
      <label class="filter-item">
        <span>状态</span>
        <select
          class="select select-bordered select-sm"
          :value="filters.status"
          @change="onStatusChange"
        >
          <option v-for="opt in STATUS_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </label>

      <label class="filter-item">
        <span>专业</span>
        <select
          class="select select-bordered select-sm max-w-56"
          :value="filters.spec"
          @change="onSelectChange('spec', $event)"
        >
          <option value="">全部专业</option>
          <option v-for="opt in specialtyOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </label>

      <label class="filter-item">
        <span>类型</span>
        <select
          class="select select-bordered select-sm"
          :value="filters.type"
          @change="onSelectChange('type', $event)"
        >
          <option value="">全部类型</option>
          <option v-for="(count, code) in data?.facets.type ?? {}" :key="code" :value="code">
            {{ code }}（{{ count }}）
          </option>
        </select>
      </label>

      <label class="filter-item">
        <span>年份</span>
        <select
          class="select select-bordered select-sm"
          :value="filters.year"
          @change="onSelectChange('year', $event)"
        >
          <option value="">全部年份</option>
          <option v-for="(count, year) in data?.facets.year ?? {}" :key="year" :value="year">
            {{ year }}（{{ count }}）
          </option>
        </select>
      </label>

      <label class="filter-item">
        <span>排序</span>
        <select
          class="select select-bordered select-sm"
          :value="filters.sort || defaultSort"
          @change="onSelectChange('sort', $event)"
        >
          <option v-for="opt in SORT_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </label>

      <button
        v-if="hasActiveFilters"
        class="btn btn-ghost btn-sm"
        type="button"
        @click="resetFilters"
      >
        重置筛选
      </button>
    </div>

    <div v-if="data?.facets.tags.length" class="tag-row">
      <button
        v-for="tag in data.facets.tags"
        :key="tag.slug"
        class="filter-chip"
        type="button"
        :aria-pressed="activeTags.includes(tag.slug)"
        @click="toggleTag(tag.slug)"
      >
        {{ tag.name }}
        <span class="readout">{{ tag.count }}</span>
      </button>
    </div>

    <div v-if="loading" class="state-box" role="status">
      <span class="loading loading-spinner loading-md" />
      <span>正在加载…</span>
    </div>

    <div v-else-if="error" class="state-box state-error" role="alert">
      <p>{{ error }}</p>
      <button class="btn btn-sm" type="button" @click="load">重试</button>
    </div>

    <div v-else-if="!data || data.list.length === 0" class="state-box">
      <p>没有符合条件的标准。</p>
      <button v-if="hasActiveFilters" class="btn btn-sm" type="button" @click="resetFilters">
        清空筛选
      </button>
    </div>

    <template v-else>
      <div class="table-wrap">
        <table class="table table-sm standards-table">
          <thead>
            <tr>
              <th class="col-code">标准号</th>
              <th>标题</th>
              <th class="col-status">状态</th>
              <th class="col-date">实施日期</th>
              <th class="col-ccs">CCS</th>
              <th class="col-spec">专业</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in data.list"
              :key="item.source_id"
              class="ledger-row-row"
              tabindex="0"
              @click="openDetail(item.source_id)"
              @keydown.enter="openDetail(item.source_id)"
            >
              <td class="col-code readout">{{ item.code || '—' }}</td>
              <td class="col-title">
                <span class="title-cn">{{ item.title_cn || '（无中文标题）' }}</span>
                <span v-if="item.title_en" class="title-en">{{ item.title_en }}</span>
              </td>
              <td class="col-status">
                <span class="badge badge-sm" :class="statusClass(item.status)">
                  {{ item.status }}
                </span>
              </td>
              <td class="col-date readout">{{ item.effective_date ?? '—' }}</td>
              <td class="col-ccs readout">{{ item.ccs_code || '—' }}</td>
              <td class="col-spec">
                <span v-for="slug in item.specialties" :key="slug" class="spec-chip">
                  {{ specialtyName(slug) }}
                </span>
                <span v-if="!item.specialties.length" class="text-base-content/40">未分类</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <nav class="pager" aria-label="分页">
        <button
          class="btn btn-sm"
          type="button"
          :disabled="filters.page <= 1"
          @click="goPage(filters.page - 1)"
        >
          上一页
        </button>
        <span class="readout">{{ filters.page }} / {{ totalPages }}</span>
        <button
          class="btn btn-sm"
          type="button"
          :disabled="filters.page >= totalPages"
          @click="goPage(filters.page + 1)"
        >
          下一页
        </button>
      </nav>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import {
  DEFAULT_STATUS,
  SORT_OPTIONS,
  STATUS_OPTIONS,
  useStandardFilters,
} from '@/composables/useStandardFilters'
import {
  fetchSpecialties,
  fetchStandards,
  toSpecialtyOptions,
  type SpecialtyNode,
  type StandardsPage,
} from '@/api/standards'
import { createRequestGate, describeFetchError } from '@/utils/fetchWithTimeout'

useSeo({
  title: '标准库',
  description: '通信工程标准目录：按标准号、标题、专业、CCS/ICS 与状态检索。',
  path: '/standards',
})

const router = useRouter()
const { filters, setFilters } = useStandardFilters()

const gate = createRequestGate()
const loading = ref(false)
const error = ref('')
const data = ref<StandardsPage | null>(null)
const specialties = ref<SpecialtyNode[]>([])
const searchInput = ref(filters.value.q)
const PAGE_SIZE = 20

const total = computed(() => data.value?.total ?? 0)
const totalPages = computed(() =>
  Math.max(1, Math.ceil(total.value / (data.value?.page_size ?? PAGE_SIZE))),
)
const specialtyOptions = computed(() => toSpecialtyOptions(specialties.value))
const specialtyNameBySlug = computed(() => {
  const map = new Map<string, string>()
  for (const node of specialties.value) map.set(node.slug, node.name)
  return map
})
const activeTags = computed(() =>
  filters.value.tag ? filters.value.tag.split(',').filter(Boolean) : [],
)
const defaultSort = computed(() => (filters.value.q ? 'relevance' : 'effective_desc'))
const hasActiveFilters = computed(
  () =>
    Boolean(filters.value.q) ||
    Boolean(filters.value.spec) ||
    Boolean(filters.value.tag) ||
    Boolean(filters.value.type) ||
    Boolean(filters.value.year) ||
    filters.value.status !== DEFAULT_STATUS ||
    filters.value.page > 1,
)

function specialtyName(slug: string): string {
  return specialtyNameBySlug.value.get(slug) ?? slug
}

function statusClass(status: string): string {
  if (status === '现行') return 'badge-success'
  if (status === '作废' || status === '废止') return 'badge-error'
  if (status === '被代替') return 'badge-warning'
  return 'badge-ghost'
}

async function load(): Promise<void> {
  const signal = gate.begin()
  loading.value = true
  error.value = ''
  try {
    const page = await fetchStandards(
      {
        q: filters.value.q,
        spec: filters.value.spec,
        tag: filters.value.tag,
        status: filters.value.status,
        type: filters.value.type,
        year: filters.value.year,
        page: filters.value.page,
        page_size: PAGE_SIZE,
        sort: filters.value.sort || undefined,
      },
      signal,
    )
    if (signal.aborted) return
    data.value = page
  } catch (err) {
    if (signal.aborted) return
    error.value = describeFetchError(err, '/api/standards')
    data.value = null
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

async function loadSpecialties(): Promise<void> {
  try {
    specialties.value = await fetchSpecialties()
  } catch {
    specialties.value = []
  }
}

function onSelectChange(
  key: 'spec' | 'type' | 'year' | 'sort',
  event: Event,
): void {
  const target = event.target as HTMLSelectElement
  setFilters({ [key]: target.value })
}

function onStatusChange(event: Event): void {
  const target = event.target as HTMLSelectElement
  setFilters({ status: target.value })
}

function toggleTag(slug: string): void {
  const next = activeTags.value.includes(slug)
    ? activeTags.value.filter((item) => item !== slug)
    : [...activeTags.value, slug]
  setFilters({ tag: next.join(',') })
}

function goPage(page: number): void {
  if (page < 1 || page > totalPages.value) return
  setFilters({ page })
}

function resetFilters(): void {
  setFilters({ q: '', spec: '', tag: '', status: DEFAULT_STATUS, type: '', year: '', page: 1, sort: '' })
}

function openDetail(sourceId: string): void {
  void router.push({ name: 'StandardDetail', params: { sourceId } })
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchInput, (value) => {
  if (value === filters.value.q) return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    setFilters({ q: value.trim() })
  }, 300)
})

// 前进/后退时把 URL 上的 q 同步回输入框
watch(
  () => filters.value.q,
  (value) => {
    if (value !== searchInput.value) searchInput.value = value
  },
)

watch(filters, load, { immediate: true, deep: true })
onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
  gate.abort()
})
void loadSpecialties()
</script>

<style scoped>
.standards-page {
  padding: 1.5rem 1rem 3rem;
  max-width: 1200px;
  margin: 0 auto;
}

.page-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 1rem;
}

.page-title {
  font-size: 1.6rem;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.page-sub {
  color: var(--color-base-content);
  opacity: 0.7;
  font-size: 0.85rem;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  padding: 0.75rem 0;
  border-top: 1px solid var(--color-base-300);
  border-bottom: 1px solid var(--color-base-300);
}

.filter-item {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.8rem;
  opacity: 0.9;
  white-space: nowrap;
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  padding: 0.75rem 0;
}

.filter-chip {
  border: 1px solid var(--color-base-300);
  border-radius: 999px;
  padding: 0.15rem 0.6rem;
  font-size: 0.75rem;
  display: inline-flex;
  gap: 0.35rem;
  align-items: center;
  cursor: pointer;
}

.filter-chip[aria-pressed='true'] {
  background: var(--color-primary);
  color: var(--color-primary-content);
  border-color: var(--color-primary);
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 3rem 1rem;
  color: var(--color-base-content);
  opacity: 0.75;
}

.state-error {
  color: var(--color-error);
}

.table-wrap {
  overflow-x: auto;
}

.standards-table {
  width: 100%;
}

.standards-table tbody tr {
  cursor: pointer;
}

.col-code {
  white-space: nowrap;
  width: 12rem;
}

.col-status {
  width: 5rem;
}

.col-date {
  width: 7rem;
  white-space: nowrap;
}

.col-ccs {
  width: 5rem;
}

.col-spec {
  width: 10rem;
}

.col-title {
  min-width: 16rem;
}

.title-cn {
  display: block;
}

.title-en {
  display: block;
  font-size: 0.72rem;
  opacity: 0.55;
}

.spec-chip {
  display: inline-block;
  font-size: 0.7rem;
  padding: 0 0.35rem;
  margin-right: 0.25rem;
  border: 1px solid var(--color-base-300);
  border-radius: 4px;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 1rem 0;
}

@media (max-width: 720px) {
  .col-ccs,
  .col-spec,
  .col-date {
    display: none;
  }

  /* 小屏把标准号列收窄、标题列允许换行，并隐藏英文标题，避免横向裁切 */
  .col-code {
    width: 6.5rem;
    white-space: normal;
    font-size: 0.75rem;
  }

  .col-title {
    min-width: 0;
  }

  .title-en {
    display: none;
  }

  .page-head-actions input {
    width: 100%;
  }
}
</style>
