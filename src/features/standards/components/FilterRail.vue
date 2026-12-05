<template>
  <div class="filter-rail-inner">
    <div class="rail-toolbar">
      <span class="rail-title">筛选</span>
      <button v-if="hasActive" class="rail-reset" type="button" @click="emit('reset')">
        重置全部
      </button>
    </div>

    <details class="filter-group" open>
      <summary>
        <span>状态</span>
        <span class="summary-hint">{{ statusSummary }}</span>
      </summary>
      <div class="quick-row">
        <button class="quick-btn" type="button" @click="setStatusOnlyCurrent">仅现行</button>
        <button class="quick-btn" type="button" @click="emit('update', { statuses: [] })">
          全部状态
        </button>
      </div>
      <div class="check-grid">
        <label v-for="option in STATUS_OPTIONS" :key="option.code" class="check-item">
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.statuses.includes(option.value)"
            @change="toggleStatus(option.value)"
          />
          <span class="check-label">{{ option.label }}</span>
          <span class="check-count">{{ count(facets.statuses, option.value) }}</span>
        </label>
      </div>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>层级</span>
        <span class="summary-hint">{{
          filters.levels.length ? `${filters.levels.length} 项` : '全部'
        }}</span>
      </summary>
      <div class="check-grid">
        <label v-for="option in LEVEL_OPTIONS" :key="option.code" class="check-item">
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.levels.includes(option.value)"
            @change="toggleLevel(option.value)"
          />
          <span class="check-label">{{ option.label }}</span>
          <span class="check-count">{{ count(facets.levels, option.value) }}</span>
        </label>
      </div>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>性质</span>
        <span class="summary-hint">{{
          filters.natures.length ? `${filters.natures.length} 项` : '全部'
        }}</span>
      </summary>
      <div class="check-grid">
        <label v-for="option in NATURE_OPTIONS" :key="option.code" class="check-item">
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.natures.includes(option.value)"
            @change="toggleNature(option.value)"
          />
          <span class="check-label">{{ option.label }}</span>
          <span class="check-count">{{ count(facets.natures, option.value) }}</span>
        </label>
      </div>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>领域</span>
        <span class="summary-hint">{{
          filters.domains.length ? `${filters.domains.length} 项` : '全部'
        }}</span>
      </summary>
      <div class="check-grid">
        <label v-for="option in DOMAIN_OPTIONS" :key="option.code" class="check-item">
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.domains.includes(option.value)"
            @change="toggleDomain(option.value)"
          />
          <span class="check-label">{{ option.label }}</span>
          <span class="check-count">
            {{ count(facets.domains, option.value || 'none') }}
          </span>
        </label>
      </div>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>专业</span>
        <span class="summary-hint">{{
          filters.specs.length ? `${filters.specs.length} 项` : '全部'
        }}</span>
      </summary>
      <div class="spec-list">
        <label
          v-for="node in specialtyTree"
          :key="node.path"
          class="check-item spec-item"
          :style="{ paddingLeft: `${node.depth * 0.85}rem` }"
        >
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.specs.includes(node.path)"
            @change="toggleSpec(node.path)"
          />
          <span class="check-label">{{ node.name }}</span>
          <span class="check-count">{{ count(facets.specs, node.path) }}</span>
        </label>
      </div>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>标签</span>
        <span class="summary-hint">{{
          filters.tags.length ? `${filters.tags.length} 项` : '全部'
        }}</span>
      </summary>
      <input
        v-model="tagQuery"
        class="input input-bordered input-xs tag-search"
        type="search"
        placeholder="搜索标签名 / 别名"
        aria-label="搜索标签"
      />
      <div v-for="group in tagGroups" :key="group.axis.id" class="tag-group">
        <div class="tag-group-head">
          <span>{{ group.axis.name }}</span>
          <button
            v-if="group.tags.length > TAG_COLLAPSED_LIMIT"
            class="tag-expand"
            type="button"
            @click="toggleAxis(group.axis.id)"
          >
            {{ expandedAxes.has(group.axis.id) ? '收起' : `展开 ${group.tags.length}` }}
          </button>
        </div>
        <div class="tag-cloud">
          <button
            v-for="tag in visibleTags(group)"
            :key="`${tag.axis}:${tag.slug}`"
            class="tag-filter"
            type="button"
            :class="{ active: filters.tags.includes(`${tag.axis}:${tag.slug}`) }"
            :aria-pressed="filters.tags.includes(`${tag.axis}:${tag.slug}`)"
            @click="toggleTag(`${tag.axis}:${tag.slug}`)"
          >
            {{ tag.name }}
            <span class="tag-count">{{ count(facets.tags, `${tag.axis}:${tag.slug}`) }}</span>
          </button>
          <button
            v-if="group.axis.id === 'tech'"
            class="tag-filter"
            type="button"
            :class="{ active: filters.tags.includes('none') }"
            :aria-pressed="filters.tags.includes('none')"
            @click="toggleTag('none')"
          >
            无标签
            <span class="tag-count">{{ facets.noTags }}</span>
          </button>
        </div>
      </div>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>日期</span>
        <span class="summary-hint">{{ dateSummary }}</span>
      </summary>
      <div class="date-block">
        <span class="date-label">有效日期</span>
        <div class="date-inputs">
          <input
            class="input input-bordered input-xs"
            type="date"
            :value="filters.effectiveFrom"
            aria-label="有效日期起"
            @change="onDate('effectiveFrom', $event)"
          />
          <span class="date-sep">至</span>
          <input
            class="input input-bordered input-xs"
            type="date"
            :value="filters.effectiveTo"
            aria-label="有效日期止"
            @change="onDate('effectiveTo', $event)"
          />
        </div>
        <div class="quick-row">
          <button class="quick-btn" type="button" @click="setRecentYears(3)">近 3 年</button>
          <button class="quick-btn" type="button" @click="setRecentYears(5)">近 5 年</button>
          <button class="quick-btn" type="button" @click="setRecentYears(10)">近 10 年</button>
          <button class="quick-btn" type="button" @click="clearDate('effective')">清除</button>
        </div>
      </div>
      <div class="date-block">
        <span class="date-label">发布日期</span>
        <div class="date-inputs">
          <input
            class="input input-bordered input-xs"
            type="date"
            :value="filters.issuedFrom"
            aria-label="发布日期起"
            @change="onDate('issuedFrom', $event)"
          />
          <span class="date-sep">至</span>
          <input
            class="input input-bordered input-xs"
            type="date"
            :value="filters.issuedTo"
            aria-label="发布日期止"
            @change="onDate('issuedTo', $event)"
          />
        </div>
        <div class="quick-row">
          <button class="quick-btn" type="button" @click="clearDate('issued')">清除</button>
        </div>
      </div>
      <label class="check-item date-unknown">
        <input
          class="checkbox checkbox-xs"
          type="checkbox"
          :checked="filters.includeUnknownDates"
          @change="toggleUnknownDates"
        />
        <span class="check-label">包含日期未知的记录</span>
      </label>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>数据质量</span>
        <span class="summary-hint">{{ reviewSummary }}</span>
      </summary>
      <div class="review-modes">
        <label v-for="option in REVIEW_MODE_OPTIONS" :key="option.value" class="check-item">
          <input
            class="radio radio-xs"
            type="radio"
            name="review-mode"
            :checked="filters.review === option.value"
            @change="emit('update', { review: option.value })"
          />
          <span class="check-label">{{ option.label }}</span>
        </label>
      </div>
      <div class="reason-list">
        <label v-for="reason in reviewReasons" :key="reason" class="check-item">
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.reasons.includes(reason)"
            @change="toggleReason(reason)"
          />
          <span class="check-label">{{ reviewReasonLabel(reason) }}</span>
          <span class="check-count">{{ count(facets.reasons, reason) }}</span>
        </label>
      </div>
      <div class="missing-list">
        <label v-for="option in MISSING_OPTIONS" :key="option.value" class="check-item">
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.missing.includes(option.value)"
            @change="toggleMissing(option.value)"
          />
          <span class="check-label">{{ option.label }}</span>
          <span class="check-count">{{ facets.missing[option.value] }}</span>
        </label>
      </div>
    </details>

    <details class="filter-group" open>
      <summary>
        <span>类型</span>
        <span class="summary-hint">{{
          filters.kinds.length ? `${filters.kinds.length} 项` : '全部'
        }}</span>
      </summary>
      <div class="check-grid">
        <label v-for="option in KIND_OPTIONS" :key="option.code" class="check-item">
          <input
            class="checkbox checkbox-xs"
            type="checkbox"
            :checked="filters.kinds.includes(option.value)"
            @change="toggleKind(option.value)"
          />
          <span class="check-label">{{ option.label }}</span>
          <span class="check-count">{{ count(facets.kinds, option.value) }}</span>
        </label>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  DOMAIN_OPTIONS,
  KIND_OPTIONS,
  LEVEL_OPTIONS,
  MISSING_OPTIONS,
  NATURE_OPTIONS,
  REVIEW_MODE_OPTIONS,
  STATUS_OPTIONS,
  reviewReasonLabel,
} from '../constants'
import { toggleArrayValue } from '../data/query'
import type {
  Facets,
  MissingField,
  StandardFilters,
  StandardKind,
  StandardLevel,
  StandardNature,
  StandardStatus,
  Taxonomy,
} from '../types'

