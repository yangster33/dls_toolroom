import { describe, expect, it } from 'vitest'
import { distanceAlongNormal, edgeFrame, lineIntersection, stretchEdge } from '../model/edgeDrag'
import type { Point } from '../types'

const RECT: Point[] = [
  { x: 0, y: 0 },
  { x: 12000, y: 0 },
  { x: 12000, y: 8000 },
  { x: 0, y: 8000 },
]

describe('边拖拽：矩形', () => {
  it('拖上边向下 500，相邻竖边只缩短，角度不变', () => {
    const result = stretchEdge(RECT, 0, 500)
    expect(result.ok).toBe(true)
    expect(result.outline[0]).toEqual({ x: 0, y: 500 })
    expect(result.outline[1]).toEqual({ x: 12000, y: 500 })
    // 下面两个顶点不动
    expect(result.outline[2]).toEqual({ x: 12000, y: 8000 })
    expect(result.outline[3]).toEqual({ x: 0, y: 8000 })
  })

  it('向外拖上边，房间变高', () => {
    const result = stretchEdge(RECT, 0, -1000)
    expect(result.ok).toBe(true)
    expect(result.outline[0]!.y).toBeCloseTo(-1000)
    expect(result.outline[1]!.y).toBeCloseTo(-1000)
    expect(result.outline[2]!.y).toBeCloseTo(8000)
  })

  it('拖右边时只动两个端点，左边完全不变', () => {
    const result = stretchEdge(RECT, 1, 300)
    expect(result.ok).toBe(true)
    expect(result.outline[0]).toEqual(RECT[0])
    expect(result.outline[3]).toEqual(RECT[3])
    expect(result.outline[1]!.x).toBeCloseTo(12000 - 300)
    expect(result.outline[2]!.x).toBeCloseTo(12000 - 300)
  })

  it('原 outline 不被修改（纯函数）', () => {
    const copy = RECT.map((point) => ({ ...point }))
    stretchEdge(RECT, 0, 400)
    expect(RECT).toEqual(copy)
  })
})

describe('边拖拽：斜边与多边形', () => {
  const TRAPEZOID: Point[] = [
    { x: 0, y: 0 },
    { x: 10000, y: 2000 },
    { x: 10000, y: 8000 },
    { x: 0, y: 8000 },
  ]

  it('拖斜边时新边与原边平行，相邻边各自保持方向', () => {
    const frame = edgeFrame(TRAPEZOID, 0)!
    const result = stretchEdge(TRAPEZOID, 0, 400)
    expect(result.ok).toBe(true)
    const nextStart = result.outline[0]!
    const nextEnd = result.outline[1]!
    const newDir = {
      x: nextEnd.x - nextStart.x,
      y: nextEnd.y - nextStart.y,
    }
    const newLength = Math.hypot(newDir.x, newDir.y)
    expect(newDir.x / newLength).toBeCloseTo(frame.dir.x)
    expect(newDir.y / newLength).toBeCloseTo(frame.dir.y)
    // 左相邻边仍竖直（x 不变）
    expect(result.outline[3]!.x).toBeCloseTo(0)
    expect(nextStart.x).toBeCloseTo(0)
  })

  it('凹多边形：拖凹口边不会造成自交时就通过', () => {
    const L_SHAPE: Point[] = [
      { x: 0, y: 0 },
      { x: 8000, y: 0 },
      { x: 8000, y: 4000 },
      { x: 4000, y: 4000 },
      { x: 4000, y: 8000 },
      { x: 0, y: 8000 },
    ]
    const result = stretchEdge(L_SHAPE, 2, 500)
    expect(result.ok).toBe(true)
    expect(result.outline[2]!.y).toBeCloseTo(3500)
    expect(result.outline[3]!.y).toBeCloseTo(3500)
  })
})

describe('边拖拽：退化与保护', () => {
  it('相邻边端点重合时拒绝', () => {
    const degenerate: Point[] = [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
      { x: 1000, y: 0 },
      { x: 0, y: 800 },
    ]
    const result = stretchEdge(degenerate, 0, 200)
    expect(result.ok).toBe(false)
    expect(result.reason).toContain('退化')
  })

  it('拖到边太短时拒绝并保持原轮廓', () => {
    const result = stretchEdge(RECT, 0, 7900, { minEdgeLength: 300 })
    expect(result.ok).toBe(false)
    expect(result.reason).toContain('太短')
    expect(result.outline).toEqual(RECT)
  })

  it('拖到房间翻面/自交时拒绝', () => {
    const result = stretchEdge(RECT, 0, 9000)
    expect(result.ok).toBe(false)
  })

  it('零位移与非法值被忽略', () => {
    expect(stretchEdge(RECT, 0, 0).ok).toBe(false)
    expect(stretchEdge(RECT, 0, Number.NaN).ok).toBe(false)
  })

  it('顶点不足 3 个时拒绝', () => {
    expect(
      stretchEdge(
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
        0,
        100,
      ).ok,
    ).toBe(false)
  })
})

describe('辅助函数', () => {
  it('平行直线求交返回 null', () => {
    const hit = lineIntersection({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 5 }, { x: 1, y: 0 })
    expect(hit).toBeNull()
  })

  it('光标投影得到法向位移', () => {
    // 上边法向 (0,1)：光标在 y=600 处 → 位移 600
    expect(distanceAlongNormal(RECT, 0, { x: 5000, y: 600 })).toBeCloseTo(600)
    expect(distanceAlongNormal(RECT, 0, { x: 5000, y: -400 })).toBeCloseTo(-400)
  })
})
