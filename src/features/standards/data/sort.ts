/**
 * 标准库排序：纯函数。
 *
 * 约定：
 * - 空值（日期/年份/标准号/标题为空）永远排最后；
 * - 同值按标准号稳定排序；
 * - 相关度只在有 q 时有意义，无 q 退化为有效日期倒序。
 */

import { LEVEL_ORDER, STATUS_ORDER } from '../constants'
import type { SortDirection, SortKey, StandardRow, StandardTypeKey } from '../types'
import { DEFAULT_STANDARD_TYPE_ORDER, standardTypeKey } from './typeOrder'

const CODE_COLLATOR = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const TITLE_COLLATOR = new Intl.Collator('zh-Hans-CN', {
  numeric: true,
  sensitivity: 'base',
})

function compareCode(a: StandardRow, b: StandardRow): number {
  if (!a.code && !b.code) return a.id < b.id ? -1 : 1
  if (!a.code) return 1
  if (!b.code) return -1
  const result = CODE_COLLATOR.compare(a.code, b.code)
  if (result !== 0) return result
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

function compareNullable<T>(
  a: T | null,
  b: T | null,
  direction: SortDirection,
  compare: (left: T, right: T) => number,
): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  const result = compare(a, b)
  return direction === 'asc' ? result : -result
}

function relevanceScore(row: StandardRow, query: string): number {
  const lower = query.trim().toLowerCase()
  if (!lower) return 0
  const compact = lower.replace(/[\s\-/.]/g, '')
  const rowCode = row.code.toLowerCase()
  const rowCodeCompact = rowCode.replace(/[\s\-/.]/g, '')
  const rowTitle = row.title.toLowerCase()
  const rowScope = row.scope.toLowerCase()

  let score = 0
  if (rowCodeCompact === compact || row.codeNorm.toLowerCase() === compact) score += 100
  else if (rowCodeCompact.startsWith(compact) || row.codeNorm.toLowerCase().startsWith(compact)) {
    score += 60
  } else if (rowCode.includes(lower)) {
    score += 40
  }
  if (rowTitle.startsWith(lower)) score += 30
  else if (rowTitle.includes(lower)) score += 15
  if (rowScope.includes(lower)) score += 5
  return score
}

function compareByKey(
  a: StandardRow,
  b: StandardRow,
  sort: SortKey,
  direction: SortDirection,
  typeRank: ReadonlyMap<StandardTypeKey, number>,
): number {
  switch (sort) {
    case 'code':
      return compareCode(a, b) * (direction === 'asc' ? 1 : -1)
    case 'issued':
      return compareNullable(a.issued, b.issued, direction, (left, right) =>
        left.localeCompare(right),
      )
    case 'effective':
      return compareNullable(a.effective, b.effective, direction, (left, right) =>
        left.localeCompare(right),
      )
    case 'year':
      return compareNullable(a.year, b.year, direction, (left, right) => left - right)
    case 'title':
      return compareNullable(
        a.title || null,
        b.title || null,
        direction,
        (left, right) => TITLE_COLLATOR.compare(left, right),
      )
    case 'level':
      return compareNullable(
        a.level || null,
        b.level || null,
        direction,
        (left, right) => (LEVEL_ORDER[left] ?? 99) - (LEVEL_ORDER[right] ?? 99),
      )
    case 'status':
      return compareNullable(
        a.status || null,
        b.status || null,
        direction,
        (left, right) => (STATUS_ORDER[left] ?? 99) - (STATUS_ORDER[right] ?? 99),
      )
    case 'category': {
      const rankA = typeRank.get(standardTypeKey(a)) ?? 999
      const rankB = typeRank.get(standardTypeKey(b)) ?? 999
      const result = rankA - rankB
      return direction === 'asc' ? result : -result
    }
    case 'relevance':
      return 0
  }
}

export function sortRows(
  rows: readonly StandardRow[],
  sort: SortKey,
  direction: SortDirection,
  query: string,
  typeOrder: readonly StandardTypeKey[] = DEFAULT_STANDARD_TYPE_ORDER,
): StandardRow[] {
  const result = [...rows]
  const trimmedQuery = query.trim()
  const typeRank = new Map<StandardTypeKey, number>(
    typeOrder.map((key, position) => [key, position]),
  )

  if (sort === 'relevance' && trimmedQuery) {
    result.sort((a, b) => {
      const scoreDiff = relevanceScore(b, trimmedQuery) - relevanceScore(a, trimmedQuery)
      if (scoreDiff !== 0) return scoreDiff
      const dateCompare = compareNullable(a.effective, b.effective, 'desc', (left, right) =>
        left.localeCompare(right),
      )
      if (dateCompare !== 0) return dateCompare
      return compareCode(a, b)
    })
    return result
  }

  const effectiveSort: SortKey = sort === 'relevance' ? 'effective' : sort
  const effectiveDirection = sort === 'relevance' ? 'desc' : direction

  result.sort((a, b) => {
    const keyCompare = compareByKey(a, b, effectiveSort, effectiveDirection, typeRank)
    if (keyCompare !== 0) return keyCompare
    return compareCode(a, b)
  })
  return result
}
