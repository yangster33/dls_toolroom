/**
 * 标准类型排序。
 *
 * 用户要求把“国家标准 / 国家推荐标准 / 行业 / 团体 / 地方 / 企业 / 国际 / 其他”
 * 作为可自定义的类型顺序。类型由 level + nature 推导：
 * - 国家标准 + 强制性 => 国家标准（强制）
 * - 国家标准 + 其他 => 国家推荐标准
 * - 其余按 level。
 */

import type { StandardRow, StandardTypeKey } from '../types'

export interface StandardTypeOption {
  key: StandardTypeKey
  label: string
  description: string
}

export const STANDARD_TYPE_OPTIONS: readonly StandardTypeOption[] = [
  {
    key: 'national-mandatory',
    label: '国家标准',
    description: '强制性国家标准（GB / GBJ）',
  },
  {
    key: 'national-recommended',
    label: '国家推荐标准',
    description: '推荐性国家标准（GB/T）',
  },
  { key: 'industry', label: '行业标准', description: '行业标准（YD/T 等）' },
  { key: 'group', label: '团体标准', description: '团体标准（T/ 等）' },
  { key: 'local', label: '地方标准', description: '地方标准（DB 等）' },
  { key: 'enterprise', label: '企业标准', description: '企业标准（Q/ 等）' },
  { key: 'international', label: '国际标准', description: '国际标准（ISO/IEC/ITU 等）' },
  { key: 'other', label: '其他', description: '未归入以上类型的标准' },
]

export const DEFAULT_STANDARD_TYPE_ORDER: readonly StandardTypeKey[] = STANDARD_TYPE_OPTIONS.map(
  (option) => option.key,
)

const TYPE_KEYS = new Set<StandardTypeKey>(DEFAULT_STANDARD_TYPE_ORDER)

export function standardTypeKey(row: StandardRow): StandardTypeKey {
  if (row.level === '国家标准') {
    return row.nature === '强制性' ? 'national-mandatory' : 'national-recommended'
  }
  switch (row.level) {
    case '行业标准':
      return 'industry'
    case '团体标准':
      return 'group'
    case '地方标准':
      return 'local'
    case '企业标准':
      return 'enterprise'
    case '国际标准':
      return 'international'
    default:
      return 'other'
  }
}

export function standardTypeLabel(key: StandardTypeKey): string {
  return STANDARD_TYPE_OPTIONS.find((option) => option.key === key)?.label ?? key
}

/** 校验并补全持久化顺序；缺项按默认顺序追加，未知项丢弃。 */
export function normalizeTypeOrder(value: unknown): StandardTypeKey[] {
  const source = Array.isArray(value) ? value : []
  const result: StandardTypeKey[] = []
  for (const item of source) {
    if (typeof item !== 'string') continue
    const key = item as StandardTypeKey
    if (!TYPE_KEYS.has(key) || result.includes(key)) continue
    result.push(key)
  }
  for (const key of DEFAULT_STANDARD_TYPE_ORDER) {
    if (!result.includes(key)) result.push(key)
  }
  return result
}
