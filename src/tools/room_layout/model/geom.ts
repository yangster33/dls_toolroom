/**
 * 布局引擎共用的纯几何工具（mm）。
 *
 * 不依赖 Vue，也不依赖旧 generator 的 RoomParams；新旧代码共用 Point/Rect。
 */
import type { BBox, LayoutDoc, SceneRow } from './types'
import type { Point, Rect } from '../types'

const EPS = 1e-6

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function snapValue(value: number, step = 100): number {
  return Math.round(value / step) * step
}

export function snapPoint(point: Point, step = 100): Point {
  return { x: snapValue(point.x, step), y: snapValue(point.y, step) }
}

export function bboxOfPoints(points: Point[]): BBox {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 }
  }
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const point of points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)
    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

export function bboxOfRect(rect: Rect): BBox {
  return {
    minX: rect.x,
    minY: rect.y,
    maxX: rect.x + rect.w,
    maxY: rect.y + rect.h,
    width: rect.w,
    height: rect.h,
  }
}

export function signedArea(points: Point[]): number {
  let sum = 0
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]!
    const next = points[(index + 1) % points.length]!
    sum += current.x * next.y - next.x * current.y
  }
  return sum / 2
}

export function polygonArea(points: Point[]): number {
  return Math.abs(signedArea(points))
}

export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false
  for (
    let index = 0, previous = polygon.length - 1;
    index < polygon.length;
    previous = index, index += 1
  ) {
    const current = polygon[index]!
    const before = polygon[previous]!
    const intersects =
      current.y > point.y !== before.y > point.y &&
      point.x <
        ((before.x - current.x) * (point.y - current.y)) / (before.y - current.y || EPS) + current.x
    if (intersects) inside = !inside
  }
  return inside
}

export function rectCorners(rect: Rect): Point[] {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ]
}

export function rectCenter(rect: Rect): Point {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
}

export function pointInRect(point: Point, rect: Rect): boolean {
  return (
    point.x >= rect.x - EPS &&
    point.x <= rect.x + rect.w + EPS &&
    point.y >= rect.y - EPS &&
    point.y <= rect.y + rect.h + EPS
  )
}

export function rectsOverlap(a: Rect, b: Rect, gap = 0): boolean {
  return !(
    a.x + a.w + gap <= b.x + EPS ||
    b.x + b.w + gap <= a.x + EPS ||
    a.y + a.h + gap <= b.y + EPS ||
    b.y + b.h + gap <= a.y + EPS
  )
}

export function overlapsAny(rect: Rect, others: Rect[], gap = 0): boolean {
  return others.some((other) => rectsOverlap(rect, other, gap))
}

export function rectInsideRect(inner: Rect, outer: Rect): boolean {
  return (
    inner.x >= outer.x - EPS &&
    inner.y >= outer.y - EPS &&
    inner.x + inner.w <= outer.x + outer.w + EPS &&
    inner.y + inner.h <= outer.y + outer.h + EPS
  )
}

function orientation(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function onSegment(a: Point, b: Point, c: Point): boolean {
  return (
    Math.min(a.x, b.x) - EPS <= c.x &&
    c.x <= Math.max(a.x, b.x) + EPS &&
    Math.min(a.y, b.y) - EPS <= c.y &&
    c.y <= Math.max(a.y, b.y) + EPS
  )
}

/** 两线段是否相交（含端点接触/共线重叠）。 */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orientation(a, b, c)
  const o2 = orientation(a, b, d)
  const o3 = orientation(c, d, a)
  const o4 = orientation(c, d, b)
  if ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) {
    if ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS)) return true
  }
  if (Math.abs(o1) <= EPS && onSegment(a, b, c)) return true
  if (Math.abs(o2) <= EPS && onSegment(a, b, d)) return true
  if (Math.abs(o3) <= EPS && onSegment(c, d, a)) return true
  if (Math.abs(o4) <= EPS && onSegment(c, d, b)) return true
  return false
}

/** 线段是否穿过另一条线段的内部（端点接触不算）。 */
function crossesInterior(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orientation(a, b, c)
  const o2 = orientation(a, b, d)
  const o3 = orientation(c, d, a)
  const o4 = orientation(c, d, b)
  return (
    ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
    ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))
  )
}

export function polygonSelfIntersects(points: Point[]): boolean {
  if (points.length < 3) return true
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    if (Math.abs(a.x - b.x) <= EPS && Math.abs(a.y - b.y) <= EPS) return true
  }
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      if (i === j) continue
      const nextI = (i + 1) % points.length
      const nextJ = (j + 1) % points.length
      if (nextI === j || nextJ === i) continue // 相邻边共享端点
      if (segmentsIntersect(points[i]!, points[nextI]!, points[j]!, points[nextJ]!)) {
        // 相邻边的端点接触已被跳过；这里只拦截真正相交
        return true
      }
    }
  }
  return false
}

export function distancePointToSegment(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared <= EPS) return Math.hypot(point.x - start.x, point.y - start.y)
  const t = clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1)
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy))
}

