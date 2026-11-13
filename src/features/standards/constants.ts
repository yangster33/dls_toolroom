import type {
  MissingField,
  ReviewMode,
  SortDirection,
  SortKey,
  StandardFilters,
  StandardKind,
  StandardLevel,
  StandardNature,
  StandardStatus,
  TextTemplateId,
} from './types'

export interface SelectOption<T extends string> {
  value: T
  label: string
  description?: string
}

export interface StatusOption extends SelectOption<StandardStatus> {
  code: string
  badgeClass: string
}

export interface LevelOption extends SelectOption<StandardLevel> {
  code: string
}

export interface NatureOption extends SelectOption<StandardNature> {
  code: string
  badgeClass: string
}

export interface DomainOption extends SelectOption<string> {
  code: string
}

export interface KindOption extends SelectOption<StandardKind> {
  code: string
}

export const STATUS_OPTIONS: readonly StatusOption[] = [
  { code: 'current', value: '现行', label: '现行', badgeClass: 'std-status--current' },
  { code: 'abolished', value: '作废', label: '作废', badgeClass: 'std-status--abolished' },
  { code: 'superseded', value: '被代替', label: '被代替', badgeClass: 'std-status--superseded' },
  { code: 'pending', value: '未生效', label: '未生效', badgeClass: 'std-status--pending' },
  { code: 'repealed', value: '废止', label: '废止', badgeClass: 'std-status--repealed' },
  { code: 'unknown', value: '未知', label: '未知', badgeClass: 'std-status--unknown' },
]

export const LEVEL_OPTIONS: readonly LevelOption[] = [
  { code: 'national', value: '国家标准', label: '国家标准' },
  { code: 'industry', value: '行业标准', label: '行业标准' },
  { code: 'group', value: '团体标准', label: '团体标准' },
  { code: 'local', value: '地方标准', label: '地方标准' },
  { code: 'enterprise', value: '企业标准', label: '企业标准' },
  { code: 'international', value: '国际标准', label: '国际标准' },
  { code: 'other', value: '其他', label: '其他' },
]

export const NATURE_OPTIONS: readonly NatureOption[] = [
  { code: 'mandatory', value: '强制性', label: '强制性', badgeClass: 'badge-error' },
  { code: 'recommended', value: '推荐性', label: '推荐性', badgeClass: 'badge-outline' },
  { code: 'guidance', value: '指导性', label: '指导性', badgeClass: 'badge-info' },
  { code: 'unknown', value: '未知', label: '未知', badgeClass: 'badge-ghost' },
]

export const DOMAIN_OPTIONS: readonly DomainOption[] = [
  { code: 'communication', value: '通信', label: '通信' },
  { code: 'broadcast', value: '广播电视', label: '广播电视' },
  { code: 'engineering', value: '工程建设', label: '工程建设' },
  { code: 'none', value: '', label: '未标注' },
]

export const KIND_OPTIONS: readonly KindOption[] = [
  { code: 'standard', value: '标准', label: '标准' },
  { code: 'modification', value: '修改单', label: '修改单' },
]

export const REVIEW_MODE_OPTIONS: readonly SelectOption<ReviewMode>[] = [
  { value: 'all', label: '全部' },
  { value: 'only', label: '仅看需复核' },
  { value: 'exclude', label: '排除需复核' },
]

export const MISSING_OPTIONS: readonly SelectOption<MissingField>[] = [
  { value: 'scope', label: '缺适用范围' },
  { value: 'owner', label: '缺归口单位' },
  { value: 'issued', label: '缺发布日期' },
  { value: 'effective', label: '缺有效日期' },
  { value: 'tags', label: '无标签' },
]

export interface SortOption {
  value: SortKey
  label: string
  defaultDir: SortDirection
}

export const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'relevance', label: '相关度', defaultDir: 'desc' },
  { value: 'category', label: '标准类型', defaultDir: 'asc' },
  { value: 'effective', label: '有效日期', defaultDir: 'desc' },
  { value: 'issued', label: '发布日期', defaultDir: 'desc' },
  { value: 'code', label: '标准号', defaultDir: 'asc' },
  { value: 'year', label: '年份', defaultDir: 'desc' },
  { value: 'title', label: '标题', defaultDir: 'asc' },
  { value: 'level', label: '层级', defaultDir: 'asc' },
  { value: 'status', label: '状态', defaultDir: 'asc' },
]

