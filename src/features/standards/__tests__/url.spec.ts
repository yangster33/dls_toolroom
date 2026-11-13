import { describe, expect, it } from 'vitest'
import { createDefaultFilters } from '../constants'
import { parseFilters, serializeFilters } from '../data/url'

describe('standards URL filters', () => {
  it('默认值', () => {
    const filters = parseFilters({})
    expect(filters).toEqual(createDefaultFilters())
  })

  it('旧参数 status=current / spec / tag / sort', () => {
    const filters = parseFilters({
      status: 'current',
      spec: 'power',
      tag: '5g',
      sort: 'code',
      page_size: '100',
    })
    expect(filters.statuses).toEqual(['现行'])
    expect(filters.specs).toEqual(['power'])
    expect(filters.tags).toEqual(['tech:5g'])
    expect(filters.sort).toBe('code')
    expect(filters.dir).toBe('asc')
    expect(filters.size).toBe(100)
  })

  it('status=all 表示全部状态', () => {
    expect(parseFilters({ status: 'all' }).statuses).toEqual([])
  })

  it('多值、日期、复核、缺口', () => {
    const filters = parseFilters({
      status: 'current,abolished',
      level: 'national,industry',
      nature: 'recommended',
      domain: 'communication,none',
      tag: 'tech:5g,institution:huawei',
      issuedFrom: '2020-01-01',
      issuedTo: '2024-12-31',
      review: 'only',
      reason: 'no_tag,status_conflict',
      missing: 'scope,owner',
      kind: 'standard',
      page: '3',
      size: '20',
    })
    expect(filters.statuses).toEqual(['现行', '作废'])
    expect(filters.levels).toEqual(['国家标准', '行业标准'])
    expect(filters.natures).toEqual(['推荐性'])
    expect(filters.domains).toEqual(['通信', ''])
    expect(filters.tags).toEqual(['tech:5g', 'institution:huawei'])
    expect(filters.issuedFrom).toBe('2020-01-01')
    expect(filters.review).toBe('only')
    expect(filters.reasons).toEqual(['no_tag', 'status_conflict'])
    expect(filters.missing).toEqual(['scope', 'owner'])
    expect(filters.kinds).toEqual(['标准'])
    expect(filters.page).toBe(3)
    expect(filters.size).toBe(20)
  })

  it('非法日期/页码/排序回退默认值', () => {
    const filters = parseFilters({
      issuedFrom: '2020-13-40',
      page: '-2',
      size: '999',
      sort: 'nope',
      dir: 'sideways',
    })
    expect(filters.issuedFrom).toBe('')
    expect(filters.page).toBe(1)
    expect(filters.size).toBe(50)
    expect(filters.sort).toBe('effective')
    expect(filters.dir).toBe('desc')
  })

  it('序列化省略默认值', () => {
    expect(serializeFilters(createDefaultFilters())).toEqual({})
  })

  it('序列化 / 反序列化往返', () => {
    const filters = {
      ...createDefaultFilters(),
      q: '光缆',
      statuses: ['现行' as const],
      levels: ['国家标准' as const],
      domains: [''],
      tags: ['tech:5g'],
      effectiveFrom: '2020-01-01',
      includeUnknownDates: true,
      review: 'only' as const,
      reasons: ['no_tag'],
      missing: ['scope' as const],
      kinds: ['标准' as const],
      sort: 'code' as const,
      dir: 'desc' as const,
      page: 2,
      size: 20,
    }
    const query = serializeFilters(filters)
    const parsed = parseFilters(query)
    expect(parsed).toEqual(filters)
  })
})
