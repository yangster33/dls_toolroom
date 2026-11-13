/**
 * 标准库静态数据包的前端类型。
 *
 * 数据由 scripts/build-standards-data.mjs 从 pipeline bundle 生成；
 * 字段命名与 public/data/standards/meta.json 一一对应。
 */

export type StandardStatus = '现行' | '作废' | '被代替' | '未生效' | '废止' | '未知'

export type StandardLevel =
  | '国家标准'
  | '行业标准'
  | '团体标准'
  | '地方标准'
  | '企业标准'
  | '国际标准'
  | '其他'

export type StandardNature = '强制性' | '推荐性' | '指导性' | '未知'

export type StandardKind = '标准' | '修改单'

export type StandardTypeKey =
  | 'national-mandatory'
  | 'national-recommended'
  | 'industry'
  | 'group'
  | 'local'
  | 'enterprise'
  | 'international'
  | 'other'

export type ReviewMode = 'all' | 'only' | 'exclude'

export type MissingField = 'scope' | 'owner' | 'issued' | 'effective' | 'tags'

export type SortKey =
  | 'relevance'
  | 'code'
  | 'issued'
  | 'effective'
  | 'year'
  | 'title'
  | 'level'
  | 'status'
  | 'category'

export type SortDirection = 'asc' | 'desc'

export interface StandardRow {
  id: string
  code: string
  codeNorm: string
  title: string
  titleEn: string
  status: StandardStatus
  level: StandardLevel
  nature: StandardNature
  domain: string
  typeCode: string
  typeName: string
  year: number | null
  issued: string | null
  effective: string | null
  abolished: string | null
  ccs: string
  ccsName: string
  ics: string
  icsName: string
  owner: string
  pages: number | null
  scope: string
  specs: string[]
  primarySpec: string | null
  tags: string[]
  review: string[]
  flags: string[]
  kind: StandardKind
  parentCode: string | null
  shard: string
  detailFetched: boolean
}

export interface StandardFormat {
  lang: string
  langId: string
  spec: string
  payload: string
}

export interface StandardRelations {
  replaces: string[]
  replacedBy: string[]
  references: string[]
}

export interface StandardDetail {
  id: string
  ccsList: string[]
  icsList: string[]
  ccsNames: string[]
  icsNames: string[]
  draftingUnits: string[]
  drafters: string[]
  relations: StandardRelations
  formats: StandardFormat[]
  adopted: string[]
  mergedFrom: string[]
  country: string
  detailState: string
  firstSeenAt: string | null
  lastSeenAt: string | null
  fetchedAt: string | null
}

export interface AxisNode {
  id: string
  name: string
  description: string
}

export interface SpecialtyNode {
  path: string
  slug: string
  name: string
  parent: string
  level: number
  sort: number
  description: string
}

export interface TagNode {
  axis: string
  slug: string
  name: string
  aliases: string[]
  description: string
}

export interface Taxonomy {
  schema: number
  ruleset?: string
  axes: AxisNode[]
  specialties: SpecialtyNode[]
  tags: TagNode[]
}

export interface MetaFile {
  name: string
  sha256: string
  bytes: number
  gzipBytes: number
}

export interface MetaDetailFile extends MetaFile {
  shard: string
  count: number
}

export interface StandardsMeta {
  schema: number
  bundleId: string
  contentHash: string
  ruleset: string
  generatedAt: string
  source: {
    file: string
    sha256: string
    records: number | null
    gapsTotal: number | null
  }
  records: number
  counts: {
    withTags: number
    review: number
    noTags: number
    statuses: Record<string, number>
    levels: Record<string, number>
    natures: Record<string, number>
    domains: Record<string, number>
  }
  files: {
    core: MetaFile
    taxonomy: MetaFile
    details: MetaDetailFile[]
  }
}

export interface StandardFilters {
  q: string
  statuses: StandardStatus[]
  levels: StandardLevel[]
  natures: StandardNature[]
  domains: string[]
  specs: string[]
  tags: string[]
  issuedFrom: string
  issuedTo: string
  effectiveFrom: string
  effectiveTo: string
  includeUnknownDates: boolean
  review: ReviewMode
  reasons: string[]
  missing: MissingField[]
  kinds: StandardKind[]
  sort: SortKey
  dir: SortDirection
  page: number
  size: number
}

export interface PreparedDataset {
  meta: StandardsMeta
  taxonomy: Taxonomy
  rows: StandardRow[]
  byId: Map<string, StandardRow>
  byCodeNorm: Map<string, StandardRow[]>
  searchIndex: Map<string, string>
  tagByKey: Map<string, TagNode>
  specialtyByPath: Map<string, SpecialtyNode>
  detailFileByShard: Map<string, MetaDetailFile>
}

export interface Facets {
  statuses: Record<string, number>
  levels: Record<string, number>
  natures: Record<string, number>
  domains: Record<string, number>
  specs: Record<string, number>
  tags: Record<string, number>
  reasons: Record<string, number>
  missing: Record<MissingField, number>
  kinds: Record<string, number>
  noTags: number
}

export interface CartItem {
  id: string
  note: string
  addedAt: number
}

export interface CartSnapshot {
  version: 1
  bundleId: string
  exportedAt: string
  items: CartItem[]
}

export type TextTemplateId = 'plain' | 'numbered' | 'gbt' | 'tsv' | 'markdown' | 'custom'

export interface TextExportOptions {
  templateId: TextTemplateId
  customTemplate: string
  includeNotes: boolean
  notes: Map<string, string>
  baseUrl: string
}

export interface DocxExportOptions {
  title: string
  includeNotes: boolean
  includeScope: boolean
  includeReview: boolean
  groupBySpecialty: boolean
  notes: Map<string, string>
  baseUrl: string
}

export interface XlsxExportOptions {
  includeNotes: boolean
  includeScope: boolean
  includeReview: boolean
  includeStats: boolean
  notes: Map<string, string>
  baseUrl: string
}
