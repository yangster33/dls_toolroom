/**
 * 分面计数。
 *
 * 关键点：计算某个维度时**排除该维度自身**的筛选条件，否则选了 5G 后
 * 同轴的 6G 会全部变成 0，用户无法继续组合。专业计数做父子汇总。
 */

import {
  DOMAIN_OPTIONS,
  KIND_OPTIONS,
  LEVEL_OPTIONS,
  MISSING_OPTIONS,
  NATURE_OPTIONS,
  STATUS_OPTIONS,
} from '../constants'
import type { AxisNode, Facets, MissingField, StandardFilters, StandardRow } from '../types'
import { compileFilters, isMissingField, matchesFilters, type MatchOptions } from './query'

function zeroed(keys: readonly string[]): Record<string, number> {
  return Object.fromEntries(keys.map((key) => [key, 0]))
}

export function emptyFacets(): Facets {
  return {
    statuses: zeroed(STATUS_OPTIONS.map((option) => option.value)),
    levels: zeroed(LEVEL_OPTIONS.map((option) => option.value)),
    natures: zeroed(NATURE_OPTIONS.map((option) => option.value)),
    domains: zeroed(DOMAIN_OPTIONS.map((option) => option.value || 'none')),
    specs: {},
    tags: {},
    reasons: {},
    missing: { scope: 0, owner: 0, issued: 0, effective: 0, tags: 0 },
    kinds: zeroed(KIND_OPTIONS.map((option) => option.value)),
    noTags: 0,
  }
}

function domainKey(value: string): string {
  return value || 'none'
}

function increment(target: Record<string, number>, key: string): void {
  target[key] = (target[key] ?? 0) + 1
}

export function computeFacets(
  rows: readonly StandardRow[],
  filters: StandardFilters,
  searchIndex: ReadonlyMap<string, string>,
  axes: readonly AxisNode[],
): Facets {
  const compiled = compileFilters(filters)

  const statuses = zeroed(STATUS_OPTIONS.map((option) => option.value))
  const levels = zeroed(LEVEL_OPTIONS.map((option) => option.value))
  const natures = zeroed(NATURE_OPTIONS.map((option) => option.value))
  const domains = zeroed(DOMAIN_OPTIONS.map((option) => option.value || 'none'))
  const kinds = zeroed(KIND_OPTIONS.map((option) => option.value))
  const specs: Record<string, number> = {}
  const tags: Record<string, number> = {}
  const reasons: Record<string, number> = {}
  const missing: Record<MissingField, number> = {
    scope: 0,
    owner: 0,
    issued: 0,
    effective: 0,
    tags: 0,
  }
  let noTags = 0

  const count = (
    keyOf: (row: StandardRow) => readonly string[],
    options: MatchOptions,
    target: Record<string, number>,
  ) => {
    for (const row of rows) {
      if (!matchesFilters(row, compiled, searchIndex.get(row.id), options)) continue
      for (const key of keyOf(row)) {
        if (key) increment(target, key)
      }
    }
  }

  count((row) => [row.status], { skip: 'status' }, statuses)
  count((row) => [row.level], { skip: 'level' }, levels)
  count((row) => [row.nature], { skip: 'nature' }, natures)
  count((row) => [domainKey(row.domain)], { skip: 'domain' }, domains)
  count((row) => [row.kind], { skip: 'kind' }, kinds)

  for (const row of rows) {
    if (!matchesFilters(row, compiled, searchIndex.get(row.id), { skip: 'spec' })) continue
    const paths = new Set<string>()
    for (const specialtyPath of row.specs) {
      const parts = specialtyPath.split('/')
      for (let index = 1; index <= parts.length; index += 1) {
        paths.add(parts.slice(0, index).join('/'))
      }
    }
    for (const path of paths) increment(specs, path)
  }

  for (const axis of axes) {
    for (const row of rows) {
      if (
        !matchesFilters(row, compiled, searchIndex.get(row.id), {
          skipTagAxis: axis.id,
        })
      ) {
        continue
      }
      for (const key of row.tags) {
        if (key.startsWith(`${axis.id}:`)) increment(tags, key)
      }
    }
  }

  for (const row of rows) {
    if (!matchesFilters(row, compiled, searchIndex.get(row.id), { skip: 'tag' })) continue
    if (row.tags.length === 0) noTags += 1
  }

  count((row) => row.review, { skip: 'reason' }, reasons)

  for (const option of MISSING_OPTIONS) {
    let total = 0
    for (const row of rows) {
      if (!matchesFilters(row, compiled, searchIndex.get(row.id), { skip: 'missing' })) {
        continue
      }
      if (isMissingField(row, option.value)) total += 1
    }
    missing[option.value] = total
  }

  return {
    statuses,
    levels,
    natures,
    domains,
    specs,
    tags,
    reasons,
    missing,
    kinds,
    noTags,
  }
}
