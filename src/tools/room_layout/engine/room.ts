/**
 * 房间几何：任意多边形、水平扫描跨度、障碍物。
 *
 * 行带使用「整条行带内保守可用跨度」：取带内所有临界 y（多边形顶点、
 * 障碍物边）求 span 交集，保证自动放置的设备不会跨出凹口/斜边。
 */
import type { LayoutDoc, BBox, Issue } from '../model/types'
import type { Point, Rect } from '../types'
import {
  bboxOfPoints,
  polygonArea,
  polygonSelfIntersects,
  rectInsidePolygon,
} from '../model/geom'

export interface Interval {
  x1: number
  x2: number
}

export interface RoomModel {
  outline: Point[]
  area: number
  bbox: BBox
  columns: Rect[]
  keepouts: Rect[]
  obstacles: Rect[]
  issues: Issue[]
}

export function spansAtY(polygon: Point[], y: number): Interval[] {
  const xs: number[] = []
  for (let index = 0; index < polygon.length; index += 1) {
    const start = polygon[index]!
    const end = polygon[(index + 1) % polygon.length]!
    if (start.y > y === end.y > y) continue
    const dy = end.y - start.y
    if (Math.abs(dy) < 1e-9) continue
    xs.push(start.x + ((y - start.y) * (end.x - start.x)) / dy)
  }
  xs.sort((a, b) => a - b)
  const intervals: Interval[] = []
  for (let index = 0; index + 1 < xs.length; index += 2) {
    const x1 = xs[index]!
    const x2 = xs[index + 1]!
    if (x2 - x1 > 1) intervals.push({ x1, x2 })
  }
  return intervals
}

function rectIntervalAt(rect: Rect, y: number): Interval | null {
  if (y < rect.y || y > rect.y + rect.h) return null
  return { x1: rect.x, x2: rect.x + rect.w }
}

export function subtractIntervals(intervals: Interval[], blocks: Interval[]): Interval[] {
  let result = intervals.map((interval) => ({ ...interval }))
  for (const block of blocks) {
    const next: Interval[] = []
    for (const interval of result) {
      if (block.x2 <= interval.x1 || block.x1 >= interval.x2) {
        next.push(interval)
        continue
      }
      if (block.x1 > interval.x1) next.push({ x1: interval.x1, x2: block.x1 })
      if (block.x2 < interval.x2) next.push({ x1: block.x2, x2: interval.x2 })
    }
    result = next
  }
  return result.filter((interval) => interval.x2 - interval.x1 > 1)
}

function intersectIntervalLists(lists: Interval[][]): Interval[] {
  if (lists.length === 0) return []
  let result = lists[0]!.map((interval) => ({ ...interval }))
  for (let index = 1; index < lists.length; index += 1) {
    const next: Interval[] = []
    for (const current of result) {
      for (const candidate of lists[index]!) {
        const x1 = Math.max(current.x1, candidate.x1)
        const x2 = Math.min(current.x2, candidate.x2)
        if (x2 - x1 > 1) next.push({ x1, x2 })
      }
    }
    result = next
    if (result.length === 0) return []
  }
  return result.sort((a, b) => a.x1 - b.x1)
}

/**
 * 行带 [y0, y1] 内的保守可用跨度。
 *
 * 只在多边形顶点/障碍物边所在 y 取样；对线性边而言，跨度端点在这些临界
 * 位置之间线性变化，取交集即可保证整条行带都在室内。
 */
export function freeSpansForBand(
  polygon: Point[],
  y0: number,
  y1: number,
  obstacles: Rect[] = [],
): Interval[] {
  const top = Math.min(y0, y1)
  const bottom = Math.max(y0, y1)
  if (bottom - top < 1) return []
  const samples = new Set<number>([top, bottom])
  for (const point of polygon) {
    if (point.y > top && point.y < bottom) samples.add(point.y)
  }
  for (const obstacle of obstacles) {
    if (obstacle.y > top && obstacle.y < bottom) samples.add(obstacle.y)
    if (obstacle.y + obstacle.h > top && obstacle.y + obstacle.h < bottom) {
      samples.add(obstacle.y + obstacle.h)
    }
  }

  const lists: Interval[][] = []
  for (const y of samples) {
    const spans = spansAtY(polygon, y)
    const blocks: Interval[] = []
    for (const obstacle of obstacles) {
      const block = rectIntervalAt(obstacle, y)
      if (block) blocks.push(block)
    }
    lists.push(subtractIntervals(spans, blocks))
  }
  return intersectIntervalLists(lists)
}

export function buildRoom(doc: LayoutDoc): RoomModel {
  const outline = doc.room.outline
  const area = polygonArea(outline)
  const bbox = bboxOfPoints(outline)
  const issues: Issue[] = []
  if (outline.length < 3) {
    issues.push({
      id: 'room-invalid-outline',
      stage: 'room',
      severity: 'error',
      message: '房间轮廓少于 3 个点，已按默认矩形继续。',
      elementIds: [],
    })
  } else if (polygonSelfIntersects(outline)) {
    issues.push({
      id: 'room-self-intersect',
      stage: 'room',
      severity: 'error',
      message: '房间轮廓自交，自动布置可能不可靠；请调整顶点。',
      elementIds: [],
    })
  }
  if (area < 1_000_000) {
    issues.push({
      id: 'room-small',
      stage: 'room',
      severity: 'warning',
      message: `房间面积 ${(area / 1e6).toFixed(1)} m²，可能放不下目标设备。`,
      elementIds: [],
    })
  }

  const columns = doc.items
    .filter((item) => item.kind === 'column')
    .map((item) => ({ ...item.rect }))
  const keepouts = doc.items
    .filter((item) => item.kind === 'keepout')
    .map((item) => ({ ...item.rect }))

  return {
    outline,
    area,
    bbox,
    columns,
    keepouts,
    obstacles: [...columns, ...keepouts],
    issues,
  }
}

export function rectInsideRoom(rect: Rect, room: RoomModel): boolean {
  return rectInsidePolygon(rect, room.outline)
}

export function outlinePoint(room: RoomModel, point: Point): Point {
  return {
    x: Math.min(Math.max(point.x, room.bbox.minX), room.bbox.maxX),
    y: Math.min(Math.max(point.y, room.bbox.minY), room.bbox.maxY),
  }
}
