import { describe, expect, it } from 'vitest'
import { createDefaultFilters } from '../constants'
import {
  compileFilters,
  countActiveFilters,
  filterRows,
  isMissingField,
  toggleArrayValue,
} from '../data/query'
import type { StandardFilters } from '../types'
import { buildSearchIndex, ROWS } from './fixtures'

const searchIndex = buildSearchIndex()

function filters(patch: Partial<StandardFilters> = {}): StandardFilters {
  return { ...createDefaultFilters(), ...patch }
}

function ids(patch: Partial<StandardFilters> = {}): string[] {
  return filterRows(ROWS, filters(patch), searchIndex).map((row) => row.id)
}

describe('filterRows', () => {
  it('默认返回全部记录', () => {
    expect(ids()).toEqual(['a1', 'b2', 'c3'])
  })

  it('按状态筛选', () => {
    expect(ids({ statuses: ['现行'] })).toEqual(['a1', 'c3'])
    expect(ids({ statuses: ['作废'] })).toEqual(['b2'])
  })

  it('搜索标准号时忽略空格和标点', () => {
    expect(ids({ q: 'gb/t 1000' })).toEqual(['a1'])
    expect(ids({ q: 'ydt2000' })).toEqual(['b2'])
  })

  it('搜索标题与范围', () => {
    expect(ids({ q: '机房空调' })).toEqual(['c3'])
    expect(ids({ q: '光缆线路' })).toEqual(['a1'])
    expect(ids({ q: '不存在的词' })).toEqual([])
  })

  it('同轴标签 OR、跨轴标签 AND', () => {
    expect(ids({ tags: ['tech:5g'] })).toEqual(['a1', 'b2'])
    expect(ids({ tags: ['tech:5g', 'institution:huawei'] })).toEqual(['b2'])
    expect(ids({ tags: ['tech:5g', 'tech:cable'] })).toEqual(['a1', 'b2'])
  })

  it('无标签筛选', () => {
    expect(ids({ tags: ['none'] })).toEqual(['c3'])
  })

  it('专业选父节点包含子节点', () => {
    expect(ids({ specs: ['transmission'] })).toEqual(['a1'])
    expect(ids({ specs: ['wireless'] })).toEqual(['b2'])
    expect(ids({ specs: ['room/hvac'] })).toEqual(['c3'])
  })

  it('日期区间过滤，未知日期默认排除', () => {
    expect(ids({ effectiveFrom: '2020-01-01' })).toEqual(['a1'])
    expect(ids({ effectiveFrom: '2020-01-01', includeUnknownDates: true })).toEqual([
      'a1',
      'c3',
    ])
    expect(ids({ effectiveTo: '2019-12-31' })).toEqual(['b2'])
  })

  it('复核模式', () => {
    expect(ids({ review: 'only' })).toEqual(['b2', 'c3'])
    expect(ids({ review: 'exclude' })).toEqual(['a1'])
    expect(ids({ reasons: ['no_tag'] })).toEqual(['c3'])
  })

  it('数据缺口筛选按 AND 组合', () => {
    expect(ids({ missing: ['scope'] })).toEqual(['b2'])
    expect(ids({ missing: ['scope', 'owner'] })).toEqual(['b2'])
    expect(ids({ missing: ['tags'] })).toEqual(['c3'])
  })

  it('层级、性质、领域组合', () => {
    expect(ids({ levels: ['国家标准'], natures: ['推荐性'], domains: ['通信'] })).toEqual([
      'a1',
    ])
    expect(ids({ domains: ['工程建设'] })).toEqual(['c3'])
  })

  it('修改单类型（fixture 无修改单）', () => {
    expect(ids({ kinds: ['修改单'] })).toEqual([])
  })
})

describe('compileFilters / helpers', () => {
  it('标签按轴分组', () => {
    const compiled = compileFilters(filters({ tags: ['tech:5g', 'institution:huawei'] }))
    expect([...compiled.tagsByAxis.keys()]).toEqual(['tech', 'institution'])
  })

  it('toggleArrayValue 不修改原数组', () => {
    const original = ['a', 'b']
    expect(toggleArrayValue(original, 'a')).toEqual(['b'])
    expect(original).toEqual(['a', 'b'])
    expect(toggleArrayValue(original, 'c')).toEqual(['a', 'b', 'c'])
  })

  it('统计激活的筛选组数量', () => {
    expect(countActiveFilters(filters())).toBe(0)
    expect(
      countActiveFilters(
        filters({
          q: '5G',
          statuses: ['现行'],
          levels: ['国家标准'],
          specs: ['wireless'],
          review: 'only',
          missing: ['scope'],
        }),
      ),
    ).toBe(6)
  })

  it('isMissingField 按字段判断', () => {
    expect(isMissingField(ROWS[1]!, 'scope')).toBe(true)
    expect(isMissingField(ROWS[0]!, 'scope')).toBe(false)
    expect(isMissingField(ROWS[2]!, 'effective')).toBe(true)
    expect(isMissingField(ROWS[2]!, 'tags')).toBe(true)
  })
})
