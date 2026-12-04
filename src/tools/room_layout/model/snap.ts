/**
 * 吸附引擎：把光标原始世界坐标吸到最近的候选点。
 *
 * 优先级（越靠前越优先）：
 *   辅助线端点/交点 > 房间顶点 > 图元边/中线 > 图元角点/端点 > 垂足/中点 > 边最近点 > 网格
 * 同一优先级取距离最近；距离超过半径则不吸附。
 *
 * 两套入口：
 * - {@link snapPoint}：整点竞争（老行为，绘制轮廓/单点定位用）；
 * - {@link snapAxes}：逐轴独立（拖动/放置用，X/Y 可分别对齐不同对象的边与中线，网格降级为逐轴兜底）。
 */
import type { Point, Rect } from '../types'
import { bboxOfPoints, polygonOfRect } from './geom'
import type { GuideItem } from './types'

export type SnapKind =
  | 'guide-end'
  | 'vertex'
  | 'item-corner'
  | 'midpoint'
  | 'edge'
  | 'grid'
  /** 其他对象的竖边线（对齐用，逐轴命中） */
  | 'edge-line'
  /** 其他对象的中线（对齐用，逐轴命中） */
  | 'center-line'

const PRIORITY: SnapKind[] = [
  'guide-end',
  'vertex',
  'edge-line',
  'center-line',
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

/* ------------------------------------------------------------------ *
 * 逐轴吸附（smart guides）
 *
 * 与 `snapPoint`（整点竞争）的区别：X 与 Y 各自独立选最近的对齐线，互不牵制——
 * 可以同时"X 对齐 A 柜的左边、Y 对齐 B 墙的中线"；某个轴没有命中时才回退到网格。
 * 这也解释了为什么网格不会"抢走"顶点吸附：它只在该轴没有对齐线时兜底。
 * ------------------------------------------------------------------ */

export interface AxisHit {
  /** 吸附后的坐标值（mm） */
  value: number
  kind: SnapKind | null
  /** 命中的对齐线坐标（mm）；用于画贯穿画布的参考线 */
  line: number | null
  snapped: boolean
}

export interface AxisSnapResult {
  point: Point
  x: AxisHit
  y: AxisHit
}

interface LineCandidate {
  /** 该轴上的坐标值 */
  value: number
  kind: SnapKind
}

/** 收集两个轴各自的对齐线候选（不做距离过滤，过滤在逐轴取最近时做）。 */
export function collectAxisLines(context: SnapContext): { x: LineCandidate[]; y: LineCandidate[] } {
  const xs: LineCandidate[] = []
  const ys: LineCandidate[] = []
  const pushX = (value: number, kind: SnapKind) => {
    if (Number.isFinite(value)) xs.push({ value, kind })
  }
  const pushY = (value: number, kind: SnapKind) => {
    if (Number.isFinite(value)) ys.push({ value, kind })
  }

  for (const guide of context.guides ?? []) {
    const [start, end] = guide.points
    const vertical = Math.abs(start.x - end.x) < 1e-6
    const horizontal = Math.abs(start.y - end.y) < 1e-6
    if (vertical) pushX(start.x, 'guide-end')
    if (horizontal) pushY(start.y, 'guide-end')
    // 斜辅助线：端点仍可作为点吸附的目标（两个轴都取端点值）
    if (!vertical) {
      pushX(start.x, 'guide-end')
      pushX(end.x, 'guide-end')
    }
    if (!horizontal) {
      pushY(start.y, 'guide-end')
      pushY(end.y, 'guide-end')
    }
  }

  for (const ring of [context.outline, ...(context.holes ?? [])]) {
    for (let index = 0; index < ring.length; index += 1) {
      const start = ring[index]!
      const end = ring[(index + 1) % ring.length]!
      pushX(start.x, 'vertex')
      pushY(start.y, 'vertex')
      // 水平/垂直墙段本身就提供一条贯穿的对齐线
      if (Math.abs(start.x - end.x) < 1e-6) pushX(start.x, 'edge-line')
      if (Math.abs(start.y - end.y) < 1e-6) pushY(start.y, 'edge-line')
      pushX((start.x + end.x) / 2, 'midpoint')
      pushY((start.y + end.y) / 2, 'midpoint')
    }
  }

  for (const item of context.rects ?? []) {
    const box = bboxOfPoints(polygonOfRect(item.rect, item.rotation ?? 0))
    pushX(box.minX, 'edge-line')
    pushX(box.maxX, 'edge-line')
    pushX((box.minX + box.maxX) / 2, 'center-line')
    pushY(box.minY, 'edge-line')
    pushY(box.maxY, 'edge-line')
    pushY((box.minY + box.maxY) / 2, 'center-line')
  }

  for (const point of context.points ?? []) {
    pushX(point.x, 'item-corner')
    pushY(point.y, 'item-corner')
  }

  return { x: xs, y: ys }
}

function pickAxis(
  raw: number,
  candidates: LineCandidate[],
  radius: number,
  gridStep: number,
): AxisHit {
  let best: { value: number; kind: SnapKind; distance: number } | null = null
  for (const candidate of candidates) {
    const distance = Math.abs(candidate.value - raw)
    if (distance > radius) continue
    const better =
      !best ||
      PRIORITY.indexOf(candidate.kind) < PRIORITY.indexOf(best.kind) ||
      (PRIORITY.indexOf(candidate.kind) === PRIORITY.indexOf(best.kind) &&
        distance < best.distance)
    if (better) best = { value: candidate.value, kind: candidate.kind, distance }
  }
  if (best) {
    return { value: best.value, kind: best.kind, line: best.value, snapped: true }
  }
  if (gridStep > 0) {
    const value = Math.round(raw / gridStep) * gridStep
    return { value, kind: 'grid', line: null, snapped: true }
  }
  return { value: raw, kind: null, line: null, snapped: false }
}

/**
 * 逐轴吸附：X / Y 各自取最近的对齐线，未命中则回退网格。
 * 关闭时原样返回（保留到 1 位小数的原始坐标）。
 */
export function snapAxes(
  context: SnapContext,
  raw: Point,
  options: SnapOptions,
): AxisSnapResult {
  if (!options.enabled) {
    const point = { x: raw.x, y: raw.y }
    const none: AxisHit = { value: 0, kind: null, line: null, snapped: false }
    return { point, x: { ...none, value: raw.x }, y: { ...none, value: raw.y } }
  }
  const lines = collectAxisLines(context)
  const x = pickAxis(raw.x, lines.x, options.radius, options.gridStep)
  const y = pickAxis(raw.y, lines.y, options.radius, options.gridStep)
  return { point: { x: x.value, y: y.value }, x, y }
}
