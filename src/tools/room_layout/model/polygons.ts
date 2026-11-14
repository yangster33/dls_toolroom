/**
 * 房间面几何：合并、挖洞、墙厚内偏移。
 *
 * 坐标单位 mm；布尔运算用 @turf/turf（内部 polyclip-ts），与经纬度无关。
 * 约定：外环为结构边线，洞为房间镂空；墙厚由“外环内偏 + 洞外扩”得到净空环。
 */
import { difference, featureCollection, union } from '@turf/turf'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { Point } from '../types'
import {
  distancePointToSegment,
  pointInPolygon,
  polygonArea,
  polygonSelfIntersects,
  segmentsIntersect,
  signedArea,
} from './geom'

export type Ring = Point[]

export interface PolygonSet {
  outer: Ring
  holes: Ring[]
}

export interface RingOpResult {
  ok: boolean
  result?: PolygonSet
  reason?: string
}

export interface OffsetResult {
  ring: Ring
  ok: boolean
}

/** 去掉重复的闭合点（首尾相同），保留至少 3 点。 */
export function normalizeRing(ring: Ring): Ring {
  const cleaned: Ring = []
  for (const point of ring) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    const next = { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }
    const previous = cleaned[cleaned.length - 1]
    if (previous && Math.abs(previous.x - next.x) < 0.01 && Math.abs(previous.y - next.y) < 0.01) {
      continue
    }
    cleaned.push(next)
  }
  if (
    cleaned.length > 1 &&
    Math.abs(cleaned[0]!.x - cleaned[cleaned.length - 1]!.x) < 0.01 &&
    Math.abs(cleaned[0]!.y - cleaned[cleaned.length - 1]!.y) < 0.01
  ) {
    cleaned.pop()
  }
  return cleaned
}

function toFeature(polygon: PolygonSet): Feature<Polygon> {
  const outer = normalizeRing(polygon.outer)
  const rings = [
    [...outer, outer[0]!].map((point) => [point.x, point.y]),
    ...polygon.holes
      .map((hole) => normalizeRing(hole))
      .filter((hole) => hole.length >= 3)
      .map((hole) => [...hole, hole[0]!].map((point) => [point.x, point.y])),
  ]
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: rings },
  }
}

function fromGeometry(geometry: Polygon | MultiPolygon): PolygonSet[] {
  const polygons: number[][][][] =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return polygons
    .map((rings) => ({
      outer: normalizeRing(
        (rings[0] ?? []).map(([x = 0, y = 0]) => ({ x: x!, y: y! })),
      ),
      holes: rings
        .slice(1)
        .map((ring) => normalizeRing(ring.map(([x = 0, y = 0]) => ({ x: x!, y: y! }))))
        .filter((hole) => hole.length >= 3),
    }))
    .filter((polygon) => polygon.outer.length >= 3)
}

function finalize(polygon: PolygonSet): RingOpResult {
  if (polygon.outer.length < 3) return { ok: false, reason: '结果外轮廓不足 3 点' }
  if (polygonSelfIntersects(polygon.outer)) {
    return { ok: false, reason: '结果外轮廓自交' }
  }
  const holes = polygon.holes.filter((hole) => hole.length >= 3)
  if (holes.some((hole) => polygonSelfIntersects(hole))) {
    return { ok: false, reason: '结果洞轮廓自交' }
  }
  return { ok: true, result: { outer: polygon.outer, holes } }
}

/** QGIS 式合并面：与当前房间求并集；结果必须是一个连通房间。 */
export function mergeWithRing(current: PolygonSet, ring: Ring): RingOpResult {
  const added = normalizeRing(ring)
  if (added.length < 3) return { ok: false, reason: '合并面不足 3 点' }
  if (polygonSelfIntersects(added)) return { ok: false, reason: '合并面自交' }

  let result: Feature<Polygon | MultiPolygon> | null
  try {
    result = union(featureCollection([toFeature(current), toFeature({ outer: added, holes: [] })])) as
      | Feature<Polygon | MultiPolygon>
      | null
  } catch {
    return { ok: false, reason: '合并计算失败' }
  }
  if (!result) return { ok: false, reason: '合并后为空' }
  if (result.geometry.type === 'MultiPolygon') {
    return { ok: false, reason: '合并后房间不连通，请让新面与房间相交或相接' }
  }
  return finalize(fromGeometry(result.geometry)[0]!)
}

