<template>
  <section class="detail-page">
    <WipNotice v-if="wipEntry" :entry="wipEntry" dense />
    <div v-if="loading" class="state-box" role="status">
      <span class="loading loading-spinner loading-md" />
      <span>正在加载标准详情…</span>
    </div>

    <div v-else-if="error" class="state-box state-error" role="alert">
      <p>{{ error }}</p>
      <div class="state-actions">
        <button class="btn btn-sm" type="button" @click="loadDetail">重试</button>
        <button class="btn btn-sm btn-ghost" type="button" @click="backToList">返回标准库</button>
      </div>
    </div>

    <template v-else-if="row">
      <nav class="crumb" aria-label="面包屑">
        <button class="crumb-back" type="button" @click="backToList">← 标准库</button>
        <span v-for="node in specialtyBreadcrumb" :key="node.path" class="crumb-node">
          {{ node.name }}
        </span>
      </nav>

      <header class="detail-head">
        <div class="head-main">
          <p class="code readout">{{ displayCode(row.code) }}</p>
          <h1 class="title">{{ displayTitle(row.title) }}</h1>
          <p v-if="row.titleEn" class="title-en">{{ row.titleEn }}</p>
          <div class="head-badges">
            <span class="std-status" :class="statusBadgeClass(row.status)">{{ row.status }}</span>
            <span class="badge badge-sm badge-outline">{{ row.level }}</span>
            <span class="badge badge-sm" :class="natureBadgeClass(row.nature)">{{ row.nature }}</span>
            <span v-if="row.domain" class="badge badge-sm badge-ghost">{{ row.domain }}</span>
            <span v-if="row.kind === '修改单'" class="badge badge-sm badge-warning">修改单</span>
            <ReviewBadge :reasons="row.review" @click="filterReview" />
          </div>
        </div>
        <div class="head-actions">
          <button
            class="btn btn-sm btn-primary"
            type="button"
            :disabled="cartHasItem"
            @click="addToCart"
          >
            {{ cartHasItem ? '已在引用篮' : '+ 加入引用篮' }}
          </button>
          <button class="btn btn-sm" type="button" @click="copyCitation">
            {{ copiedCitation ? '已复制引用' : '复制引用' }}
          </button>
          <button class="btn btn-sm btn-ghost" type="button" @click="copyCode">
            {{ copiedCode ? '已复制' : '复制标准号' }}
          </button>
        </div>
      </header>

      <div class="std-date-spotlight">
        <div class="std-date-card std-date-card--primary">
          <span class="std-date-label">有效日期</span>
          <strong class="std-date-value">{{ formatDate(row.effective) }}</strong>
          <span class="std-date-hint">
            {{ row.effective ? '标准生效 / 有效日期' : '数据包未提供有效日期' }}
          </span>
        </div>
        <div class="std-date-card">
          <span class="std-date-label">数据更新</span>
          <strong class="std-date-value">{{ dataUpdatedAt }}</strong>
          <span class="std-date-hint">{{ dataUpdatedHint }}</span>
        </div>
      </div>

      <div v-if="row.review.length" class="review-panel">
        <strong>数据待复核</strong>
        <span>{{ reviewText }}</span>
        <span class="review-note">请以正式标准文本为准。</span>
      </div>

      <section class="meta-grid" aria-label="元数据">
        <div class="meta-item">
          <span class="meta-label">发布日期</span>
          <span class="mono">{{ formatDate(row.issued) }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">废止日期</span>
          <span class="mono">{{ formatDate(row.abolished) }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">年份</span>
          <span class="mono">{{ row.year ?? '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">CCS</span>
          <span class="mono">{{ ccsText }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">ICS</span>
          <span class="mono">{{ icsText }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">归口单位</span>
          <span>{{ row.owner || '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">页数</span>
          <span class="mono">{{ row.pages ?? '—' }}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">类型</span>
          <span>{{ row.typeName || '—' }}</span>
        </div>
      </section>

      <section class="block">
        <h2>专业</h2>
        <div class="chip-row">
          <span v-for="name in specialtyNames" :key="name" class="badge badge-sm badge-outline">
            {{ name }}
          </span>
          <span v-if="specialtyNames.length === 0" class="muted">未分类</span>
        </div>
      </section>

      <section v-if="tagGroups.length" class="block">
        <h2>标签</h2>
        <div v-for="group in tagGroups" :key="group.axis.id" class="tag-group">
          <span class="tag-axis">{{ group.axis.name }}</span>
          <div class="chip-row">
            <TagChip
              v-for="key in group.tags"
              :key="key"
              :tag-key="key"
              :tag-by-key="tagByKey"
            />
          </div>
        </div>
      </section>

      <section v-if="row.scope" class="block">
        <h2>适用范围</h2>
        <p class="scope-text">{{ row.scope }}</p>
      </section>
      <section v-else class="block">
        <h2>适用范围</h2>
        <p class="muted">数据包未提供适用范围。</p>
      </section>

      <section v-if="relationGroups.length" class="block">
        <h2>关联关系</h2>
        <div v-for="group in relationGroups" :key="group.key" class="relation-row">
          <span class="relation-label">{{ group.label }}</span>
          <div class="chip-row">
            <button
              v-for="item in group.items"
              :key="`${group.key}:${item.code}`"
              class="relation-chip"
              :class="{ clickable: item.row }"
              type="button"
              :disabled="!item.row"
              @click="openRelated(item)"
            >
              {{ item.code }}
              <span v-if="item.row" class="relation-title">{{ item.row.title }}</span>
            </button>
          </div>
        </div>
      </section>

      <section v-if="detail && (detail.draftingUnits.length || detail.drafters.length)" class="block">
        <h2>研制信息</h2>
        <dl class="kv">
          <template v-if="detail.draftingUnits.length">
            <dt>起草单位</dt>
            <dd>{{ detail.draftingUnits.join('、') }}</dd>
          </template>
          <template v-if="detail.drafters.length">
            <dt>起草人</dt>
            <dd>{{ detail.drafters.join('、') }}</dd>
          </template>
        </dl>
      </section>

      <section v-if="detail && detail.formats.length" class="block">
        <h2>版本</h2>
        <ul class="format-list">
          <li v-for="(format, index) in detail.formats" :key="index">
            <span>{{ format.lang || '—' }}</span>
            <span class="mono">{{ format.spec || '—' }}</span>
          </li>
        </ul>
      </section>

      <section v-if="flagLabels.length" class="block">
        <h2>数据标记</h2>
        <div class="chip-row">
          <span v-for="label in flagLabels" :key="label" class="flag-chip">{{ label }}</span>
        </div>
      </section>

      <footer class="detail-foot">
        <a
          class="btn btn-sm btn-outline"
          href="https://www.cssn.net.cn/"
          target="_blank"
          rel="noopener noreferrer"
        >
          在 CSSN 查询
        </a>
        <span class="foot-note">
          数据来源：中国标准服务网（CSSN）元数据，仅目录信息，不含标准全文。
          <template v-if="dataset">数据包 {{ dataset.meta.bundleId }}。</template>
        </span>
      </footer>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WipNotice from '@/components/common/WipNotice.vue'
import { getWipPage } from '@/config/wip'
import { useSeo } from '@/composables/useSeo'
import { useToast } from '@/composables/useToast'
import '../standards-ui.css'
import {
  cleanupFlagLabel,
  displayCode,
  displayTitle,
  formatDate,
  formatDateTime,
  natureBadgeClass,
  reviewReasonLabel,
  statusBadgeClass,
} from '../constants'
import { formatCitationLine } from '../data/citation'
import {
  loadStandardDetail,
  loadStandardsDataset,
  StandardsDataError,
} from '../data/loader'
import { useStandardsCartStore } from '../stores/cart'
import type { PreparedDataset, StandardDetail, StandardRow, TagNode } from '../types'
import ReviewBadge from '../components/ReviewBadge.vue'
import TagChip from '../components/TagChip.vue'

const route = useRoute()
const router = useRouter()

/** 详情页随标准库整体走「施工中」，摘牌见 src/config/wip.ts */
const wipEntry = getWipPage('StandardDetail')
const toast = useToast()
const cart = useStandardsCartStore()

const dataset = shallowRef<PreparedDataset | null>(null)
const detail = shallowRef<StandardDetail | null>(null)
const loading = ref(true)
const error = ref('')
const copiedCode = ref(false)
const copiedCitation = ref(false)

const sourceId = computed(() => String(route.params.sourceId ?? ''))
const row = computed(() => dataset.value?.byId.get(sourceId.value) ?? null)
const cartHasItem = computed(() => cart.items.some((item) => item.id === sourceId.value))

const specialtyNames = computed(() => {
  const data = dataset.value
  if (!data || !row.value) return []
  return row.value.specs
    .map((path) => data.specialtyByPath.get(path)?.name)
    .filter((name): name is string => Boolean(name))
})

const tagByKey = computed<ReadonlyMap<string, TagNode>>(
  () => dataset.value?.tagByKey ?? new Map<string, TagNode>(),
)

const specialtyBreadcrumb = computed(() => {
  if (!row.value) return []
  const parts = row.value.specs[0]?.split('/') ?? []
  return parts.map((slug, index) => ({
    path: parts.slice(0, index + 1).join('/'),
    name:
      dataset.value?.specialtyByPath.get(parts.slice(0, index + 1).join('/'))?.name ?? slug,
  }))
})

const ccsText = computed(() => {
  const list = detail.value?.ccsList ?? []
  if (list.length) return list.join('、')
  return row.value?.ccs || '—'
})

const icsText = computed(() => {
  const list = detail.value?.icsList ?? []
  if (list.length) return list.join('、')
  return row.value?.ics || '—'
})

const dataUpdatedAt = computed(() => {
  const raw = detail.value?.fetchedAt ?? dataset.value?.meta.generatedAt ?? ''
  return raw ? raw.slice(0, 10) : '—'
})

const dataUpdatedHint = computed(() => {
  const raw = detail.value?.fetchedAt
  const time = raw ? formatDateTime(raw).slice(11) : ''
  const bundle = dataset.value?.meta.bundleId ?? ''
  const parts = [time ? `数据更新于 ${time}` : '', bundle ? `数据包 ${bundle}` : ''].filter(Boolean)
  return parts.join(' · ') || '数据包未提供更新时间'
})

const reviewText = computed(() =>
  row.value ? row.value.review.map(reviewReasonLabel).join('；') : '',
)

const flagLabels = computed(() =>
  row.value ? row.value.flags.map(cleanupFlagLabel) : [],
)

interface TagGroup {
  axis: { id: string; name: string }
  tags: string[]
}

const tagGroups = computed<TagGroup[]>(() => {
  const data = dataset.value
  if (!data || !row.value) return []
  const groups = new Map<string, string[]>()
  for (const key of row.value.tags) {
    const axis = key.split(':')[0] ?? ''
    const list = groups.get(axis) ?? []
    list.push(key)
    groups.set(axis, list)
  }
  return [...groups.entries()]
    .map(([axis, tags]) => {
      const node = data.taxonomy.axes.find((item) => item.id === axis)
      return { axis: { id: axis, name: node?.name ?? axis }, tags }
    })
    .sort((a, b) => a.axis.name.localeCompare(b.axis.name))
})

interface RelationItem {
  code: string
  row: StandardRow | null
}

interface RelationGroup {
  key: string
  label: string
  items: RelationItem[]
}

function normalizeCode(code: string): string {
  return code.replace(/[\s\-/.]/g, '').toUpperCase()
}

function findRelated(code: string): StandardRow | null {
  if (!dataset.value) return null
  const rows = dataset.value.byCodeNorm.get(normalizeCode(code)) ?? []
  return rows.find((item) => item.kind === '标准') ?? rows[0] ?? null
}

const relationGroups = computed<RelationGroup[]>(() => {
  if (!detail.value) return []
  return [
    { key: 'replaces', label: '代替', codes: detail.value.relations.replaces },
    { key: 'replacedBy', label: '被代替', codes: detail.value.relations.replacedBy },
    { key: 'references', label: '引用', codes: detail.value.relations.references },
  ]
    .map((group) => ({
      key: group.key,
      label: group.label,
      items: group.codes.map((code) => ({ code, row: findRelated(code) })),
    }))
    .filter((group) => group.items.length > 0)
})

useSeo({
  title: row.value ? `${row.value.code || '标准详情'}` : '标准详情',
  description: row.value?.title || '通信工程标准详情',
  path: `/standards/${sourceId.value}`,
})

let abortController: AbortController | null = null

async function loadDetail(): Promise<void> {
  if (!sourceId.value) return
  abortController?.abort()
  const controller = new AbortController()
  abortController = controller
  loading.value = true
  error.value = ''
  try {
    const data = await loadStandardsDataset(controller.signal)
    if (controller.signal.aborted) return
    dataset.value = data
    cart.setBundleId(data.meta.bundleId)
    const next = await loadStandardDetail(sourceId.value, data, controller.signal)
    if (controller.signal.aborted) return
    detail.value = next
  } catch (err) {
    if (controller.signal.aborted) return
    error.value =
      err instanceof StandardsDataError
        ? err.message
        : err instanceof Error
          ? err.message
          : '标准详情加载失败'
    detail.value = null
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

function backToList(): void {
  if (window.history.length > 1) router.back()
  else void router.push({ name: 'Standards' })
}

function addToCart(): void {
  if (!row.value) return
  const result = cart.add([row.value.id])
  if (result.added) toast.success('已加入引用篮')
  else if (result.existing) toast.info('该标准已在引用篮中')
}

async function copyCode(): Promise<void> {
  const code = row.value?.code
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
    copiedCode.value = true
    setTimeout(() => {
      copiedCode.value = false
    }, 1600)
    toast.success('标准号已复制')
  } catch {
    toast.error('复制失败，请检查浏览器剪贴板权限')
  }
}

async function copyCitation(): Promise<void> {
  const currentRow = row.value
  const data = dataset.value
  if (!currentRow || !data) return
  const text = formatCitationLine(currentRow, 1, 'plain', data, {
    templateId: 'plain',
    customTemplate: '',
    includeNotes: false,
    notes: new Map(),
    baseUrl: window.location.origin,
  })
  try {
    await navigator.clipboard.writeText(text)
    copiedCitation.value = true
    setTimeout(() => {
      copiedCitation.value = false
    }, 1600)
    toast.success('引用已复制')
  } catch {
    toast.error('复制失败，请检查浏览器剪贴板权限')
  }
}

function filterReview(): void {
  void router.push({ name: 'Standards', query: { ...route.query, review: 'only' } })
}

function openRelated(item: RelationItem): void {
  if (!item.row) return
  void router.push({ name: 'StandardDetail', params: { sourceId: item.row.id } })
}

watch(sourceId, () => void loadDetail(), { immediate: true })
onUnmounted(() => abortController?.abort())
</script>

<style scoped>
.detail-page {
  padding: 1.25rem 1rem 3.5rem;
  max-width: 1000px;
  margin: 0 auto;
}

.crumb {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.72rem;
  opacity: 0.65;
  margin-bottom: 0.8rem;
  flex-wrap: wrap;
}

.crumb-back {
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font-size: 0.72rem;
  cursor: pointer;
  padding: 0;
}

.crumb-node::before {
  content: '/';
  margin-right: 0.4rem;
  opacity: 0.4;
}

.detail-head {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: flex-start;
  justify-content: space-between;
  border-bottom: 1px solid var(--color-base-300);
  padding-bottom: 1rem;
}

.head-main {
  min-width: 0;
  flex: 1;
}

.code {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 650;
  letter-spacing: 0.02em;
}

.title {
  margin: 0.35rem 0 0;
  font-size: 1.35rem;
  font-weight: 600;
  line-height: 1.45;
}

.title-en {
  margin: 0.25rem 0 0;
  font-size: 0.78rem;
  opacity: 0.55;
  line-height: 1.45;
}

.head-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.55rem;
}

.head-actions {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.review-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.8rem;
  border: 1px solid color-mix(in srgb, var(--color-warning) 40%, transparent);
  background: color-mix(in srgb, var(--color-warning) 8%, transparent);
  padding: 0.5rem 0.7rem;
  font-size: 0.74rem;
}

.review-panel strong {
  color: var(--color-warning);
}

.review-note {
  opacity: 0.6;
  margin-left: auto;
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 0.75rem 1.1rem;
  padding: 1rem 0;
  border-bottom: 1px solid var(--color-base-300);
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  font-size: 0.82rem;
}

.meta-label {
  font-size: 0.66rem;
  opacity: 0.5;
}

.block {
  padding: 1rem 0;
  border-bottom: 1px solid var(--color-base-300);
}

.block h2 {
  font-size: 0.78rem;
  font-weight: 600;
  opacity: 0.7;
  margin: 0 0 0.5rem;
  letter-spacing: 0.04em;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  align-items: center;
}

.tag-group + .tag-group {
  margin-top: 0.5rem;
}

.tag-axis {
  display: inline-block;
  font-size: 0.66rem;
  opacity: 0.5;
  margin-bottom: 0.25rem;
}

.scope-text {
  margin: 0;
  line-height: 1.85;
  font-size: 0.88rem;
  white-space: pre-wrap;
}

.relation-row {
  display: grid;
  grid-template-columns: 3.5rem minmax(0, 1fr);
  gap: 0.5rem;
  align-items: start;
}

.relation-row + .relation-row {
  margin-top: 0.5rem;
}

.relation-label {
  font-size: 0.7rem;
  opacity: 0.55;
  padding-top: 0.18rem;
}

.relation-chip {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.68rem;
  padding: 0.08rem 0.4rem;
  cursor: default;
  max-width: 100%;
  white-space: normal;
  text-align: left;
}

.relation-chip.clickable {
  cursor: pointer;
}

.relation-chip.clickable:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.relation-title {
  display: block;
  font-family: var(--font-sans, inherit);
  font-size: 0.64rem;
  opacity: 0.55;
}

.kv {
  display: grid;
  grid-template-columns: 5rem 1fr;
  gap: 0.4rem 0.75rem;
  font-size: 0.82rem;
  margin: 0;
}

.kv dt {
  opacity: 0.5;
}

.kv dd {
  margin: 0;
}

.format-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.8rem;
}

.format-list li {
  display: flex;
  gap: 1rem;
}

.flag-chip {
  font-size: 0.66rem;
  border: 1px solid var(--color-base-300);
  padding: 0.05rem 0.35rem;
  opacity: 0.75;
}

.detail-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding-top: 1.2rem;
}

.foot-note {
  font-size: 0.68rem;
  opacity: 0.5;
  line-height: 1.5;
}

.muted {
  font-size: 0.72rem;
  opacity: 0.45;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.state-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 4rem 1rem;
  opacity: 0.75;
}

.state-error {
  color: var(--color-error);
  opacity: 1;
}

.state-actions {
  display: flex;
  gap: 0.5rem;
}

@media (max-width: 640px) {
  .detail-page {
    padding: 0.9rem 0.7rem 3rem;
  }

  .title {
    font-size: 1.15rem;
  }

  .head-actions {
    width: 100%;
  }

  .head-actions .btn {
    flex: 1;
  }

  .review-note {
    margin-left: 0;
    width: 100%;
  }

  .relation-row {
    grid-template-columns: 1fr;
    gap: 0.2rem;
  }
}
</style>
