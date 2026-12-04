/**
 * 校核配置：阈值 + 规则开关 + 条文出处。
 *
 * 三层分离（对标调研结论）：
 * - **条文层**：`clause` 记录该阈值的规范来源（标准号 / 条款 / 备注）。这里只放"参考出处"，
 *   不是条文原文，也不是符合性结论；
 * - **规则层**：本文件 `DEFAULT_CHECK_CONFIG.thresholds`，代码只做比较；
 * - **项目层**：用户在校核面板里改的值，存 localStorage，随项目走。
 *
 * 为什么单独成文件：`engine/checks.ts` 要保持纯函数可测，配置的读写与校验放在这里，
 * 页面与报告共用同一份口径。
 */
import type { ClauseRef, SceneIssue } from './types'

/** 参与可配置阈值的量（与 checks.ts 的比较一一对应）。 */
export const CHECK_THRESHOLD_KEYS = [
  'cabFront',
  'cabRear',
  'cabSideWall',
  'acService',
  'doorMinWidth',
  'twoExitArea',
  'clearHeightMin',
  'densityKW',
  'densityArea',
  'coolMinRatio',
  'rowLengthMax',
  'reservedMax',
] as const

export type CheckThresholdKey = (typeof CHECK_THRESHOLD_KEYS)[number]

/** 可开关的校核项（与 checks.ts 里 push 的 key 一致）。 */
export const CHECK_RULE_KEYS = [
  'room-area',
  'cabinet-count',
  'inside',
  'overlap',
  'row-overlap',
  'row-length',
  'support-count',
  'tray-main',
  'tray-outside',
  'area-utilization',
  'reserve',
  'aisle',
  'cab-front',
  'cab-rear',
  'cab-side-wall',
  'ac-front',
  'door-width',
  'exits',
  'clear-height',
  'cooling-ratio',
  'power-density',
] as const

export type CheckRuleKey = (typeof CHECK_RULE_KEYS)[number]

/** 规则中文名（面板开关列表用；与 checks.ts 里的 label 保持一致）。 */
export const CHECK_RULE_LABELS: Record<CheckRuleKey, string> = {
  'room-area': '房间面积',
  'cabinet-count': '机柜数量',
  inside: '设备越界',
  overlap: '设备重叠',
  'row-overlap': '行带重叠',
  'row-length': '行带长度',
  'support-count': '配套数量',
  'tray-main': '主干走线架',
  'tray-outside': '走线架越界',
  'area-utilization': '面积利用率',
  reserve: '预留扩容',
  aisle: '通道间距',
  'cab-front': '柜前净距',
  'cab-rear': '柜后净距',
  'cab-side-wall': '柜侧与墙',
  'ac-front': '空调检修面',
  'door-width': '疏散门',
  exits: '安全出口',
  'clear-height': '净高',
  'cooling-ratio': '冷量配比',
  'power-density': '功率密度',
}

export interface CheckThresholdMeta {
  key: CheckThresholdKey
  label: string
  unit: string
  step: number
  min: number
  max: number
}

export const CHECK_THRESHOLD_META: CheckThresholdMeta[] = [
  { key: 'cabFront', label: '柜前净距', unit: 'mm', step: 50, min: 300, max: 3000 },
  { key: 'cabRear', label: '柜后净距', unit: 'mm', step: 50, min: 200, max: 2000 },
  { key: 'cabSideWall', label: '柜侧与墙', unit: 'mm', step: 50, min: 0, max: 2000 },
  { key: 'acService', label: '空调检修面', unit: 'mm', step: 50, min: 300, max: 3000 },
  { key: 'doorMinWidth', label: '疏散门净宽', unit: 'mm', step: 50, min: 600, max: 2000 },
  { key: 'twoExitArea', label: '两出口面积', unit: 'm²', step: 10, min: 50, max: 1000 },
  { key: 'clearHeightMin', label: '最小净高', unit: 'mm', step: 100, min: 2000, max: 4000 },
  { key: 'densityKW', label: '单柜功率密度', unit: 'kW/柜', step: 0.5, min: 1, max: 40 },
  { key: 'densityArea', label: '面积功率密度', unit: 'kW/m²', step: 0.1, min: 0.2, max: 5 },
  { key: 'coolMinRatio', label: '冷量配比', unit: '', step: 0.05, min: 0.5, max: 3 },
  { key: 'rowLengthMax', label: '行带最大长度', unit: 'mm', step: 500, min: 2000, max: 20000 },
  { key: 'reservedMax', label: '预留上限', unit: '', step: 0.05, min: 0, max: 1 },
]