/** QGIS 式挖洞：从当前房间减去所画面；被减面必须完全在房间内。 */
export function cutRing(current: PolygonSet, ring: Ring): RingOpResult {
  const hole = normalizeRing(ring)
  if (hole.length < 3) return { ok: false, reason: '挖洞面不足 3 点' }
  if (polygonSelfIntersects(hole)) return { ok: false, reason: '挖洞面自交' }
  if (!ringInsideRing(hole, current.outer)) {
    return { ok: false, reason: '洞必须完全在房间内，且不能碰到外墙' }
  }

  let result: Feature<Polygon | MultiPolygon> | null
  try {
    result = difference(featureCollection([toFeature(current), toFeature({ outer: hole, holes: [] })])) as
      | Feature<Polygon | MultiPolygon>
      | null
  } catch {
    return { ok: false, reason: '挖洞计算失败' }
  }
  if (!result) return { ok: false, reason: '挖洞后房间为空' }
  if (result.geometry.type === 'MultiPolygon') {
    return { ok: false, reason: '挖洞把房间切断了，请换一个位置' }
  }
  const next = fromGeometry(result.geometry)[0]
  if (!next) return { ok: false, reason: '挖洞结果无效' }
  if (grossArea(next.outer, next.holes) >= grossArea(current.outer, current.holes) - 0.5) {
    return { ok: false, reason: '挖洞没有命中房间' }
  }
  return finalize(next)
}

/** inner 是否严格位于 outer 内（不碰边界）。 */
export function ringInsideRing(inner: Ring, outer: Ring): boolean {
  if (inner.length < 3 || outer.length < 3) return false
  if (!inner.every((point) => pointInPolygon(point, outer))) return false
  for (let index = 0; index < outer.length; index += 1) {
    const start = outer[index]!
    const end = outer[(index + 1) % outer.length]!
    for (let edge = 0; edge < inner.length; edge += 1) {
      const a = inner[edge]!
      const b = inner[(edge + 1) % inner.length]!
      if (segmentsIntersect(start, end, a, b)) return false
    }
  }
  return true
}

/** 两个洞是否相交或相碰。 */
export function ringsOverlap(a: Ring, b: Ring): boolean {
  if (a.length < 3 || b.length < 3) return false
  if (a.some((point) => pointInPolygon(point, b))) return true
  if (b.some((point) => pointInPolygon(point, a))) return true
  for (let index = 0; index < a.length; index += 1) {
    const start = a[index]!
    const end = a[(index + 1) % a.length]!
    for (let other = 0; other < b.length; other += 1) {
      if (segmentsIntersect(start, end, b[other]!, b[(other + 1) % b.length]!)) return true
    }
  }
  return false
}

function lineIntersection(
  p1: Point,
  d1: Point,
  p2: Point,
  d2: Point,
): Point | null {
  const denominator = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(denominator) < 1e-9) return null
  const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / denominator
  return { x: p1.x + d1.x * t, y: p1.y + d1.y * t }
}

function unit(from: Point, to: Point): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy) || 1
  return { x: dx / length, y: dy / length }
}

/**
 * 多边形等距偏移（miter 接头）。
 * delta > 0 表示向环内部收缩（对逆时针环）；洞用负值外扩。
 */
