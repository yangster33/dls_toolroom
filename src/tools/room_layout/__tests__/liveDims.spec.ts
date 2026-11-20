import { describe, expect, it } from 'vitest'
import { nearestObjectDims, pairDims, wallDims, type LiveDim } from '../model/liveDims'
import type { BBox } from '../model/types'

function box(minX: number, minY: number, maxX: number, maxY: number): BBox {
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

function summary(dim: LiveDim) {
  return { gap: dim.gap, horiz: dim.horiz, ext: dim.ext, tone: dim.tone, dim: dim.dim }
}

describe('实时净距 · 两对象', () => {
  it('Y 投影重叠：垂足连线，不延长', () => {
    const pair = pairDims(box(0, 0, 600, 1200), box(1000, 200, 1600, 1400))
    expect(pair.h && summary(pair.h)).toEqual({
      gap: 400,
      horiz: true,
      ext: false,
      tone: 'near',
      dim: 700,
    })
    expect(pair.h!.a).toEqual({ x: 600, y: 700 })
    expect(pair.h!.b).toEqual({ x: 1000, y: 700 })
    // 上下错开 → 纵向没有净距
    expect(pair.v).toBeNull()
  })

  it('对角分布：垂足取真实边、标注线取两端中点，需要延长', () => {
    const pair = pairDims(box(0, 0, 600, 600), box(1000, 1000, 1600, 1600))
    expect(pair.h && summary(pair.h)).toEqual({
      gap: 400,
      horiz: true,
      ext: true,
      tone: 'near',
      dim: 800,
    })
    expect(pair.h!.a).toEqual({ x: 600, y: 600 })
    expect(pair.h!.b).toEqual({ x: 1000, y: 1000 })
    expect(pair.v && summary(pair.v)).toEqual({
      gap: 400,
      horiz: false,
      ext: true,
      tone: 'near',
      dim: 800,
    })
    expect(pair.v!.a).toEqual({ x: 600, y: 600 })
    expect(pair.v!.b).toEqual({ x: 1000, y: 1000 })
  })

  it('上下分布时只有纵向净距', () => {
    const pair = pairDims(box(0, 0, 600, 600), box(0, 1000, 600, 1600))
    expect(pair.h).toBeNull()
    expect(pair.v && pair.v.gap).toBe(400)
    expect(pair.v!.horiz).toBe(false)
    expect(pair.v!.dim).toBe(300)
  })

  it('相贴（gap=0）也算有效值', () => {
    const pair = pairDims(box(0, 0, 600, 600), box(600, 0, 1200, 600))
    expect(pair.h?.gap).toBe(0)
    expect(pair.h?.ext).toBe(false)
  })
})

describe('实时净距 · 最近邻居', () => {
  it('每个方向各取 gap 最小的候选', () => {
    const subject = box(0, 0, 600, 600)
    const near = nearestObjectDims(subject, [box(2000, 0, 2600, 600), box(900, 0, 1500, 600)])
    expect(near.h?.gap).toBe(300)
  })

  it('候选为空时两个方向都为 null', () => {
    const near = nearestObjectDims(box(0, 0, 600, 600), [])
    expect(near.h).toBeNull()
    expect(near.v).toBeNull()
  })
})

describe('实时净距 · 四周墙距', () => {
  it('四个方向各一条，坐标落在墙内表面', () => {
    const dims = wallDims(box(1000, 1000, 1600, 1600), box(0, 0, 10000, 8000))
    const byKey = new Map(dims.map((dim) => [dim.key, dim]))
    expect(byKey.size).toBe(4)
    expect(byKey.get('wall-left')?.gap).toBe(1000)
    expect(byKey.get('wall-left')?.a).toEqual({ x: 1000, y: 1300 })
    expect(byKey.get('wall-left')?.b).toEqual({ x: 0, y: 1300 })
    expect(byKey.get('wall-right')?.gap).toBe(8400)
    expect(byKey.get('wall-bottom')?.gap).toBe(1000)
    expect(byKey.get('wall-top')?.gap).toBe(6400)
    expect(byKey.get('wall-top')?.horiz).toBe(false)
    expect(dims.every((dim) => dim.tone === 'wall')).toBe(true)
  })

  it('越出该方向墙内表面时不画（避免负值误导）', () => {
    const dims = wallDims(box(-200, 1000, 400, 1600), box(0, 0, 10000, 8000))
    expect(dims.some((dim) => dim.key === 'wall-left')).toBe(false)
    expect(dims.some((dim) => dim.key === 'wall-right')).toBe(true)
  })
})