const props = defineProps<{
  filters: StandardFilters
  facets: Facets
  taxonomy: Taxonomy
}>()

const emit = defineEmits<{
  update: [patch: Partial<StandardFilters>]
  reset: []
}>()

const TAG_COLLAPSED_LIMIT = 10
const tagQuery = ref('')
const expandedAxes = ref<Set<string>>(new Set())

const hasActive = computed(
  () =>
    props.filters.q !== '' ||
    props.filters.statuses.length > 0 ||
    props.filters.levels.length > 0 ||
    props.filters.natures.length > 0 ||
    props.filters.domains.length > 0 ||
    props.filters.specs.length > 0 ||
    props.filters.tags.length > 0 ||
    props.filters.issuedFrom !== '' ||
    props.filters.issuedTo !== '' ||
    props.filters.effectiveFrom !== '' ||
    props.filters.effectiveTo !== '' ||
    props.filters.includeUnknownDates ||
    props.filters.review !== 'all' ||
    props.filters.reasons.length > 0 ||
    props.filters.missing.length > 0 ||
    props.filters.kinds.length > 0,
)

const statusSummary = computed(() => {
  if (props.filters.statuses.length === 0) return '全部'
  if (props.filters.statuses.length === 1) return props.filters.statuses[0] ?? '1 项'
  return `${props.filters.statuses.length} 项`
})

