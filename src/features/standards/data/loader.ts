/**
 * 标准库数据加载器。
 *
 * 数据包由 scripts/build-standards-data.mjs 生成，放在 public/data/standards/：
 * - meta.json：小文件，记录 bundle 来源、core/taxonomy/详情分片文件名与 hash
 * - core.<hash>.json：列表、筛选、搜索、引用所需字段
 * - taxonomy.<hash>.json：轴/标签/专业树
 * - details/<hash>/<shard>.json：详情分片，按需加载
 *
 * 设计要点：
 * - 模块级 Promise 缓存：路由来回不重复下载；
 * - 详情分片按 shard 缓存，导出时只加载涉及的 shard；
 * - 所有错误归类为 not-built / network / invalid / not-found，页面好给提示。
 */

import { DATA_BASE_PATH } from '../constants'
import type {
  PreparedDataset,
  StandardDetail,
  StandardsMeta,
  StandardRow,
  TagNode,
  Taxonomy,
} from '../types'

export type StandardsDataErrorKind = 'not-built' | 'network' | 'invalid' | 'not-found'

export class StandardsDataError extends Error {
  readonly kind: StandardsDataErrorKind

  constructor(kind: StandardsDataErrorKind, message: string) {
    super(message)
    this.name = 'StandardsDataError'
    this.kind = kind
  }
}

let datasetPromise: Promise<PreparedDataset> | null = null
const detailShardCache = new Map<string, Promise<StandardDetail[]>>()

function dataUrl(name: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '')
  const cleanName = name.replace(/^\/+/, '')
  return `${base}/${DATA_BASE_PATH}${cleanName}`
}

async function fetchJson<T>(name: string, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(dataUrl(name), {
      signal,
      headers: { Accept: 'application/json' },
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new StandardsDataError(
      'network',
      `无法加载标准库数据（${name}），请检查网络后重试。`,
    )
  }

  if (response.status === 404) {
    throw new StandardsDataError(
      'not-built',
      '标准库数据尚未构建：请运行 npm run standards:build 生成 public/data/standards。',
    )
  }
  if (!response.ok) {
    throw new StandardsDataError(
      'network',
      `加载标准库数据失败（${name}，HTTP ${response.status}）。`,
    )
  }

  try {
    return (await response.json()) as T
  } catch {
    throw new StandardsDataError('invalid', `标准库数据格式损坏（${name}）。`)
  }
}

function assertMeta(meta: StandardsMeta): void {
  if (!meta || meta.schema !== 1 || !meta.files?.core || !meta.files?.taxonomy) {
    throw new StandardsDataError('invalid', '标准库 meta.json 结构不完整。')
  }
  if (!Array.isArray(meta.files.details)) {
    throw new StandardsDataError('invalid', '标准库 meta.json 缺少详情分片清单。')
  }
  if (typeof meta.records !== 'number' || meta.records <= 0) {
    throw new StandardsDataError('invalid', '标准库 meta.json 缺少记录数。')
  }
}

function assertRows(rows: StandardRow[], meta: StandardsMeta): void {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new StandardsDataError('invalid', '标准库核心数据为空。')
  }
  if (rows.length !== meta.records) {
    throw new StandardsDataError(
      'invalid',
      `标准库记录数不一致（meta ${meta.records}，实际 ${rows.length}）。`,
    )
  }
  for (const row of rows) {
    if (!row.id || !row.codeNorm || !row.status) {
      throw new StandardsDataError('invalid', '标准库核心数据存在缺字段记录。')
    }
  }
}

function assertTaxonomy(taxonomy: Taxonomy): void {
  if (
    !taxonomy ||
    !Array.isArray(taxonomy.axes) ||
    !Array.isArray(taxonomy.specialties) ||
    !Array.isArray(taxonomy.tags)
  ) {
    throw new StandardsDataError('invalid', '标准库 taxonomy.json 结构不完整。')
  }
}

function buildSearchText(
  row: StandardRow,
  tagByKey: Map<string, TagNode>,
  specialtyByPath: Map<string, { name: string }>,
): string {
  const parts: string[] = [
    row.code,
    row.codeNorm,
    row.code.replace(/[\s\-/.]/g, ''),
    row.title,
    row.titleEn,
    row.scope,
    row.owner,
    row.ccs,
    row.ccsName,
    row.ics,
    row.icsName,
    row.typeName,
    row.level,
    row.nature,
    row.domain,
    row.parentCode ?? '',
  ]
  for (const key of row.tags) {
    const tag = tagByKey.get(key)
    if (tag) parts.push(tag.name, ...tag.aliases)
  }
  for (const path of row.specs) {
    const specialty = specialtyByPath.get(path)
    if (specialty) parts.push(specialty.name)
  }
  return parts.filter(Boolean).join('\n').toLowerCase()
}