export const PAGE_SIZE_OPTIONS = [20, 50, 100] as const
export const DEFAULT_PAGE_SIZE = 50
export const MAX_CART_ITEMS = 500
export const CART_STORAGE_KEY = 'dls-toolroom-standards-cart-v1'
export const DATA_BASE_PATH = 'data/standards/'

export interface TextTemplateOption {
  id: TextTemplateId
  label: string
  description: string
  example: string
}

export const TEXT_TEMPLATES: readonly TextTemplateOption[] = [
  {
    id: 'plain',
    label: '简洁清单',
    description: '标准号 + 标题，一行一条',
    example: 'GB/T 22239-2019 信息安全技术 网络安全等级保护基本要求',
  },
  {
    id: 'numbered',
    label: '编号清单',
    description: '[序号] 标准号 标题',
    example: '[1] GB/T 22239-2019 信息安全技术 网络安全等级保护基本要求',
  },
  {
    id: 'gbt',
    label: '简化 GB/T 7714',
    description: '[序号] 标准号 标题[S].（bundle 无出版项）',
    example: '[1] GB/T 22239-2019 信息安全技术 网络安全等级保护基本要求[S].',
  },
  {
    id: 'tsv',
    label: 'TSV 表格',
    description: '制表符分隔，可直接粘进 Excel',
    example: '序号\t标准号\t标题\t状态\t有效日期\t层级\t专业\t备注',
  },
  {
    id: 'markdown',
    label: 'Markdown 表格',
    description: '适合粘进 Markdown 文档',
    example: '| 序号 | 标准号 | 标题 | 状态 | 有效日期 | 专业 | 备注 |',
  },
  {
    id: 'custom',
    label: '自定义模板',
    description: '使用 {index} {code} {title} 等占位符',
    example: '{index}. {code} {title}（{status}）',
  },
]

export const CUSTOM_TEMPLATE_TOKENS =
  '{index} {code} {title} {status} {level} {nature} {effective} {issued} {year} {spec} {tags} {owner} {ccs} {url} {note}'

export const DEFAULT_CUSTOM_TEMPLATE = '{index}. {code} {title}（{status}）'

export const STATUS_CODE_TO_VALUE: Record<string, StandardStatus> = Object.fromEntries(
  STATUS_OPTIONS.map((option) => [option.code, option.value]),
)
export const STATUS_VALUE_TO_CODE: Record<string, string> = Object.fromEntries(
  STATUS_OPTIONS.map((option) => [option.value, option.code]),
)
export const STATUS_BADGE_CLASS: Record<string, string> = Object.fromEntries(
  STATUS_OPTIONS.map((option) => [option.value, option.badgeClass]),
)
export const LEVEL_CODE_TO_VALUE: Record<string, StandardLevel> = Object.fromEntries(
  LEVEL_OPTIONS.map((option) => [option.code, option.value]),
)
export const LEVEL_VALUE_TO_CODE: Record<string, string> = Object.fromEntries(
  LEVEL_OPTIONS.map((option) => [option.value, option.code]),
)
export const NATURE_CODE_TO_VALUE: Record<string, StandardNature> = Object.fromEntries(
  NATURE_OPTIONS.map((option) => [option.code, option.value]),
)
export const NATURE_VALUE_TO_CODE: Record<string, string> = Object.fromEntries(
  NATURE_OPTIONS.map((option) => [option.value, option.code]),
)
export const NATURE_BADGE_CLASS: Record<string, string> = Object.fromEntries(
  NATURE_OPTIONS.map((option) => [option.value, option.badgeClass]),
)
export const DOMAIN_CODE_TO_VALUE: Record<string, string> = Object.fromEntries(
  DOMAIN_OPTIONS.map((option) => [option.code, option.value]),
)
export const DOMAIN_VALUE_TO_CODE: Record<string, string> = {
  通信: 'communication',
  广播电视: 'broadcast',
  工程建设: 'engineering',
  '': 'none',
}
export const KIND_CODE_TO_VALUE: Record<string, StandardKind> = Object.fromEntries(
  KIND_OPTIONS.map((option) => [option.code, option.value]),
)
export const KIND_VALUE_TO_CODE: Record<string, string> = Object.fromEntries(
  KIND_OPTIONS.map((option) => [option.value, option.code]),
)

export const STATUS_ORDER: Record<string, number> = {
  现行: 0,
  未生效: 1,
  被代替: 2,
  作废: 3,
  废止: 4,
  未知: 5,
}