const dateSummary = computed(() => {
  const hasEffective = Boolean(props.filters.effectiveFrom || props.filters.effectiveTo)
  const hasIssued = Boolean(props.filters.issuedFrom || props.filters.issuedTo)
  if (!hasEffective && !hasIssued) return '不限'
  if (hasEffective && hasIssued) return '有效 + 发布'
  return hasEffective ? '有效日期' : '发布日期'
})

const reviewSummary = computed(() => {
  if (props.filters.review === 'only') return '仅看复核'
  if (props.filters.review === 'exclude') return '排除复核'
  if (props.filters.reasons.length) return `${props.filters.reasons.length} 个原因`
  if (props.filters.missing.length) return `${props.filters.missing.length} 个缺口`
  return '全部'
})

interface SpecialtyRow {
  path: string
  name: string
  depth: number
}

const specialtyTree = computed<SpecialtyRow[]>(() => {
  const sorted = [...props.taxonomy.specialties].sort(
    (a, b) => a.sort - b.sort || a.path.localeCompare(b.path),
  )
  const byParent = new Map<string, typeof sorted>()
  for (const node of sorted) {
    const parent = node.parent || ''
    const list = byParent.get(parent) ?? []
    list.push(node)
    byParent.set(parent, list)
  }
  const rows: SpecialtyRow[] = []
  const walk = (parent: string, depth: number) => {
    for (const node of byParent.get(parent) ?? []) {
      rows.push({ path: node.path, name: node.name, depth })
      walk(node.path, depth + 1)
    }
  }
  walk('', 0)
  return rows
})