/**
 * 条文出处（参考）：只给标准号与主题，不写具体条号——条号需与规范库逐条对照后才有资格写。
 * 面板与报告统一显示为「GB xxx · 主题（经验参考值）」。
 */
export const CHECK_CLAUSES: Record<CheckThresholdKey, ClauseRef> = {
  cabFront: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '设备布置与维护通道' },
  cabRear: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '设备布置与维护通道' },
  cabSideWall: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '设备与墙净距' },
  acService: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '空调设备检修空间' },
  doorMinWidth: { code: 'GB 50016-2014', title: '建筑设计防火规范', note: '疏散门净宽' },
  twoExitArea: { code: 'GB 50016-2014', title: '建筑设计防火规范', note: '安全出口数量' },
  clearHeightMin: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '机房净高' },
  densityKW: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '机柜功率密度分级参考' },
  densityArea: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '单位面积功率参考' },
  coolMinRatio: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '制冷量与设备散热量' },
  rowLengthMax: { code: '经验值', title: '', note: '机柜排列长度与疏散/巡检便利' },
  reservedMax: { code: '经验值', title: '', note: '预留扩容比例' },
}

export interface CheckConfig {
  thresholds: Record<CheckThresholdKey, number>
  /** 关闭的校核项 key */
  disabled: CheckRuleKey[]
}

export const DEFAULT_CHECK_CONFIG: CheckConfig = {
  thresholds: {
    cabFront: 900,
    cabRear: 600,
    cabSideWall: 600,
    acService: 900,
    doorMinWidth: 900,
    twoExitArea: 100,
    clearHeightMin: 2400,
    densityKW: 10,
    densityArea: 1.2,
    coolMinRatio: 1,
    rowLengthMax: 6000,
    reservedMax: 0.3,
  },
  disabled: [],
}

export const CHECK_CONFIG_STORAGE_KEY = 'dls.room_layout.checkcfg.v1'

function clampNumber(value: unknown, meta: CheckThresholdMeta): number | null {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return null
  return Math.min(meta.max, Math.max(meta.min, numeric))
}

/** 合并外部配置：未知键忽略、数值夹到合法区间、非法规则 key 丢弃。 */
export function mergeCheckConfig(raw: unknown): CheckConfig {
  const next: CheckConfig = {
    thresholds: { ...DEFAULT_CHECK_CONFIG.thresholds },
    disabled: [...DEFAULT_CHECK_CONFIG.disabled],
  }
  if (!raw || typeof raw !== 'object') return next
  const input = raw as Partial<CheckConfig> & { thresholds?: Record<string, unknown> }
  if (input.thresholds && typeof input.thresholds === 'object') {
    for (const meta of CHECK_THRESHOLD_META) {
      const value = clampNumber(input.thresholds[meta.key], meta)
      if (value !== null) next.thresholds[meta.key] = value
    }
  }
  if (Array.isArray(input.disabled)) {
    const known = new Set<string>(CHECK_RULE_KEYS)
    next.disabled = [
      ...new Set(input.disabled.filter((key): key is CheckRuleKey => known.has(String(key)))),
    ]
  }
  return next
}

export function loadCheckConfig(): CheckConfig {
  try {
    if (typeof localStorage === 'undefined') return mergeCheckConfig(null)
    const raw = localStorage.getItem(CHECK_CONFIG_STORAGE_KEY)
    if (!raw) return mergeCheckConfig(null)
    return mergeCheckConfig(JSON.parse(raw))
  } catch {
    return mergeCheckConfig(null)
  }
}

export function saveCheckConfig(config: CheckConfig): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(CHECK_CONFIG_STORAGE_KEY, JSON.stringify(config))
  } catch {
    // 存储不可用时静默降级为仅内存
  }
}

/** 条文出处的一行文案：用于面板与报告。 */
export function clauseLabel(clause?: ClauseRef): string {
  if (!clause) return ''
  const head = clause.code || ''
  const title = clause.title ? `《${clause.title}》` : ''
  const note = clause.note ? ` · ${clause.note}` : ''
  return `${head}${title}${note}`
}

/** 给一条 issue 补上条文出处：规则 → 阈值键的映射由各规则显式给出。 */
export function withClause(issue: SceneIssue, clause?: ClauseRef): SceneIssue {
  return clause ? { ...issue, clause } : issue
}
