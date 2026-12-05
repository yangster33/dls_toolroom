/**
 * 墙边拖拽：边平移、相邻边只延伸/缩短。
 *
 * 语义（对应 plan §5）：
 * - 被拖的边保持自身方向不变，沿法向平移 `distance`；
 * - 相邻两条边**角度不变**：它们的端点沿各自所在直线滑动，所以相邻边只是变长
 *   或变短，不会跟着转；
 * - 几何上就是「原边的平移线」与「相邻边所在直线」求交得到两个新端点。
 *
 * 退化一律返回 `ok:false`，由画布 toast 提示、不修改文档：
 * - 相邻边与原边平行（交点不唯一）；
 * - 新边长或相邻边长小于下限；
 * - 结果自交，或面积正负翻转（房间被拖穿）。
 */
import { polygonSelfIntersects, signedArea } from './geom'
import type { Point } from '../types'

export interface StretchEdgeOptions {
  /** 允许的最短边（mm） */
  minEdgeLength?: number
}

export interface StretchEdgeResult {
  ok: boolean
  outline: Point[]
  /** 期望位移（mm，沿边法向） */
  distance: number
  reason?: string
}

const EPS = 1e-6
const DEFAULT_MIN_EDGE = 300

export interface EdgeFrame {
  start: Point
  end: Point
  /** 沿边单位方向 */
  dir: Point
  /** 左法向 */
  normal: Point
  length: number
}

export function edgeFrame(outline: Point[], index: number): EdgeFrame | null {
  if (outline.length < 3) return null
  const count = outline.length
  const start = outline[((index % count) + count) % count]!
  const end = outline[(index + 1) % count]!
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  if (length < EPS) return null
  const dir = { x: dx / length, y: dy / length }
  return { start, end, dir, normal: { x: -dir.y, y: dir.x }, length }
}

/** 两条参数直线的交点；平行（含零方向）返回 null。 */
export function lineIntersection(p1: Point, d1: Point, p2: Point, d2: Point): Point | null {
  const cross = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(cross) < EPS) return null
  const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / cross
  return { x: p1.x + t * d1.x, y: p1.y + t * d1.y }
}

function unitTowards(from: Point, to: Point): Point | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (length < EPS) return null
  return { x: dx / length, y: dy / length }
}

export function stretchEdge(
  outline: Point[],
  index: number,
  distance: number,
  options: StretchEdgeOptions = {},
): StretchEdgeResult {
  const count = outline.length
  const unchanged: StretchEdgeResult = {
    ok: false,
    outline: outline.map((point) => ({ ...point })),
    distance,
  }
  if (count < 3) return { ...unchanged, reason: '房间至少 3 个顶点' }
  if (!Number.isFinite(distance) || Math.abs(distance) < EPS) {
    return { ...unchanged, reason: '位移过小' }
  }

  const minEdge = options.minEdgeLength ?? DEFAULT_MIN_EDGE
  const normalized = ((index % count) + count) % count
  const frame = edgeFrame(outline, normalized)
  if (!frame) return { ...unchanged, reason: '这条边长度为 0，拖不动' }

  const prev = outline[(normalized - 1 + count) % count]!
  const next = outline[(normalized + 2) % count]!
  const delta = { x: frame.normal.x * distance, y: frame.normal.y * distance }

  const prevDir = unitTowards(prev, frame.start)
  const nextDir = unitTowards(frame.end, next)
  if (!prevDir || !nextDir) return { ...unchanged, reason: '相邻边退化（端点重合）' }

  const offsetStart = { x: frame.start.x + delta.x, y: frame.start.y + delta.y }
  const offsetEnd = { x: frame.end.x + delta.x, y: frame.end.y + delta.y }

  const newStart = lineIntersection(prev, prevDir, offsetStart, frame.dir)
  const newEnd = lineIntersection(frame.end, nextDir, offsetEnd, frame.dir)
  if (!newStart || !newEnd) {
    return { ...unchanged, reason: '相邻边与这条边平行，只能整段平移' }
  }

  const nextOutline = outline.map((point) => ({ ...point }))
  nextOutline[normalized] = newStart
  nextOutline[(normalized + 1) % count] = newEnd

  // 边长下限：被拖边与两条相邻边都要留得住
  const edgeChecks: Array<[Point, Point]> = [
    [newStart, newEnd],
    [prev, newStart],
    [newEnd, next],
  ]
  for (const [a, b] of edgeChecks) {
    if (Math.hypot(b.x - a.x, b.y - a.y) < minEdge) {
      return { ...unchanged, reason: `边太短（下限 ${minEdge} mm）` }
    }
  }

  if (polygonSelfIntersects(nextOutline)) {
    return { ...unchanged, reason: '拖到这里会让墙体自交' }
  }
  const beforeArea = signedArea(outline)
  const afterArea = signedArea(nextOutline)
  if (beforeArea !== 0 && afterArea !== 0 && Math.sign(beforeArea) !== Math.sign(afterArea)) {
    return { ...unchanged, reason: '拖到这里会把房间翻面' }
  }

  return { ok: true, outline: nextOutline, distance }
}

/**
 * 光标位置 → 边法向位移。
 * 把光标在原边法向上做投影，得到"这条边该移动多少"。
 */
export function distanceAlongNormal(outline: Point[], index: number, cursor: Point): number {
  const frame = edgeFrame(outline, index)
  if (!frame) return 0
  return (cursor.x - frame.start.x) * frame.normal.x + (cursor.y - frame.start.y) * frame.normal.y
}
