/**
 * 标准库筛选状态 ↔ URL。
 *
 * URL 是筛选的唯一真相：刷新、前进后退、复制链接都能还原。
 * 默认值不写入 URL；旧标准库参数（status=current / spec / tag / sort=effective_desc）兼容。
 */

import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { LocationQuery, LocationQueryValue } from 'vue-router'
import {
  DEFAULT_PAGE_SIZE,
  DOMAIN_CODE_TO_VALUE,
  DOMAIN_OPTIONS,
  DOMAIN_VALUE_TO_CODE,
  KIND_CODE_TO_VALUE,
  KIND_OPTIONS,
  KIND_VALUE_TO_CODE,
  LEVEL_CODE_TO_VALUE,
  LEVEL_OPTIONS,
  LEVEL_VALUE_TO_CODE,
  NATURE_CODE_TO_VALUE,
  NATURE_OPTIONS,
  NATURE_VALUE_TO_CODE,
  PAGE_SIZE_OPTIONS,
  STATUS_CODE_TO_VALUE,
  STATUS_OPTIONS,
  STATUS_VALUE_TO_CODE,
  SORT_OPTIONS,
  createDefaultFilters,
  sortDefaultDir,
} from '../constants'
import type {
  MissingField,
  ReviewMode,
  SortDirection,
  SortKey,
  StandardFilters,
  StandardLevel,
  StandardStatus,
} from '../types'
import { countActiveFilters } from './query'