function createDataset(
  meta: StandardsMeta,
  taxonomy: Taxonomy,
  rows: StandardRow[],
): PreparedDataset {
  const tagByKey = new Map<string, TagNode>()
  for (const tag of taxonomy.tags) {
    tagByKey.set(`${tag.axis}:${tag.slug}`, tag)
  }
  const specialtyByPath = new Map(taxonomy.specialties.map((item) => [item.path, item]))
  const byId = new Map<string, StandardRow>()
  const byCodeNorm = new Map<string, StandardRow[]>()
  const searchIndex = new Map<string, string>()

  for (const row of rows) {
    byId.set(row.id, row)
    const group = byCodeNorm.get(row.codeNorm) ?? []
    group.push(row)
    byCodeNorm.set(row.codeNorm, group)
    searchIndex.set(row.id, buildSearchText(row, tagByKey, specialtyByPath))
  }

  const detailFileByShard = new Map(
    meta.files.details.map((file) => [file.shard, file] as const),
  )

  return {
    meta,
    taxonomy,
    rows,
    byId,
    byCodeNorm,
    searchIndex,
    tagByKey,
    specialtyByPath,
    detailFileByShard,
  }
}

/**
 * 加载标准库核心数据。调用方传入 AbortSignal 时，abort 会取消首次加载；
 * 已完成的缓存不受影响。
 */
export function loadStandardsDataset(signal?: AbortSignal): Promise<PreparedDataset> {
  if (datasetPromise) return datasetPromise

  const promise = (async () => {
    const meta = await fetchJson<StandardsMeta>('meta.json', signal)
    assertMeta(meta)

    const [rows, taxonomy] = await Promise.all([
      fetchJson<StandardRow[]>(meta.files.core.name, signal),
      fetchJson<Taxonomy>(meta.files.taxonomy.name, signal),
    ])
    assertRows(rows, meta)
    assertTaxonomy(taxonomy)
    return createDataset(meta, taxonomy, rows)
  })()

  datasetPromise = promise
  promise.catch(() => {
    if (datasetPromise === promise) datasetPromise = null
  })
  return promise
}

function detailUrl(dataset: PreparedDataset, shard: string): string {
  const file = dataset.detailFileByShard.get(shard)
  if (file) return file.name
  return `details/${dataset.meta.contentHash.slice(0, 8)}/${shard}.json`
}

async function loadDetailShard(
  dataset: PreparedDataset,
  shard: string,
  signal?: AbortSignal,
): Promise<StandardDetail[]> {
  const cached = detailShardCache.get(shard)
  if (cached) return cached

  const promise = fetchJson<StandardDetail[]>(detailUrl(dataset, shard), signal)
  detailShardCache.set(shard, promise)
  promise.catch(() => {
    if (detailShardCache.get(shard) === promise) detailShardCache.delete(shard)
  })
  return promise
}

export async function loadStandardDetail(
  id: string,
  dataset: PreparedDataset,
  signal?: AbortSignal,
): Promise<StandardDetail> {
  const row = dataset.byId.get(id)
  if (!row) throw new StandardsDataError('not-found', '未找到该标准。')
  const details = await loadDetailShard(dataset, row.shard, signal)
  const detail = details.find((item) => item.id === id)
  if (!detail) throw new StandardsDataError('not-found', '未找到该标准详情。')
  return detail
}

/** 批量加载详情（导出用）：只拉取 ids 涉及的分片。 */
export async function loadStandardDetails(
  ids: readonly string[],
  dataset: PreparedDataset,
  signal?: AbortSignal,
): Promise<Map<string, StandardDetail>> {
  const shards = new Set<string>()
  for (const id of ids) {
    const row = dataset.byId.get(id)
    if (row) shards.add(row.shard)
  }

  const lists = await Promise.all(
    [...shards].map((shard) => loadDetailShard(dataset, shard, signal)),
  )
  const result = new Map<string, StandardDetail>()
  for (const list of lists) {
    for (const detail of list) result.set(detail.id, detail)
  }
  return result
}

/** 测试与数据热更新用；生产页面不需要调用。 */
export function resetStandardsDataCache(): void {
  datasetPromise = null
  detailShardCache.clear()
}
