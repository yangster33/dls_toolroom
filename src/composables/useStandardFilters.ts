/**
 * 标准库筛选状态 ↔ URL 双向同步。
 *
 * G3：URL 是唯一状态源，刷新 / 前进后退 / 复制链接都能还原。
 * 不把筛选放进 pinia，避免 URL 与 store 两份真相。
 */

import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { LocationQuery, LocationQueryValue } from 'vue-router'

export interface StandardFilters {
  q: string
  spec: string
  tag: string
  status: string
  type: string
  year: string
  page: number
  sort: string
}

export const DEFAULT_STATUS = 'current'

export const STATUS_OPTIONS = [
  { value: 'current', label: '现行' },
  { value: 'all', label: '全部状态' },
  { value: '作废', label: '作废' },
  { value: '被代替', label: '被代替' },
  { value: '废止', label: '废止' },
  { value: '未生效', label: '未生效' },
]

export const SORT_OPTIONS = [
  { value: 'relevance', label: '相关度' },
  { value: 'newest', label: '最新' },
  { value: 'code', label: '标准号' },
  { value: 'effective_desc', label: '实施日期' },
]

function text(value: LocationQueryValue | LocationQueryValue[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function readFilters(query: LocationQuery): StandardFilters {
  const page = Number.parseInt(text(query.page), 10)
  return {
    q: text(query.q),
    spec: text(query.spec),
    tag: text(query.tag),
    status: text(query.status) || DEFAULT_STATUS,
    type: text(query.type),
    year: text(query.year),
    page: Number.isFinite(page) && page > 0 ? page : 1,
    sort: text(query.sort),
  }
}

function toQuery(filters: StandardFilters): Record<string, string> {
  const query: Record<string, string> = {}
  if (filters.q) query.q = filters.q
  if (filters.spec) query.spec = filters.spec
  if (filters.tag) query.tag = filters.tag
  if (filters.status && filters.status !== DEFAULT_STATUS) query.status = filters.status
  if (filters.type) query.type = filters.type
  if (filters.year) query.year = filters.year
  if (filters.page > 1) query.page = String(filters.page)
  if (filters.sort) query.sort = filters.sort
  return query
}

export function useStandardFilters() {
  const route = useRoute()
  const router = useRouter()

  const filters = computed<StandardFilters>(() => readFilters(route.query))

  /** 改筛选条件默认回到第 1 页；只翻页时保留其它条件。 */
  function setFilters(
    patch: Partial<StandardFilters>,
    options: { replace?: boolean } = {},
  ): void {
    const next: StandardFilters = { ...filters.value, ...patch }
    const changesFilter = (
      ['q', 'spec', 'tag', 'status', 'type', 'year', 'sort'] as const
    ).some((key) => patch[key] !== undefined)
    if (changesFilter && patch.page === undefined) {
      next.page = 1
    }
    const location = { path: '/standards', query: toQuery(next) }
    if (options.replace === false) {
      void router.push(location)
    } else {
      void router.replace(location)
    }
  }

  return { filters, setFilters }
}
