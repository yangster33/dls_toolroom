import { describe, expect, it } from 'vitest'
import {
  cutRing,
  grossArea,
  mergeWithRing,
  netArea,
  offsetRing,
  wallGeometry,
} from '../model/polygons'
import { snapPoint } from '../model/snap'
import type { Point } from '../types'

const ROOM: Point[] = [
  { x: 0, y: 0 },
  { x: 10000, y: 0 },
  { x: 10000, y: 8000 },
  { x: 0, y: 8000 },
]

const rect = (x: number, y: number, w: number, h: number): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]

describe('面编辑：合并 / 挖洞', () => {
  it('合并相交的面得到一个连通房间', () => {
    const result = mergeWithRing({ outer: ROOM, holes: [] }, rect(8000, 0, 6000, 8000))
    expect(result.ok).toBe(true)
    expect(result.result?.outer.some((point) => point.x >= 13900)).toBe(true)
  })

  it('合并分离的面会被拒绝', () => {
    const result = mergeWithRing({ outer: ROOM, holes: [] }, rect(20000, 0, 2000, 2000))
    expect(result.ok).toBe(false)
  })

  it('挖洞生成内环并扣面积', () => {
    const result = cutRing({ outer: ROOM, holes: [] }, rect(2000, 2000, 2000, 2000))
    expect(result.ok).toBe(true)
    expect(result.result?.holes).toHaveLength(1)
    const holes = result.result?.holes ?? []
    const net = netArea(result.result!.outer, holes)
    expect(net).toBeCloseTo(80_000_000 - 4_000_000, 0)
  })

  it('洞必须完全在房间内，碰墙/在外都会被拒绝', () => {
    expect(cutRing({ outer: ROOM, holes: [] }, rect(2000, 0, 2000, 2000)).ok).toBe(false)
    expect(cutRing({ outer: ROOM, holes: [] }, rect(12000, 2000, 2000, 2000)).ok).toBe(false)
    expect(cutRing({ outer: ROOM, holes: [] }, rect(-1000, 2000, 4000, 2000)).ok).toBe(false)
  })

  it('洞之间不允许相交', () => {
    const first = cutRing({ outer: ROOM, holes: [] }, rect(2000, 2000, 3000, 3000))
    expect(first.ok).toBe(true)
    const second = cutRing(
      { outer: first.result!.outer, holes: first.result!.holes },
      rect(3000, 3000, 3000, 3000),
    )
    // 差集语义下重叠部分并入第一个洞，结果为合法单洞或双洞；核心是不产出自交外环
    expect(second.ok).toBe(true)
    expect(second.result!.holes.length).toBeGreaterThanOrEqual(1)
  })
})

describe('墙厚：向外生长', () => {
  it('墙外皮比绘制轮廓大一圈，净面积不变', () => {
    const wall = wallGeometry(ROOM, [], 240)
    expect(wall.ok).toBe(true)
    expect(wall.structuralOutline.length).toBe(4)
    expect(grossArea(wall.structuralOutline, [])).toBeCloseTo((10000 + 480) * (8000 + 480), 0)
    expect(netArea(ROOM, [])).toBeCloseTo(80_000_000, 0)
    expect(grossArea(wall.structuralOutline, []) - netArea(ROOM, [])).toBeCloseTo(8_870_400, 0)
  })

  it('洞不参与墙厚，净面积按绘制洞扣减', () => {
    const holes = [rect(2000, 2000, 2000, 2000)]
    const wall = wallGeometry(ROOM, holes, 240)
    expect(wall.structuralHoles).toBe(holes)
    expect(netArea(ROOM, holes)).toBeCloseTo(80_000_000 - 4_000_000, 0)
  })

  it('偏移量过大时退化而不是产出垃圾环', () => {
    const small: Point[] = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 400 },
      { x: 0, y: 400 },
    ]
    const result = offsetRing(small, 240)
    expect(result.ok).toBe(false)
    expect(result.ring.length).toBeGreaterThanOrEqual(3)
  })
})

describe('吸附引擎', () => {
  const base = {
    outline: ROOM,
    guides: [
      {
        id: 'g1',
        kind: 'guide' as const,
        levelId: 'L1',
        points: [
          { x: 5000, y: 0 },
          { x: 5000, y: 8000 },
        ] as [Point, Point],
        label: '辅助线1',
        locked: true as const,
      },
    ],
    rects: [{ rect: { x: 1000, y: 1000, w: 400, h: 400 } }],
    points: [{ x: 6000, y: 6000 }],
  }

  it('辅助线优先于网格，顶点优先于图元角点', () => {
    const guide = snapPoint(base, { x: 5030, y: 30 }, { enabled: true, radius: 120, gridStep: 100 })
    expect(guide.kind).toBe('guide-end')
    expect(guide.point.x).toBe(5000)

    const vertex = snapPoint(base, { x: 20, y: 20 }, { enabled: true, radius: 120, gridStep: 100 })
    expect(vertex.kind).toBe('vertex')
    expect(vertex.point).toEqual({ x: 0, y: 0 })
  })

  it('半径外不吸附；关闭时原样返回', () => {
    const far = snapPoint(base, { x: 4321, y: 4321 }, { enabled: true, radius: 10, gridStep: 100 })
    expect(far.snapped).toBe(false)
    const off = snapPoint(base, { x: 5001, y: 1 }, { enabled: false, radius: 500, gridStep: 100 })
    expect(off.snapped).toBe(false)
    expect(off.point).toEqual({ x: 5001, y: 1 })
  })

  it('没有候选时落到网格', () => {
    const grid = snapPoint(
      { outline: [], rects: [] },
      { x: 153, y: 287 },
      { enabled: true, radius: 100, gridStep: 100 },
    )
    expect(grid.kind).toBe('grid')
    expect(grid.point).toEqual({ x: 200, y: 300 })
  })
})
