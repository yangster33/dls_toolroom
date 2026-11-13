import { describe, expect, it } from 'vitest'
import { createDefaultFilters } from '../constants'
import { computeFacets } from '../data/facets'
import type { StandardFilters } from '../types'
import { buildSearchIndex, ROWS, TAXONOMY } from './fixtures'

const searchIndex = buildSearchIndex()

function facets(patch: Partial<StandardFilters> = {}) {
  return computeFacets(
    ROWS,
    { ...createDefaultFilters(), ...patch },
    searchIndex,
    TAXONOMY.axes,
  )
}

describe('computeFacets', () => {
  it('状态分面排除状态自身', () => {
    const result = facets({ statuses: ['现行'] })
    expect(result.statuses['现行']).toBe(2)
    expect(result.statuses['作废']).toBe(1)
    expect(result.levels['国家标准']).toBe(1)
    expect(result.levels['团体标准']).toBe(1)
    expect(result.levels['行业标准']).toBe(0)
  })

  it('标签按轴分别排除自身', () => {
    const result = facets({ tags: ['tech:5g'] })
    expect(result.tags['tech:5g']).toBe(2)
    expect(result.tags['institution:huawei']).toBe(1)
    expect(result.tags['deliverable:test-method']).toBe(1)
    expect(result.noTags).toBe(1)
  })

  it('专业计数包含子节点', () => {
    const result = facets()
    expect(result.specs['transmission']).toBe(1)
    expect(result.specs['transmission/optical-cable']).toBe(1)
    expect(result.specs['room']).toBe(1)
    expect(result.specs['room/hvac']).toBe(1)
  })

  it('缺口计数', () => {
    const result = facets()
    expect(result.missing.scope).toBe(1)
    expect(result.missing.owner).toBe(1)
    expect(result.missing.effective).toBe(1)
    expect(result.missing.tags).toBe(1)
  })

  it('复核原因计数', () => {
    const result = facets()
    expect(result.reasons['status_conflict']).toBe(1)
    expect(result.reasons['no_tag']).toBe(1)
  })
})