function first(value: LocationQueryValue | LocationQueryValue[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function split(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function parseMapped<T extends string>(
  raw: string,
  codeToValue: Record<string, T>,
  allowed: readonly T[],
): T[] {
  const result: T[] = []
  for (const item of split(raw)) {
    const mapped = codeToValue[item]
    if (mapped !== undefined) {
      result.push(mapped)
    } else if (allowed.includes(item as T)) {
      result.push(item as T)
    }
  }
  return [...new Set(result)]
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function parseDate(raw: string): string {
  return isIsoDate(raw) ? raw : ''
}

function parseSort(raw: string): SortKey {
  const legacy: Record<string, SortKey> = {
    effective_desc: 'effective',
    newest: 'issued',
    code: 'code',
    relevance: 'relevance',
  }
  if (legacy[raw]) return legacy[raw]
  return SORT_OPTIONS.some((option) => option.value === raw)
    ? (raw as SortKey)
    : 'effective'
}

function parseDirection(raw: string, sort: SortKey): SortDirection {
  if (raw === 'asc' || raw === 'desc') return raw
  return sortDefaultDir(sort)
}

function parseReview(raw: string): ReviewMode {
  return raw === 'only' || raw === 'exclude' ? raw : 'all'
}

function parseMissing(raw: string): MissingField[] {
  const allowed: MissingField[] = ['scope', 'owner', 'issued', 'effective', 'tags']
  return [...new Set(split(raw).filter((item): item is MissingField => allowed.includes(item as MissingField)))]
}

export function parseFilters(query: LocationQuery): StandardFilters {
  const defaults = createDefaultFilters()
  const rawStatus = first(query.status)
  const rawType = first(query.type)
  const typeLevel: Record<string, StandardLevel> = {
    'CN-GB': '国家标准',
    'CN-YD': '行业标准',
    'CN-CECS': '团体标准',
  }

  let statuses: StandardStatus[] = []
  if (rawStatus && rawStatus !== 'all') {
    statuses = parseMapped(
      rawStatus,
      STATUS_CODE_TO_VALUE,
      STATUS_OPTIONS.map((option) => option.value),
    )
  }

  let levels = parseMapped(
    first(query.level),
    LEVEL_CODE_TO_VALUE,
    LEVEL_OPTIONS.map((option) => option.value),
  )
  if (!levels.length && rawType && typeLevel[rawType]) {
    levels = [typeLevel[rawType]]
  }

  const tags = split(first(query.tag)).map((key) =>
    key === 'none' || key.includes(':') ? key : `tech:${key}`,
  )
  const sort = parseSort(first(query.sort))
  const size = Number.parseInt(first(query.size) || first(query.page_size), 10)
  const page = Number.parseInt(first(query.page), 10)

  return {
    ...defaults,
    q: first(query.q),
    statuses,
    levels,
    natures: parseMapped(
      first(query.nature),
      NATURE_CODE_TO_VALUE,
      NATURE_OPTIONS.map((option) => option.value),
    ),
    domains: parseMapped(
      first(query.domain),
      DOMAIN_CODE_TO_VALUE,
      DOMAIN_OPTIONS.map((option) => option.value),
    ),
    specs: [...new Set(split(first(query.spec)))],
    tags: [...new Set(tags)],
    issuedFrom: parseDate(first(query.issuedFrom)),
    issuedTo: parseDate(first(query.issuedTo)),
    effectiveFrom: parseDate(first(query.effectiveFrom)),
    effectiveTo: parseDate(first(query.effectiveTo)),
    includeUnknownDates:
      first(query.unknownDates) === '1' || first(query.unknownDates) === 'true',
    review: parseReview(first(query.review)),
    reasons: [...new Set(split(first(query.reason)))],
    missing: parseMissing(first(query.missing)),
    kinds: parseMapped(
      first(query.kind),
      KIND_CODE_TO_VALUE,
      KIND_OPTIONS.map((option) => option.value),
    ),
    sort,
    dir: parseDirection(first(query.dir), sort),
    page: Number.isFinite(page) && page > 0 ? page : 1,
    size: PAGE_SIZE_OPTIONS.includes(size as (typeof PAGE_SIZE_OPTIONS)[number])
      ? size
      : DEFAULT_PAGE_SIZE,
  }
}

export function serializeFilters(filters: StandardFilters): Record<string, string> {
  const query: Record<string, string> = {}
  if (filters.q) query.q = filters.q
  if (filters.statuses.length) {
    query.status = filters.statuses
      .map((value) => STATUS_VALUE_TO_CODE[value] ?? value)
      .join(',')
  }
  if (filters.levels.length) {
    query.level = filters.levels
      .map((value) => LEVEL_VALUE_TO_CODE[value] ?? value)
      .join(',')
  }
  if (filters.natures.length) {
    query.nature = filters.natures
      .map((value) => NATURE_VALUE_TO_CODE[value] ?? value)
      .join(',')
  }
  if (filters.domains.length) {
    query.domain = filters.domains
      .map((value) => DOMAIN_VALUE_TO_CODE[value] ?? value)
      .join(',')
  }
  if (filters.specs.length) query.spec = filters.specs.join(',')
  if (filters.tags.length) query.tag = filters.tags.join(',')
  if (filters.issuedFrom) query.issuedFrom = filters.issuedFrom
  if (filters.issuedTo) query.issuedTo = filters.issuedTo
  if (filters.effectiveFrom) query.effectiveFrom = filters.effectiveFrom
  if (filters.effectiveTo) query.effectiveTo = filters.effectiveTo
  if (filters.includeUnknownDates) query.unknownDates = '1'
  if (filters.review !== 'all') query.review = filters.review
  if (filters.reasons.length) query.reason = filters.reasons.join(',')
  if (filters.missing.length) query.missing = filters.missing.join(',')
  if (filters.kinds.length) {
    query.kind = filters.kinds
      .map((value) => KIND_VALUE_TO_CODE[value] ?? value)
      .join(',')
  }

  const defaultDir = sortDefaultDir(filters.sort)
  if (filters.sort !== 'effective' || filters.dir !== 'desc') {
    if (filters.sort !== 'effective') query.sort = filters.sort
    if (filters.dir !== defaultDir) query.dir = filters.dir
  }
  if (filters.page > 1) query.page = String(filters.page)
  if (filters.size !== DEFAULT_PAGE_SIZE) query.size = String(filters.size)
  return query
}

export function hasActiveFilters(filters: StandardFilters): boolean {
  return countActiveFilters(filters) > 0
}

export function useStandardFilters() {
  const route = useRoute()
  const router = useRouter()
  const filters = computed(() => parseFilters(route.query))

  function setFilters(
    patch: Partial<StandardFilters>,
    options: { push?: boolean } = {},
  ): void {
    const next: StandardFilters = { ...filters.value, ...patch }
    const filterKeys: Array<keyof StandardFilters> = [
      'q',
      'statuses',
      'levels',
      'natures',
      'domains',
      'specs',
      'tags',
      'issuedFrom',
      'issuedTo',
      'effectiveFrom',
      'effectiveTo',
      'includeUnknownDates',
      'review',
      'reasons',
      'missing',
      'kinds',
      'sort',
      'dir',
      'size',
    ]
    if (patch.page === undefined && filterKeys.some((key) => key in patch)) {
      next.page = 1
    }

    const location = { name: 'Standards', query: serializeFilters(next) }
    if (options.push) {
      void router.push(location)
    } else {
      void router.replace(location)
    }
  }

  function resetFilters(): void {
    const defaults = createDefaultFilters()
    void router.replace({ name: 'Standards', query: serializeFilters(defaults) })
  }

  return { filters, setFilters, resetFilters }
}
