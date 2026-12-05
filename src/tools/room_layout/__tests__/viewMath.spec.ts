import { describe, expect, it } from 'vitest'
import { contentBoxOf, contentOverflows, withAspect } from '../canvas/viewMath'
import type { BBox } from '../model/types'

const box = (minX: number, minY: number, maxX: number, maxY: number): BBox => ({
  minX,
  minY,
  maxX,
  maxY,
  width: maxX - minX,
  height: maxY - minY,
})

describe('视图基准（contentBoxOf）', () => {
  it('按内容外扩边距，中心与内容中心一致', () => {
    const content = contentBoxOf(box(0, 0, 12000, 8000))
    expect(content.w).toBeGreaterThan(12000)
    expect(content.h).toBeGreaterThan(8000)
    expect(content.x + content.w / 2).toBeCloseTo(6000)
    expect(content.y + content.h / 2).toBeCloseTo(4000)
  })

  it('内容小于下限时按最小尺寸兜底，不会把空房间缩成一点', () => {
    const content = contentBoxOf(box(0, 0, 100, 100))
    expect(content.w).toBeGreaterThanOrEqual(2000)
    expect(content.h).toBeGreaterThanOrEqual(2000)
  })

  it('同一份内容重复计算结果稳定（冻结基准可复现）', () => {
    const a = contentBoxOf(box(0, 0, 12000, 8000))
    const b = contentBoxOf(box(0, 0, 12000, 8000))
    expect(a).toEqual(b)
  })
})

describe('宽高比校正（withAspect）', () => {
  it('容器更宽时只扩宽，中心不动', () => {
    const content = { x: 0, y: 0, w: 1000, h: 1000 }
    const next = withAspect(content, 2)
    expect(next.w).toBeCloseTo(2000)
    expect(next.h).toBeCloseTo(1000)
    expect(next.x + next.w / 2).toBeCloseTo(500)
    expect(next.y + next.h / 2).toBeCloseTo(500)
  })

  it('容器更高时只扩高，中心不动', () => {
    const content = { x: 100, y: 100, w: 1000, h: 500 }
    const next = withAspect(content, 0.5)
    expect(next.h).toBeCloseTo(2000)
    expect(next.w).toBeCloseTo(1000)
    expect(next.x + next.w / 2).toBeCloseTo(600)
    expect(next.y + next.h / 2).toBeCloseTo(350)
  })

  it('只扩不缩：已经比容器更宽时不裁内容', () => {
    const content = { x: 0, y: 0, w: 4000, h: 1000 }
    const next = withAspect(content, 1)
    expect(next.w).toBeCloseTo(4000)
    expect(next.h).toBeCloseTo(4000)
  })

  it('aspect 无效时原样返回', () => {
    const content = { x: 3, y: 4, w: 5, h: 6 }
    expect(withAspect(content, null)).toEqual(content)
    expect(withAspect(content, 0)).toEqual(content)
    expect(withAspect(content, Number.NaN)).toEqual(content)
  })
})

describe('越界提示（contentOverflows）', () => {
  const view = { x: 0, y: 0, w: 1000, h: 1000 }

  it('内容在视图内不提示', () => {
    expect(contentOverflows(box(100, 100, 900, 900), view)).toBe(false)
  })

  it('内容越出任意一边都提示', () => {
    expect(contentOverflows(box(-50, 100, 900, 900), view)).toBe(true)
    expect(contentOverflows(box(100, 100, 1200, 900), view)).toBe(true)
  })

  it('空内容（NaN 包围盒）不误报', () => {
    expect(
      contentOverflows({ minX: NaN, minY: NaN, maxX: NaN, maxY: NaN, width: 0, height: 0 }, view),
    ).toBe(false)
  })
})
