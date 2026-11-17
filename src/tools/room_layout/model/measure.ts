/**
 * 尺子与量角器的纯几何。
 *
 * 只算数值与折线点，渲染（线宽、字号、颜色）由画布按屏幕尺度处理。
 */
import type { Point } from '../types'

/** 两点测距：长度（mm）与相对水平方位角（0–360°） */
export function distanceMeasure(a: Point, b: Point): { length: number; angle: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = Math.hypot(dx, dy)
  const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
  return { length, angle }
}

export interface AngleMeasure {
  /** 夹角 0–180° */
  angle: number
  /** 从 BA 到 BC 的起始/结束角度（度，数学正方向，y 向下为正） */
  fromDeg: number
  toDeg: number
  /** 顶点到两侧的长度（用于判断能否画弧） */
  armA: number
  armC: number
}

/** 三点测角：vertex 为顶点，返回夹角与绘制圆弧所需的角度区间（取小角一侧） */
export function angleMeasure(a: Point, vertex: Point, c: Point): AngleMeasure {
  const toA = { x: a.x - vertex.x, y: a.y - vertex.y }
  const toC = { x: c.x - vertex.x, y: c.y - vertex.y }
  const armA = Math.hypot(toA.x, toA.y)
  const armC = Math.hypot(toC.x, toC.y)
  if (armA < 1e-6 || armC < 1e-6) {
    return { angle: 0, fromDeg: 0, toDeg: 0, armA, armC }
  }
  const cos = Math.min(
    1,
    Math.max(-1, (toA.x * toC.x + toA.y * toC.y) / (armA * armC)),
  )
  const angle = (Math.acos(cos) * 180) / Math.PI
  const fromDeg = (Math.atan2(toA.y, toA.x) * 180) / Math.PI
  const toDeg = (Math.atan2(toC.y, toC.x) * 180) / Math.PI
  return { angle, fromDeg: normalizeSweepStart(fromDeg, toDeg), toDeg, armA, armC }
}

/** 把起始角调到"从 from 扫到 to 不超过 180°"的一侧 */
function normalizeSweepStart(fromDeg: number, toDeg: number): number {
  let delta = toDeg - fromDeg
  while (delta > 180) delta -= 360
  while (delta < -180) delta += 360
  return toDeg - delta
}

/** 圆弧折线近似（y 向下坐标系，角度按数学正方向） */
export function arcPolyline(
  cx: number,
  cy: number,
  radius: number,
  fromDeg: number,
  toDeg: number,
  steps = 24,
): Point[] {
  const points: Point[] = []
  const count = Math.max(2, Math.round(steps))
  for (let index = 0; index <= count; index += 1) {
    const t = fromDeg + ((toDeg - fromDeg) * index) / count
    const rad = (t * Math.PI) / 180
    points.push({ x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) })
  }
  return points
}

/** 角平分线方向（用于放角度文字），单位向量 */
export function bisector(fromDeg: number, toDeg: number): Point {
  const mid = (fromDeg + toDeg) / 2
  const rad = (mid * Math.PI) / 180
  return { x: Math.cos(rad), y: Math.sin(rad) }
}
