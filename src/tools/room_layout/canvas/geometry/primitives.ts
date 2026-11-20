import type { PowerFamily } from '../../model/types'
import type { Point, Rect } from '../../types'
import { equipmentFill } from '../../ui/equipmentColors'

export function pointsAttr(points: Point[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(' ')
}

export function formatMm(value: number): string {
  return `${Math.round(value)} mm`
}

export function formatLength(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(2)} m`
  return `${Math.round(value)} mm`
}

export function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

export function closestOnRect(rect: Rect, point: Point): Point {
  return {
    x: Math.min(Math.max(point.x, rect.x), rect.x + rect.w),
    y: Math.min(Math.max(point.y, rect.y), rect.y + rect.h),
  }
}

export function gapBetween(a: Rect, b: Rect): { gap: number; from: Point; to: Point } | null {
  const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  if (overlapY > 0) {
    const y = Math.max(a.y, b.y) + overlapY / 2
    if (b.x >= a.x + a.w)
      return { gap: b.x - (a.x + a.w), from: { x: a.x + a.w, y }, to: { x: b.x, y } }
    if (a.x >= b.x + b.w)
      return { gap: a.x - (b.x + b.w), from: { x: b.x + b.w, y }, to: { x: a.x, y } }
  }
  if (overlapX > 0) {
    const x = Math.max(a.x, b.x) + overlapX / 2
    if (b.y >= a.y + a.h)
      return { gap: b.y - (a.y + a.h), from: { x, y: a.y + a.h }, to: { x, y: b.y } }
    if (a.y >= b.y + b.h)
      return { gap: a.y - (b.y + b.h), from: { x, y: b.y + b.h }, to: { x, y: a.y } }
  }
  return null
}

export function polygonPath(rings: Point[][]): string {
  return rings
    .filter((ring) => ring.length >= 3)
    .map((ring) => `M${ring.map((point) => `${point.x} ${point.y}`).join(' L')} Z`)
    .join(' ')
}

export function legendKeyOf(item: { kind: string; props?: { family?: string } }): string {
  if (item.kind === 'power') return item.props?.family ?? 'rectifier'
  return item.kind
}

const CABLE_COLORS: Record<string, string> = {
  power: '#f59e0b',
  signal: '#38bdf8',
  ground: '#22c55e',
}

export function equipmentColor(kind: string, family?: string): string {
  return equipmentFill(kind, family as PowerFamily | undefined)
}

export function cableColor(kind: string): string {
  return CABLE_COLORS[kind] ?? '#64748b'
}

export function centerOf(rect: Rect): Point {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
}

export function poseTransform(angle: number, origin: Point): string | undefined {
  if (Math.abs(angle) < 1e-6) return undefined
  return `rotate(${angle} ${origin.x} ${origin.y})`
}

export function normalizeRect(start: Point, end: Point): Rect {
  return {
    x: Math.round(Math.min(start.x, end.x)),
    y: Math.round(Math.min(start.y, end.y)),
    w: Math.round(Math.abs(end.x - start.x)),
    h: Math.round(Math.abs(end.y - start.y)),
  }
}
