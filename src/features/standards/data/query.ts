/**
 * 标准库筛选：纯函数，不依赖 Vue，便于单测。
 *
 * 语义：
 * - 同维度多选取 OR，跨维度 AND；
 * - 专业选父含子；
 * - 标签按轴分组，同轴 OR、跨轴 AND；
 * - 日期为空默认排除，可显式包含；
 * - 复核原因取 OR，数据缺口取 AND。
 */

import type {
  MissingField,
  StandardFilters,
  StandardRow,
} from '../types'

export type FilterDimension =
  | 'status'
  | 'level'
  | 'nature'
  | 'domain'
  | 'spec'
  | 'tag'
  | 'date'
  | 'review'
  | 'reason'
  | 'missing'
  | 'kind'

export interface MatchOptions {
  skip?: FilterDimension
  /** 只跳过某一个标签轴（用于该轴的分面计数）。 */
  skipTagAxis?: string
}

export interface CompiledFilters {
  terms: string[]
  statuses: Set<string>
  levels: Set<string>
  natures: Set<string>
  domains: Set<string>
  specs: string[]
  tagsByAxis: Map<string, Set<string>>
  noTags: boolean
  issuedFrom: string
  issuedTo: string
  effectiveFrom: string
  effectiveTo: string
  includeUnknownDates: boolean
  review: StandardFilters['review']
  reasons: Set<string>
  missing: Set<MissingField>
  kinds: Set<string>
}

export function compileFilters(filters: StandardFilters): CompiledFilters {
  const tagsByAxis = new Map<string, Set<string>>()
  let noTags = false
  for (const key of filters.tags) {
    if (key === 'none') {
      noTags = true
      continue
    }
    const separator = key.indexOf(':')
    if (separator <= 0) continue
    const axis = key.slice(0, separator)
    const slug = key.slice(separator + 1)
    if (!slug) continue
    const group = tagsByAxis.get(axis) ?? new Set<string>()
    group.add(key)
    tagsByAxis.set(axis, group)
  }

  return {
    terms: filters.q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean),
    statuses: new Set(filters.statuses),
    levels: new Set(filters.levels),
    natures: new Set(filters.natures),
    domains: new Set(filters.domains),
    specs: [...filters.specs],
    tagsByAxis,
    noTags,
    issuedFrom: filters.issuedFrom,
    issuedTo: filters.issuedTo,
    effectiveFrom: filters.effectiveFrom,
    effectiveTo: filters.effectiveTo,
    includeUnknownDates: filters.includeUnknownDates,
    review: filters.review,
    reasons: new Set(filters.reasons),
    missing: new Set(filters.missing),
    kinds: new Set(filters.kinds),
  }
}

export function isMissingField(row: StandardRow, field: MissingField): boolean {
  switch (field) {
    case 'scope':
      return !row.scope
    case 'owner':
      return !row.owner
    case 'issued':
      return !row.issued
    case 'effective':
      return !row.effective
    case 'tags':
      return row.tags.length === 0
  }
}

function dateInRange(value: string | null, from: string, to: string): boolean {
  if (!from && !to) return true
  if (!value) return false
  if (from && value < from) return false
  if (to && value > to) return false
  return true
}

function specialtyMatches(row: StandardRow, selected: readonly string[]): boolean {
  if (selected.length === 0) return true
  return row.specs.some((rowPath) =>
    selected.some(
      (selectedPath) =>
        rowPath === selectedPath || rowPath.startsWith(`${selectedPath}/`),
    ),
  )
}

export function matchesFilters(
  row: StandardRow,
  filters: CompiledFilters,
  searchText: string | undefined,
  options: MatchOptions = {},
): boolean {
  const skip = options.skip

  if (filters.terms.length > 0) {
    const haystack = searchText ?? ''
    if (!haystack) return false
    for (const term of filters.terms) {
      if (!haystack.includes(term)) return false
    }
  }

  if (skip !== 'status' && filters.statuses.size > 0 && !filters.statuses.has(row.status)) {
    return false
  }
  if (skip !== 'level' && filters.levels.size > 0 && !filters.levels.has(row.level)) {
    return false
  }
  if (skip !== 'nature' && filters.natures.size > 0 && !filters.natures.has(row.nature)) {
    return false
  }
  if (skip !== 'domain' && filters.domains.size > 0 && !filters.domains.has(row.domain)) {
    return false
  }
  if (skip !== 'spec' && !specialtyMatches(row, filters.specs)) {
    return false
  }

  if (skip !== 'tag') {
    if (filters.noTags && row.tags.length > 0) return false
    for (const [axis, selected] of filters.tagsByAxis) {
      if (options.skipTagAxis === axis) continue
      let hit = false
      for (const key of row.tags) {
        if (key.startsWith(`${axis}:`) && selected.has(key)) {
          hit = true
          break
        }
      }
      if (!hit) return false
    }
  }

  if (skip !== 'date') {
    const hasIssuedRange = Boolean(filters.issuedFrom || filters.issuedTo)
    const hasEffectiveRange = Boolean(filters.effectiveFrom || filters.effectiveTo)
    if (hasIssuedRange) {
      if (!row.issued) {
        if (!filters.includeUnknownDates) return false
      } else if (!dateInRange(row.issued, filters.issuedFrom, filters.issuedTo)) {
        return false
      }
    }
    if (hasEffectiveRange) {
      if (!row.effective) {
        if (!filters.includeUnknownDates) return false
      } else if (!dateInRange(row.effective, filters.effectiveFrom, filters.effectiveTo)) {
        return false
      }
    }
  }

  if (skip !== 'review') {
    if (filters.review === 'only' && row.review.length === 0) return false
    if (filters.review === 'exclude' && row.review.length > 0) return false
  }
  if (skip !== 'reason' && filters.reasons.size > 0) {
    if (!row.review.some((reason) => filters.reasons.has(reason))) return false
  }

  if (skip !== 'missing' && filters.missing.size > 0) {
    for (const field of filters.missing) {
      if (!isMissingField(row, field)) return false
    }
  }

  if (skip !== 'kind' && filters.kinds.size > 0 && !filters.kinds.has(row.kind)) {
    return false
  }

  return true
}

export function filterRows(
  rows: readonly StandardRow[],
  filters: StandardFilters,
  searchIndex: ReadonlyMap<string, string>,
  options: MatchOptions = {},
): StandardRow[] {
  const compiled = compileFilters(filters)
  return rows.filter((row) =>
    matchesFilters(row, compiled, searchIndex.get(row.id), options),
  )
}

export function toggleArrayValue<T>(values: readonly T[], value: T): T[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value]
}

export function countActiveFilters(filters: StandardFilters): number {
  let count = 0
  if (filters.q) count += 1
  if (filters.statuses.length) count += 1
  if (filters.levels.length) count += 1
  if (filters.natures.length) count += 1
  if (filters.domains.length) count += 1
  if (filters.specs.length) count += 1
  if (filters.tags.length) count += 1
  if (filters.issuedFrom || filters.issuedTo) count += 1
  if (filters.effectiveFrom || filters.effectiveTo) count += 1
  if (filters.includeUnknownDates) count += 1
  if (filters.review !== 'all') count += 1
  if (filters.reasons.length) count += 1
  if (filters.missing.length) count += 1
  if (filters.kinds.length) count += 1
  return count
}