export const LEVEL_ORDER: Record<string, number> = {
  国家标准: 0,
  行业标准: 1,
  团体标准: 2,
  地方标准: 3,
  企业标准: 4,
  国际标准: 5,
  其他: 6,
}

export const REVIEW_REASON_LABELS: Record<string, string> = {
  specialty_generic: '专业仅落到「其他」',
  no_tag: '无任何非专业标签',
  status_conflict: '状态与日期矛盾',
  adoption_org_unknown: '采标组织未归类',
  status_missing: '状态为空',
  future_effective: '未来生效',
  date_inverted: '生效早于发布',
  dup_merged: '重复标准号已合并',
  rule_review: '规则要求人工复核',
  status_unknown: '状态未知',
  date_invalid: '日期非法',
  specialty_fallback: '专业使用兜底规则',
}

export const CLEANUP_FLAG_LABELS: Record<string, string> = {
  missing_owner: '缺归口单位',
  specialty_generic: '专业仅落到「其他」',
  specialty_fallback: '专业使用兜底规则',
  missing_scope: '缺适用范围',
  missing_ics: '缺 ICS',
  title_normalized: '标题已规范化',
  missing_issued_date: '缺发布日期',
  no_tag: '无标签',
  missing_effective_date: '缺有效日期',
  status_conflict: '状态与日期矛盾',
  adoption_org_unknown: '采标组织未归类',
  year_mismatch: '标准号年份与发布年不一致',
  missing_ccs: '缺 CCS',
  missing_detail: '详情未抓取',
  status_missing: '状态为空',
  future_effective: '未来生效',
  date_inverted: '生效早于发布',
  dup_merged: '重复标准号已合并',
  modified_unit: '修改单',
  status_effective_passed: '标未生效但实施日已过',
  rule_review: '规则要求人工复核',
  code_normalized: '标准号已规范化',
  empty_title: '标题为空',
}

export const TAG_AXIS_FALLBACK_LABELS: Record<string, string> = {
  tech: '技术',
  scene: '场景',
  deliverable: '交付物',
  adoption_org: '采标组织',
  adoption_degree: '采标程度',
  institution: '机构',
}

export function createDefaultFilters(): StandardFilters {
  return {
    q: '',
    statuses: [],
    levels: [],
    natures: [],
    domains: [],
    specs: [],
    tags: [],
    issuedFrom: '',
    issuedTo: '',
    effectiveFrom: '',
    effectiveTo: '',
    includeUnknownDates: false,
    review: 'all',
    reasons: [],
    missing: [],
    kinds: [],
    sort: 'effective',
    dir: 'desc',
    page: 1,
    size: DEFAULT_PAGE_SIZE,
  }
}

export function statusLabel(value: string): string {
  return STATUS_OPTIONS.find((option) => option.value === value)?.label ?? value
}

export function statusBadgeClass(value: string): string {
  return STATUS_BADGE_CLASS[value] ?? 'badge-ghost'
}

export function levelLabel(value: string): string {
  return LEVEL_OPTIONS.find((option) => option.value === value)?.label ?? value
}

export function natureLabel(value: string): string {
  return NATURE_OPTIONS.find((option) => option.value === value)?.label ?? value
}

export function natureBadgeClass(value: string): string {
  return NATURE_BADGE_CLASS[value] ?? 'badge-ghost'
}

export function reviewReasonLabel(code: string): string {
  return REVIEW_REASON_LABELS[code] ?? code
}

export function cleanupFlagLabel(code: string): string {
  return CLEANUP_FLAG_LABELS[code] ?? code
}

export function reviewReasonLabels(codes: readonly string[]): string[] {
  return codes.map(reviewReasonLabel)
}

export function formatDate(value: string | null): string {
  return value || '—'
}

export function formatDateTime(value: string | null): string {
  if (!value) return '—'
  return value.replace('T', ' ').slice(0, 16)
}

export function formatIsoDate(value: string | null): string {
  return value || '—'
}

export function displayCode(code: string): string {
  return code || '（无标准号）'
}

export function displayTitle(title: string): string {
  return title || '（无中文标题）'
}

export function sortDefaultDir(sort: SortKey): SortDirection {
  return SORT_OPTIONS.find((option) => option.value === sort)?.defaultDir ?? 'desc'
}

export function tagAxisLabel(axis: string, fallback?: string): string {
  return fallback || TAG_AXIS_FALLBACK_LABELS[axis] || axis
}
