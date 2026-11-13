import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STANDARD_TYPE_ORDER,
  normalizeTypeOrder,
  standardTypeKey,
} from '../data/typeOrder'
import { ROWS } from './fixtures'

describe('standard type order', () => {
  it('按层级/性质推导类型', () => {
    expect(standardTypeKey(ROWS[0]!)).toBe('national-recommended')
    expect(standardTypeKey(ROWS[1]!)).toBe('industry')
    expect(standardTypeKey(ROWS[2]!)).toBe('group')
    expect(
      standardTypeKey({ ...ROWS[0]!, nature: '强制性' }),
    ).toBe('national-mandatory')
  })

  it('默认顺序包含全部类型', () => {
    expect(DEFAULT_STANDARD_TYPE_ORDER).toHaveLength(8)
    expect(DEFAULT_STANDARD_TYPE_ORDER[0]).toBe('national-mandatory')
    expect(DEFAULT_STANDARD_TYPE_ORDER[1]).toBe('national-recommended')
  })

  it('持久化顺序会补全缺失项、丢弃未知项和重复项', () => {
    const normalized = normalizeTypeOrder(['group', 'group', 'nope', 'industry'])
    expect(normalized.slice(0, 2)).toEqual(['group', 'industry'])
    expect(normalized).toHaveLength(8)
    expect(new Set(normalized).size).toBe(8)
    expect(normalized).toContain('national-mandatory')
  })
})
