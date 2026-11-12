/**
 * 标准库 API 客户端。
 *
 * 契约见 backend/standards/views.py；统一封装 { code, data, msg }。
 * 复用 fetchWithTimeout：自带超时与取消，避免离开页面后继续改状态。
 */

import { fetchWithTimeout } from '@/utils/fetchWithTimeout'

export interface SpecialtyBrief {
  slug: string
  path: string
  name: string
  is_primary: boolean
  source: string
  breadcrumb?: Array<{ path: string; name: string }>
}

export interface TagBrief {
  slug: string
  name: string
  kind: string
}

export interface StandardListItem {
  source_id: string
  code: string
  title_cn: string
  title_en: string
  status: string
  status_raw: string
  type_code: string
  type_name: string
  ccs_code: string
  ccs_name: string
  ics_code: string
  ics_name: string
  issued_date: string | null
  effective_date: string | null
  year: number | null
  country: string
  detail_fetched: boolean
  specialties: string[]
}

export interface StandardFormat {
  lang: string
  lang_id: string
  spec: string
  payload: string
}

export interface StandardDetail extends Omit<StandardListItem, 'specialties'> {
  scope: string
  owner: string
  pages: number | null
  ccs_list: string[]
  ics_list: string[]
  drafting_units: string[]
  drafters: string[]
  replaces: string[]
  replaced_by: string[]
  references: string[]
  adopted: string[]
  abolished_date: string | null
  formats: StandardFormat[]
  specialties: SpecialtyBrief[]
  tags: TagBrief[]
  first_seen_at: string | null
  last_seen_at: string | null
  fetched_at: string | null
}

export interface FacetBucket {
  slug: string
  name: string
  count: number
}

export interface Facets {
  status: Record<string, number>
  type: Record<string, number>
  year: Record<string, number>
  specialties: FacetBucket[]
  tags: FacetBucket[]
}

export interface StandardsPage {
  list: StandardListItem[]
  total: number
  page: number
  page_size: number
  facets: Facets
}

export interface SpecialtyNode {
  id: number
  parent_id: number | null
  name: string
  slug: string
  path: string
  level: number
  count: number
}

export interface TagItem {
  id: number
  name: string
  slug: string
  kind: string
  aliases: string[]
}

export interface StandardQuery {
  q?: string
  spec?: string
  tag?: string
  status?: string
  type?: string
  year?: string
  page?: number
  page_size?: number
  sort?: string
}

interface Envelope<T> {
  code: number
  data: T
  msg: string
}

const TIMEOUT_MS = 20_000

async function request<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetchWithTimeout(url, { signal, timeoutMs: TIMEOUT_MS })
  let body: Envelope<T> | null = null
  try {
    body = (await res.json()) as Envelope<T>
  } catch {
    body = null
  }
  if (!res.ok || body === null || body.code !== 0) {
    const message = body?.msg || `请求失败（HTTP ${res.status}）`
    throw new Error(message)
  }
  return body.data
}

function toQueryString(params: StandardQuery): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export function fetchStandards(
  params: StandardQuery,
  signal?: AbortSignal,
): Promise<StandardsPage> {
  return request<StandardsPage>(`/api/standards${toQueryString(params)}`, signal)
}

export function fetchStandard(sourceId: string, signal?: AbortSignal): Promise<StandardDetail> {
  return request<StandardDetail>(
    `/api/standards/${encodeURIComponent(sourceId)}`,
    signal,
  )
}

export function fetchSpecialties(signal?: AbortSignal): Promise<SpecialtyNode[]> {
  return request<SpecialtyNode[]>('/api/specialties', signal)
}

export function fetchTags(q = '', signal?: AbortSignal): Promise<TagItem[]> {
  const suffix = q ? `?q=${encodeURIComponent(q)}` : ''
  return request<TagItem[]>(`/api/tags${suffix}`, signal)
}

/** 把扁平专业列表整理成带缩进层级的选项，供下拉框使用。 */
export function toSpecialtyOptions(nodes: SpecialtyNode[]): Array<{
  value: string
  label: string
}> {
  const byParent = new Map<number | null, SpecialtyNode[]>()
  for (const node of nodes) {
    const key = node.parent_id ?? null
    const list = byParent.get(key) ?? []
    list.push(node)
    byParent.set(key, list)
  }
  const options: Array<{ value: string; label: string }> = []
  const walk = (parentId: number | null) => {
    for (const node of byParent.get(parentId) ?? []) {
      const indent = '　'.repeat(Math.max(0, node.level - 1))
      const count = node.count ? `（${node.count}）` : ''
      options.push({ value: node.path, label: `${indent}${node.name}${count}` })
      walk(node.id)
    }
  }
  walk(null)
  return options
}