interface TagGroup {
  axis: Taxonomy['axes'][number]
  tags: Taxonomy['tags']
}

const tagGroups = computed<TagGroup[]>(() =>
  props.taxonomy.axes.map((axis) => ({
    axis,
    tags: props.taxonomy.tags.filter((tag) => tag.axis === axis.id),
  })),
)

const reviewReasons = computed(() => {
  const keys = new Set<string>(Object.keys(props.facets.reasons))
  for (const reason of props.filters.reasons) keys.add(reason)
  return [...keys]
    .filter(
      (reason) => (props.facets.reasons[reason] ?? 0) > 0 || props.filters.reasons.includes(reason),
    )
    .sort((a, b) => (props.facets.reasons[b] ?? 0) - (props.facets.reasons[a] ?? 0))
})

function count(map: Record<string, number>, key: string): number {
  return map[key] ?? 0
}

function toggleStatus(value: StandardStatus): void {
  emit('update', { statuses: toggleArrayValue(props.filters.statuses, value) })
}

function toggleLevel(value: StandardLevel): void {
  emit('update', { levels: toggleArrayValue(props.filters.levels, value) })
}

function toggleNature(value: StandardNature): void {
  emit('update', { natures: toggleArrayValue(props.filters.natures, value) })
}

function toggleDomain(value: string): void {
  emit('update', { domains: toggleArrayValue(props.filters.domains, value) })
}

function toggleSpec(path: string): void {
  emit('update', { specs: toggleArrayValue(props.filters.specs, path) })
}

function toggleKind(value: StandardKind): void {
  emit('update', { kinds: toggleArrayValue(props.filters.kinds, value) })
}

function toggleTag(key: string): void {
  emit('update', { tags: toggleArrayValue(props.filters.tags, key) })
}

function toggleReason(reason: string): void {
  emit('update', { reasons: toggleArrayValue(props.filters.reasons, reason) })
}

function toggleMissing(value: MissingField): void {
  emit('update', { missing: toggleArrayValue(props.filters.missing, value) })
}

function toggleAxis(axis: string): void {
  const next = new Set(expandedAxes.value)
  if (next.has(axis)) next.delete(axis)
  else next.add(axis)
  expandedAxes.value = next
}

function visibleTags(group: TagGroup): Taxonomy['tags'] {
  const query = tagQuery.value.trim().toLowerCase()
  let tags = group.tags
  if (query) {
    tags = tags.filter(
      (tag) =>
        tag.name.toLowerCase().includes(query) ||
        tag.slug.toLowerCase().includes(query) ||
        tag.aliases.some((alias) => alias.toLowerCase().includes(query)),
    )
  }
  const selected = tags.filter((tag) => props.filters.tags.includes(`${tag.axis}:${tag.slug}`))
  const rest = tags
    .filter((tag) => !props.filters.tags.includes(`${tag.axis}:${tag.slug}`))
    .sort(
      (a, b) =>
        (props.facets.tags[`${b.axis}:${b.slug}`] ?? 0) -
          (props.facets.tags[`${a.axis}:${a.slug}`] ?? 0) || a.name.localeCompare(b.name),
    )
  const limit = query || expandedAxes.value.has(group.axis.id) ? rest.length : TAG_COLLAPSED_LIMIT
  return [...selected, ...rest.slice(0, limit)]
}

function setStatusOnlyCurrent(): void {
  emit('update', { statuses: ['现行'] })
}

function onDate(
  key: 'issuedFrom' | 'issuedTo' | 'effectiveFrom' | 'effectiveTo',
  event: Event,
): void {
  const value = (event.target as HTMLInputElement).value
  emit('update', { [key]: value } as Partial<StandardFilters>)
}

function clearDate(kind: 'issued' | 'effective'): void {
  if (kind === 'issued') emit('update', { issuedFrom: '', issuedTo: '' })
  else emit('update', { effectiveFrom: '', effectiveTo: '' })
}