export function offsetRing(ring: Ring, delta: number): OffsetResult {
  const source = normalizeRing(ring)
  if (source.length < 3 || Math.abs(delta) < 1e-6) {
    return { ring: source, ok: source.length >= 3 }
  }
  const ccw = signedArea(source) > 0
  const points = ccw ? source : [...source].reverse()
  const count = points.length
  const result: Ring = []
  for (let index = 0; index < count; index += 1) {
    const current = points[index]!
    const previous = points[(index - 1 + count) % count]!
    const next = points[(index + 1) % count]!
    const prevDir = unit(previous, current)
    const nextDir = unit(current, next)
    const prevNormal = { x: -prevDir.y, y: prevDir.x }
    const nextNormal = { x: -nextDir.y, y: nextDir.x }
    const prevPoint = {
      x: current.x + prevNormal.x * delta,
      y: current.y + prevNormal.y * delta,
    }
    const nextPoint = {
      x: current.x + nextNormal.x * delta,
      y: current.y + nextNormal.y * delta,
    }
    const intersection = lineIntersection(prevPoint, prevDir, nextPoint, nextDir)
    const candidate =
      intersection &&
      Math.hypot(intersection.x - current.x, intersection.y - current.y) <= Math.abs(delta) * 6
        ? intersection
        : { x: (prevPoint.x + nextPoint.x) / 2, y: (prevPoint.y + nextPoint.y) / 2 }
    result.push({ x: candidate.x, y: candidate.y })
  }
  const rounded = normalizeRing(result)
  const area = polygonArea(rounded)
  const turnedInsideOut = signedArea(rounded) <= 0
  const erodes = delta > 0
  // 逐点核验“确实移到了 delta 等距线内侧”：防止偏移量超过半宽时把房间翻出去
  const distanceOk =
    rounded.length >= 3 &&
    rounded.every((point) => {
      let nearest = Number.POSITIVE_INFINITY
      for (let index = 0; index < source.length; index += 1) {
        nearest = Math.min(
          nearest,
          distancePointToSegment(point, source[index]!, source[(index + 1) % source.length]!),
        )
      }
      return nearest >= Math.abs(delta) * 0.99
    }) &&
    (erodes
      ? rounded.every((point) => pointInPolygon(point, source))
      : source.every((point) => pointInPolygon(point, rounded)))
  const ok =
    rounded.length >= 3 &&
    !turnedInsideOut &&
    area > 1 &&
    !polygonSelfIntersects(rounded) &&
    distanceOk &&
    (erodes ? area < polygonArea(source) : area > polygonArea(source))
  return { ring: ok ? rounded : source, ok }
}

export interface UsableRings {
  innerOutline: Ring
  innerHoles: Ring[]
  ok: boolean
  /** 墙厚是否把房间挤没了 */
  degenerate: boolean
}

/** 墙厚净空：外环内偏、洞外扩。 */
export function usableRings(
  outer: Ring,
  holes: Ring[],
  wallThickness: number,
): UsableRings {
  const thickness = Math.max(0, wallThickness)
  if (thickness < 1) {
    return { innerOutline: outer, innerHoles: holes, ok: true, degenerate: false }
  }
  const inner = offsetRing(outer, thickness)
  const innerHoles = holes.map((hole) => offsetRing(hole, -thickness))
  const netAreaValue =
    polygonArea(inner.ok ? inner.ring : outer) -
    innerHoles.reduce((sum, hole) => sum + polygonArea(hole.ring), 0)
  const degenerate = !inner.ok || netAreaValue <= 1
  return {
    innerOutline: degenerate ? outer : inner.ring,
    innerHoles: degenerate ? holes : innerHoles.map((hole) => hole.ring),
    ok: inner.ok && innerHoles.every((hole) => hole.ok),
    degenerate,
  }
}

/** 外轮廓积（扣洞，不扣墙厚）。 */
export function grossArea(outer: Ring, holes: Ring[]): number {
  return Math.max(0, polygonArea(outer) - holes.reduce((sum, hole) => sum + polygonArea(hole), 0))
}

/** 净使用面积（扣墙厚）。 */
export function netArea(outer: Ring, holes: Ring[], wallThickness: number): number {
  const usable = usableRings(outer, holes, wallThickness)
  return Math.max(
    0,
    polygonArea(usable.innerOutline) -
      usable.innerHoles.reduce((sum, hole) => sum + polygonArea(hole), 0),
  )
}
