/**
 * 吸附引擎：把光标原始世界坐标吸到最近的候选点。
 *
 * 优先级（越靠前越优先）：
 *   辅助线端点/交点 > 房间顶点 > 图元角点/端点 > 垂足/中点 > 边最近点 > 网格
 * 同一优先级取距离最近；距离超过半径则不吸附。
 */
import type { Point, Rect } from '../types'
import { polygonOfRect } from './geom'
import type { GuideItem } from './types'

export type SnapKind =
  | 'guide-end'
  | 'vertex'
  | 'item-corner'
  | 'midpoint'
  | 'edge'
  | 'grid'

const PRIORITY: SnapKind[] = [
  'guide-end',
  'vertex',
  'item-corner',
  'midpoint',
  'edge',
  'grid',
]

export interface SnapCandidate {
  point: Point
  kind: SnapKind
  distance: number
}

export interface SnapContext {
  outline: Point[]
  holes?: Point[][]
  /** 图元矩形（柱/禁布/设备/楼梯） */
  rects?: Array<{ rect: Rect; rotation?: number }>
  /** 门窗等点状图元 */
  points?: Point[]
  guides?: GuideItem[]
}

export interface SnapResult {
  point: Point
  kind: SnapKind | null
  snapped: boolean
}

export interface SnapOptions {
  enabled: boolean
  /** 吸附半径（mm） */
  radius: number
  /** 网格步长（mm） */
  gridStep: number
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function closestOnSegment(point: Point, start: Point, end: Point): Point {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared < 1e-9) return { x: start.x, y: start.y }
  const t = Math.min(
    1,
    Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
  )
  return { x: start.x + t * dx, y: start.y + t * dy }
}

function addRingCandidates(
  candidates: SnapCandidate[],
  ring: Point[],
  raw: Point,
  kind: SnapKind,
): void {
  if (ring.length < 2) return
  for (let index = 0; index < ring.length; index += 1) {
    const start = ring[index]!
    const end = ring[(index + 1) % ring.length]!
    const onEdge = closestOnSegment(raw, start, end)
    candidates.push({
      point: onEdge,
      kind: 'edge',
      distance: Math.hypot(onEdge.x - raw.x, onEdge.y - raw.y),
    })
    const mid = midpoint(start, end)
    candidates.push({
      point: mid,
      kind,
      distance: Math.hypot(mid.x - raw.x, mid.y - raw.y),
    })
  }
}

export function buildSnapCandidates(
  context: SnapContext,
  raw: Point,
  gridStep: number,
): SnapCandidate[] {
  const candidates: SnapCandidate[] = []

  for (const guide of context.guides ?? []) {
    const [start, end] = guide.points
    for (const point of [start, end]) {
      candidates.push({
        point: { ...point },
        kind: 'guide-end',
        distance: Math.hypot(point.x - raw.x, point.y - raw.y),
      })
    }
    const onLine = closestOnSegment(raw, start, end)
    candidates.push({
      point: onLine,
      kind: 'guide-end',
      distance: Math.hypot(onLine.x - raw.x, onLine.y - raw.y),
    })
  }

  const rings = [context.outline, ...(context.holes ?? [])]
  for (const ring of rings) {
    for (const vertex of ring) {
      candidates.push({
        point: { ...vertex },
        kind: 'vertex',
        distance: Math.hypot(vertex.x - raw.x, vertex.y - raw.y),
      })
    }
    addRingCandidates(candidates, ring, raw, 'midpoint')
  }

  for (const item of context.rects ?? []) {
    for (const corner of polygonOfRect(item.rect, item.rotation ?? 0)) {
      candidates.push({
        point: corner,
        kind: 'item-corner',
        distance: Math.hypot(corner.x - raw.x, corner.y - raw.y),
      })
    }
  }

  for (const point of context.points ?? []) {
    candidates.push({
      point: { ...point },
      kind: 'item-corner',
      distance: Math.hypot(point.x - raw.x, point.y - raw.y),
    })
  }

  if (gridStep > 0) {
    const gridPoint = {
      x: Math.round(raw.x / gridStep) * gridStep,
      y: Math.round(raw.y / gridStep) * gridStep,
    }
    candidates.push({
      point: gridPoint,
      kind: 'grid',
      distance: Math.hypot(gridPoint.x - raw.x, gridPoint.y - raw.y),
    })
  }

  return candidates
}

/** 取优先级最高且在半径内的候选；没有则返回原坐标。 */
export function snapPoint(
  context: SnapContext,
  raw: Point,
  options: SnapOptions,
): SnapResult {
  if (!options.enabled) return { point: { ...raw }, kind: null, snapped: false }
  const candidates = buildSnapCandidates(context, raw, options.gridStep).filter(
    (candidate) => candidate.distance <= options.radius,
  )
  if (candidates.length === 0) return { point: { ...raw }, kind: null, snapped: false }
  candidates.sort((a, b) => {
    const priority = PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind)
    if (priority !== 0) return priority
    return a.distance - b.distance
  })
  const best = candidates[0]!
  return { point: { ...best.point }, kind: best.kind, snapped: true }
}
