import { describe, expect, it } from 'vitest'
import { sortRows } from '../data/sort'
import { ROWS } from './fixtures'

function ids(sort: Parameters<typeof sortRows>[1], dir: Parameters<typeof sortRows>[2], q = '') {
  return sortRows(ROWS, sort, dir, q).map((row) => row.id)
}

describe('sortRows', () => {
  it('有效日期倒序，空值最后', () => {
    expect(ids('effective', 'desc')).toEqual(['a1', 'b2', 'c3'])
  })

  it('有效日期升序，空值仍最后', () => {
    expect(ids('effective', 'asc')).toEqual(['b2', 'a1', 'c3'])
  })

  it('标准号自然序', () => {
    expect(ids('code', 'asc')).toEqual(['c3', 'a1', 'b2'])
  })

  it('层级固定顺序', () => {
    expect(ids('level', 'asc')).toEqual(['a1', 'b2', 'c3'])
  })

  it('年份倒序', () => {
    expect(ids('year', 'desc')).toEqual(['c3', 'a1', 'b2'])
  })

  it('相关度：标准号命中优先', () => {
    expect(ids('relevance', 'desc', 'YD/T 2000')).toEqual(['b2', 'a1', 'c3'])
  })

  it('相关度无关键词时退化为有效日期倒序', () => {
    expect(ids('relevance', 'desc', '')).toEqual(['a1', 'b2', 'c3'])
  })

  it('标准类型按默认顺序分组', () => {
    expect(ids('category', 'asc')).toEqual(['a1', 'b2', 'c3'])
  })

  it('标准类型支持自定义顺序', () => {
    const order = ['group', 'industry', 'national-recommended'] as const
    expect(
      sortRows(ROWS, 'category', 'asc', '', [...order]).map((row) => row.id),
    ).toEqual(['c3', 'b2', 'a1'])
  })

  it('同值按标准号稳定排序', () => {
    const sameYear = ROWS.map((row) => ({ ...row, year: 2020 }))
    expect(sortRows(sameYear, 'year', 'desc', '').map((row) => row.id)).toEqual([
      'c3',
      'a1',
      'b2',
    ])
  })
})