function setRecentYears(years: number): void {
  const currentYear = new Date().getFullYear()
  emit('update', {
    effectiveFrom: `${currentYear - years + 1}-01-01`,
    effectiveTo: `${currentYear}-12-31`,
  })
}

function toggleUnknownDates(): void {
  emit('update', { includeUnknownDates: !props.filters.includeUnknownDates })
}
</script>

<style scoped>
.filter-rail-inner {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.82rem;
}

.rail-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.15rem 0 0.5rem;
}

.rail-title {
  font-weight: 600;
  letter-spacing: 0.08em;
  font-size: 0.78rem;
  opacity: 0.8;
}

.rail-reset {
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font-size: 0.72rem;
  cursor: pointer;
}

.filter-group {
  border-top: 1px solid var(--color-base-300);
  padding: 0.55rem 0;
}

.filter-group summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.76rem;
  list-style: none;
}

.filter-group summary::-webkit-details-marker {
  display: none;
}

.filter-group summary::before {
  content: '▸';
  margin-right: 0.25rem;
  opacity: 0.45;
  font-size: 0.65rem;
}

.filter-group[open] summary::before {
  content: '▾';
}

.filter-group summary > span:first-of-type::before {
  content: none;
}

.summary-hint {
  font-weight: 400;
  font-size: 0.66rem;
  opacity: 0.55;
  margin-left: auto;
}

.quick-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin: 0.45rem 0;
}

.quick-btn {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  color: inherit;
  border-radius: 0.125rem;
  font-size: 0.68rem;
  padding: 0.1rem 0.4rem;
  cursor: pointer;
}

.quick-btn:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.check-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.15rem 0.35rem;
}

.check-item {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  min-width: 0;
  padding: 0.12rem 0;
  cursor: pointer;
}

.check-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.check-count {
  margin-left: auto;
  font-size: 0.64rem;
  opacity: 0.45;
  font-variant-numeric: tabular-nums;
}

.spec-list {
  max-height: 15rem;
  overflow: auto;
  margin-top: 0.35rem;
}

.spec-item {
  padding-right: 0.2rem;
}

.tag-search {
  width: 100%;
  margin: 0.4rem 0;
}

.tag-group + .tag-group {
  margin-top: 0.45rem;
}

.tag-group-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.66rem;
  opacity: 0.6;
  margin-bottom: 0.25rem;
}

.tag-expand {
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font-size: 0.64rem;
  cursor: pointer;
}

.tag-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}

.tag-filter {
  border: 1px solid var(--color-base-300);
  background: var(--color-base-100);
  border-radius: 999px;
  padding: 0.08rem 0.4rem;
  font-size: 0.67rem;
  cursor: pointer;
  color: inherit;
}

.tag-filter.active {
  background: var(--color-primary);
  color: var(--color-primary-content);
  border-color: var(--color-primary);
}

.tag-count {
  opacity: 0.55;
  margin-left: 0.15rem;
  font-size: 0.62rem;
  font-variant-numeric: tabular-nums;
}

.date-block + .date-block {
  margin-top: 0.55rem;
}

.date-label {
  font-size: 0.68rem;
  opacity: 0.6;
}

.date-inputs {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.2rem;
}

.date-inputs input {
  min-width: 0;
  flex: 1;
  font-size: 0.68rem;
}

.date-sep {
  font-size: 0.66rem;
  opacity: 0.5;
}

.date-unknown {
  margin-top: 0.5rem;
}

.review-modes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 0.35rem;
}

.reason-list,
.missing-list {
  display: flex;
  flex-direction: column;
  gap: 0.05rem;
}

.missing-list {
  margin-top: 0.3rem;
  border-top: 1px dashed var(--color-base-300);
  padding-top: 0.3rem;
}

@media (max-width: 960px) {
  .filter-rail-inner {
    padding-bottom: 4.5rem;
  }

  .rail-title {
    display: none;
  }

  .rail-toolbar {
    justify-content: flex-end;
    padding: 0.1rem 0 0.35rem;
  }
}
</style>
