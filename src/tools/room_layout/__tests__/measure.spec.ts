import { describe, expect, it } from 'vitest'
import { angleMeasure, arcPolyline, bisector, distanceMeasure } from '../model/measure'

const P = (x: number, y: number) => ({ x, y })

describe('尺子', () => {
  it('水平向右：长度与方位角', () => {
    const m = distanceMeasure(P(0, 0), P(3000, 0))
    expect(m.length).toBeCloseTo(3000)
    expect(m.angle).toBeCloseTo(0)
  })

  it('方位角归一到 0–360°', () => {
    expect(distanceMeasure(P(0, 0), P(0, 1000)).angle).toBeCloseTo(90)
    expect(distanceMeasure(P(0, 0), P(-1000, 0)).angle).toBeCloseTo(180)
    expect(distanceMeasure(P(0, 0), P(0, -1000)).angle).toBeCloseTo(270)
  })

  it('同一点为 0 长度', () => {
    expect(distanceMeasure(P(5, 5), P(5, 5)).length).toBe(0)
  })
})

describe('量角器', () => {
  it('直角：夹角 90°，弧从 BA 扫到 BC', () => {
    const m = angleMeasure(P(1000, 0), P(0, 0), P(0, 1000))
    expect(m.angle).toBeCloseTo(90)
    expect(m.fromDeg).toBeCloseTo(0)
    expect(m.toDeg).toBeCloseTo(90)
  })

  it('钝角与锐角', () => {
    expect(angleMeasure(P(1000, 0), P(0, 0), P(-1000, 1000)).angle).toBeCloseTo(135)
    expect(angleMeasure(P(1000, 0), P(0, 0), P(1000, 300)).angle).toBeCloseTo(16.7, 0)
  })

  it('平角 180°', () => {
    expect(angleMeasure(P(1000, 0), P(0, 0), P(-1000, 0)).angle).toBeCloseTo(180)
  })

  it('端点与顶点重合时返回 0 且不产生 NaN', () => {
    const m = angleMeasure(P(0, 0), P(0, 0), P(1000, 0))
    expect(m.angle).toBe(0)
    expect(Number.isFinite(m.fromDeg)).toBe(true)
    expect(Number.isFinite(m.toDeg)).toBe(true)
  })

  it('弧的扫掠方向始终取小角一侧（不超过 180°）', () => {
    const m = angleMeasure(P(0, 1000), P(0, 0), P(1000, 100))
    const delta = Math.abs(m.toDeg - m.fromDeg)
    expect(delta).toBeLessThanOrEqual(180.0001)
  })
})

describe('圆弧与角平分线', () => {
  it('arcPolyline 起点终点落在角度上，点数可控', () => {
    const arc = arcPolyline(0, 0, 100, 0, 90, 8)
    expect(arc).toHaveLength(9)
    expect(arc[0]!.x).toBeCloseTo(100)
    expect(arc[0]!.y).toBeCloseTo(0)
    expect(arc[arc.length - 1]!.x).toBeCloseTo(0, 5)
    expect(arc[arc.length - 1]!.y).toBeCloseTo(100)
  })

  it('角平分线指向中间方向且为单位向量', () => {
    const dir = bisector(0, 90)
    expect(dir.x).toBeCloseTo(Math.SQRT1_2)
    expect(dir.y).toBeCloseTo(Math.SQRT1_2)
    expect(Math.hypot(dir.x, dir.y)).toBeCloseTo(1)
  })
})
