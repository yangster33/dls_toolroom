import { describe, expect, it } from 'vitest'
import { directionOf, linearDimension, perpendicular, readableAngle } from '../model/dimensions'

const P = (x: number, y: number) => ({ x, y })

describe('标注基本图元', () => {
  it('水平尺寸线按法向偏移，延长线从被量点引出并越出一点', () => {
    const dim = linearDimension({
      key: 'd',
      start: P(0, 0),
      end: P(3000, 0),
      offset: 300,
      beyond: 40,
      arrowSize: 80,
      textGap: 120,
      label: '3.00 m',
      // 参考点在下方 → 法向朝上（-Y）
      toward: P(1500, 1000),
    })
    expect(dim.line.start).toEqual({ x: 0, y: -300 })
    expect(dim.line.end).toEqual({ x: 3000, y: -300 })
    expect(dim.extensions).toHaveLength(2)
    expect(dim.extensions[0]!.start).toEqual({ x: 0, y: 0 })
    expect(dim.extensions[0]!.end.y).toBeCloseTo(-340)
    expect(dim.arrows).toHaveLength(2)
    expect(dim.text.angle).toBeCloseTo(0)
    expect(dim.text.at.y).toBeLessThan(-300)
  })

  it('toward 反向时法向翻向另一侧', () => {
    const up = linearDimension({
      key: 'd',
      start: P(0, 0),
      end: P(3000, 0),
      offset: 300,
      label: '',
      toward: P(1500, 1000),
    })
    const down = linearDimension({
      key: 'd',
      start: P(0, 0),
      end: P(3000, 0),
      offset: 300,
      label: '',
      toward: P(1500, -1000),
    })
    expect(up.line.start.y).toBeCloseTo(-300)
    expect(down.line.start.y).toBeCloseTo(300)
  })

  it('箭头尖端落在尺寸线端点，尾部朝线段内部', () => {
    const dim = linearDimension({
      key: 'd',
      start: P(0, 0),
      end: P(1000, 0),
      offset: 200,
      arrowSize: 100,
      label: '',
      toward: P(500, 500),
    })
    const [first, second] = dim.arrows
    expect(first!.points[0]).toEqual({ x: 0, y: -200 })
    expect(second!.points[0]).toEqual({ x: 1000, y: -200 })
    // 尾部收入线段内侧（x 增大）
    expect(first!.points[1]!.x).toBeGreaterThan(0)
    expect(second!.points[1]!.x).toBeLessThan(1000)
  })

  it('竖直尺寸线文字统一为逆时针 90°（-90）', () => {
    const down = linearDimension({
      key: 'down',
      start: P(0, 0),
      end: P(0, 4000),
      offset: 300,
      label: '',
      textGap: 100,
      toward: P(1000, 2000),
    })
    const up = linearDimension({
      key: 'up',
      start: P(0, 4000),
      end: P(0, 0),
      offset: 300,
      label: '',
      textGap: 100,
      toward: P(1000, 2000),
    })
    expect(down.text.angle).toBeCloseTo(-90)
    expect(up.text.angle).toBeCloseTo(-90)
  })

  it('offset 与 beyond 都为 0 时不画延长线', () => {
    const dim = linearDimension({ key: 'd', start: P(0, 0), end: P(1000, 0), offset: 0, label: '' })
    expect(dim.extensions).toEqual([])
    expect(dim.arrows).toEqual([])
  })

  it('零长度线段退化但不产生 NaN', () => {
    const dim = linearDimension({ key: 'd', start: P(5, 5), end: P(5, 5), offset: 100, label: '' })
    expect(Number.isFinite(dim.line.start.x)).toBe(true)
    expect(Number.isFinite(dim.text.at.y)).toBe(true)
  })
})

describe('方向与角度工具', () => {
  it('方向归一化并处理零向量', () => {
    expect(directionOf(P(0, 0), P(10, 0))).toEqual({ x: 1, y: 0 })
    expect(directionOf(P(0, 0), P(0, 0))).toEqual({ x: 1, y: 0 })
  })

  it('左法向互相垂直', () => {
    const dir = { x: 1, y: 0 }
    const normal = perpendicular(dir)
    expect(normal.x).toBeCloseTo(0)
    expect(normal.y).toBeCloseTo(1)
    const dot = dir.x * normal.x + dir.y * normal.y
    expect(dot).toBe(0)
  })

  it('角度翻正：-170° → 10°，200° → 20°', () => {
    expect(readableAngle(-170)).toBeCloseTo(10)
    expect(readableAngle(200)).toBeCloseTo(20)
  })

  it('±90° 一律落到 -90°（逆时针），其余保持在 [-90, 90)', () => {
    expect(readableAngle(90)).toBeCloseTo(-90)
    expect(readableAngle(-90)).toBeCloseTo(-90)
    expect(readableAngle(89.9)).toBeCloseTo(89.9)
    expect(readableAngle(90.1)).toBeCloseTo(-89.9)
    expect(readableAngle(270)).toBeCloseTo(-90)
    for (const angle of [-180, -91, -89, 0, 45, 89, 91, 179, 359]) {
      const value = readableAngle(angle)
      expect(value).toBeGreaterThanOrEqual(-90)
      expect(value).toBeLessThan(90)
    }
  })
})