/** 矩形是否完全在多边形内（角点 + 边中点 + 边不穿过多边形边界）。 */
export function rotatePoint(point: Point, origin: Point, angleDeg: number): Point {
  if (Math.abs(angleDeg) < 1e-6) return { ...point }
  const angle = (angleDeg * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  }
}

/** 以 origin（默认矩形中心）旋转后的 4 角。 */
export function orientedRectCorners(rect: Rect, angleDeg: number, origin?: Point): Point[] {
  const center = origin ?? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
  return rectCorners(rect).map((point) => rotatePoint(point, center, angleDeg))
}

export function polygonOfRect(rect: Rect, angleDeg = 0, origin?: Point): Point[] {
  return angleDeg === 0 ? rectCorners(rect) : orientedRectCorners(rect, angleDeg, origin)
}

function projectPolygon(points: Point[], axis: Point): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const point of points) {
    const value = point.x * axis.x + point.y * axis.y
    min = Math.min(min, value)
    max = Math.max(max, value)
  }
  return { min, max }
}

/** 凸多边形 SAT 重叠（含接触）。 */
export function polygonsOverlap(a: Point[], b: Point[]): boolean {
  if (a.length < 3 || b.length < 3) return false
  const polygons = [a, b]
  for (const polygon of polygons) {
    for (let index = 0; index < polygon.length; index += 1) {
      const start = polygon[index]!
      const end = polygon[(index + 1) % polygon.length]!
      const axis = { x: -(end.y - start.y), y: end.x - start.x }
      const length = Math.hypot(axis.x, axis.y)
      if (length < 1e-9) continue
      axis.x /= length
      axis.y /= length
      const projectionA = projectPolygon(a, axis)
      const projectionB = projectPolygon(b, axis)
      if (projectionA.max <= projectionB.min + 1e-6 || projectionB.max <= projectionA.min + 1e-6) {
        return false
      }
    }
  }
  return true
}

export function pointInOrientedRect(point: Point, rect: Rect, angleDeg: number): boolean {
  const center = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
  const local = rotatePoint(point, center, -angleDeg)
  return pointInRect(local, rect)
}

export function polygonInsidePolygon(inner: Point[], outer: Point[]): boolean {
  if (inner.length < 3 || outer.length < 3) return false
  if (!inner.every((point) => pointInPolygon(point, outer))) return false
  for (let index = 0; index < outer.length; index += 1) {
    const start = outer[index]!
    const end = outer[(index + 1) % outer.length]!
    for (let edge = 0; edge < inner.length; edge += 1) {
      const a = inner[edge]!
      const b = inner[(edge + 1) % inner.length]!
      if (crossesInterior(start, end, a, b)) return false
    }
  }
  return true
}

export function orientedRectInsidePolygon(
  rect: Rect,
  angleDeg: number,
  polygon: Point[],
  origin?: Point,
): boolean {
  if (Math.abs(angleDeg) < 1e-6) return rectInsidePolygon(rect, polygon)
  return polygonInsidePolygon(orientedRectCorners(rect, angleDeg, origin), polygon)
}

export function rectInsidePolygon(rect: Rect, polygon: Point[]): boolean {
  if (polygon.length < 3) return false
  const corners = rectCorners(rect)
  const samples: Point[] = [
    ...corners,
    { x: rect.x + rect.w / 2, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h / 2 },
    { x: rect.x + rect.w / 2, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h / 2 },
  ]
  if (!samples.every((point) => pointInPolygon(point, polygon))) return false

  const edges: Array<[Point, Point]> = [
    [corners[0]!, corners[1]!],
    [corners[1]!, corners[2]!],
    [corners[2]!, corners[3]!],
    [corners[3]!, corners[0]!],
  ]
  for (let index = 0; index < polygon.length; index += 1) {
    const start = polygon[index]!
    const end = polygon[(index + 1) % polygon.length]!
    for (const [a, b] of edges) {
      if (crossesInterior(start, end, a, b)) return false
    }
  }
  return true
}

export function rowRect(row: SceneRow): Rect {
  return { x: row.x, y: row.y, w: row.length, h: row.depth }
}

export function rowPolygon(row: SceneRow): Point[] {
  return polygonOfRect(rowRect(row), row.angle, { x: row.x, y: row.y })
}

export function rowAABB(row: SceneRow): Rect {
  const points = rowPolygon(row)
  const box = bboxOfPoints(points)
  return { x: box.minX, y: box.minY, w: box.width, h: box.height }
}

export function slotPolygon(row: SceneRow, rect: Rect): Point[] {
  return polygonOfRect(rect, row.angle, { x: row.x, y: row.y })
}

export function equipmentPolygon(item: { rect: Rect; rotation?: number }): Point[] {
  return polygonOfRect(item.rect, item.rotation ?? 0)
}

export function manhattan(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

export function rectUnionArea(rects: Rect[]): number {
  return rects.reduce((sum, rect) => sum + rect.w * rect.h, 0)
}

export function docBBox(doc: LayoutDoc): BBox {
  return bboxOfPoints(doc.room.outline)
}
