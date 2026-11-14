/**
 * 房间几何：任意多边形、水平扫描跨度、障碍物。
 *
 * 行带使用「整条行带内保守可用跨度」：取带内所有临界 y（多边形顶点、
 * 障碍物边）求 span 交集，保证自动放置的设备不会跨出凹口/斜边。
 */
import type { LayoutDoc, BBox, ColumnItem, Issue, KeepoutItem } from '../model/types'
import type { Point, Rect } from '../types'
import {
  activeLevel,
  itemLevelId,
  levelHoles,
  nearestWallEdge,
  openingsOnLevel,
} from '../model/levels'
import {
  grossArea,
  ringInsideRing,
  ringsOverlap,
  usableRings,
} from '../model/polygons'
import {
  bboxOfPoints,
  orientedRectInsidePolygon,
  pointInPolygon,
  polygonOfRect,
  polygonSelfIntersects,
  rectInsidePolygon,
  segmentsIntersect,
} from '../model/geom'
export interface Interval {
  x1: number
  x2: number
}

export interface RoomModel {
  levelId: string
  /** 净空外环：布置与越界判定用 */
  outline: Point[]
  /** 结构外环：渲染与面积用 */
  outerOutline: Point[]
  /** 净空洞环：设备禁入 */
  holes: Point[][]
  /** 结构洞环 */
  outerHoles: Point[][]
  /** 建筑口径面积（外轮廓 − 洞） */
  area: number
  /** 净使用面积（扣墙厚） */
  netArea: number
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

export function buildRoom(doc: LayoutDoc, levelId?: string): RoomModel {
  const level = activeLevel(doc, levelId)
  const outerOutline = level.outline
  const outerHoles = levelHoles(level)
  const usable = usableRings(outerOutline, outerHoles, level.wallThickness)
  const outline = usable.innerOutline
  const holes = usable.innerHoles
  const area = grossArea(outerOutline, outerHoles)
  const netArea = grossArea(outline, holes)
  const bbox = bboxOfPoints(outerOutline)
  const issues: Issue[] = []
  if (outerOutline.length < 3) {
    issues.push({
      id: 'room-invalid-outline',
      stage: 'room',
      severity: 'error',
      message: `${level.name} 轮廓少于 3 个点，已按默认矩形继续。`,
      elementIds: [],
    })
  } else if (polygonSelfIntersects(outerOutline)) {
    issues.push({
      id: 'room-self-intersect',
      stage: 'room',
      severity: 'error',
      message: `${level.name} 房间轮廓自交，自动布置可能不可靠；请调整顶点。`,
      elementIds: [],
    })
  }
  if (usable.degenerate) {
    issues.push({
      id: 'room-wall-too-thick',
      stage: 'room',
      severity: 'warning',
      message: `${level.name} 墙厚 ${level.wallThickness} mm 把房间挤没了，已按不扣墙厚继续。`,
      elementIds: [],
    })
  }
  if (netArea < 1_000_000) {
    issues.push({
      id: 'room-small',
      stage: 'room',
      severity: 'warning',
      message: `${level.name} 净面积 ${(netArea / 1e6).toFixed(1)} m²，可能放不下目标设备。`,
      elementIds: [],
    })
  }
  outerHoles.forEach((hole, index) => {
    if (hole.length < 3) {
      issues.push({
        id: `room-hole-invalid-${index}`,
        stage: 'room',
        severity: 'error',
        message: `${level.name} 第 ${index + 1} 个洞不足 3 点。`,
        elementIds: [],
      })
      return
    }
    if (polygonSelfIntersects(hole) || !ringInsideRing(hole, outerOutline)) {
      issues.push({
        id: `room-hole-outside-${index}`,
        stage: 'room',
        severity: 'error',
        message: `${level.name} 第 ${index + 1} 个洞不在房间内或自交。`,
        elementIds: [],
      })
    }
  })
  for (let first = 0; first < outerHoles.length; first += 1) {
    for (let second = first + 1; second < outerHoles.length; second += 1) {
      if (ringsOverlap(outerHoles[first]!, outerHoles[second]!)) {
        issues.push({
          id: `room-hole-overlap-${first}-${second}`,
          stage: 'room',
          severity: 'error',
          message: `${level.name} 第 ${first + 1}、${second + 1} 个洞相交。`,
          elementIds: [],
        })
      }
    }
  }

  const columns = doc.items
    .filter(
      (item): item is ColumnItem =>
        item.kind === 'column' && itemLevelId(doc, item) === level.id,
    )
    .map((item) => ({ ...item.rect }))
  const keepouts = doc.items
    .filter(
      (item): item is KeepoutItem =>
        item.kind === 'keepout' && itemLevelId(doc, item) === level.id,
    )
    .map((item) => ({ ...item.rect }))
  const holeObstacles = holes.map((hole) => {
    const box = bboxOfPoints(hole)
    return { x: box.minX, y: box.minY, w: box.width, h: box.height }
  })

  issues.push(...stairIssues(doc), ...openingIssues(doc, level.id))

  return {
    levelId: level.id,
    outline,
    outerOutline,
    holes,
    outerHoles,
    area,
    netArea,
    bbox,
    columns,
    keepouts,
    obstacles: [...columns, ...keepouts, ...holeObstacles],
    issues,
  }
}

/** 矩形是否落在净空区域内（在净空外环内且不压洞）。 */
export function rectInRoom(rect: Rect, angle: number, room: RoomModel): boolean {
  if (!orientedRectInsidePolygon(rect, angle, room.outline)) return false
  return rectOutsideHoles(rect, angle, room.holes)
}

function polygonsIntersect(a: Point[], b: Point[]): boolean {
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

function rectOutsideHoles(rect: Rect, angle: number, holes: Point[][]): boolean {
  if (!holes.length) return true
  const polygon = polygonOfRect(rect, angle)
  return holes.every((hole) => !polygonsIntersect(polygon, hole))
}

function stairIssues(doc: LayoutDoc): Issue[] {
  const issues: Issue[] = []
  const levelIds = new Set(doc.levels.map((level) => level.id))
  for (const stair of doc.stairs) {
    if (!levelIds.has(stair.fromLevelId) || !levelIds.has(stair.toLevelId)) {
      issues.push({
        id: `stair-level-missing-${stair.id}`,
        stage: 'room',
        severity: 'error',
        message: `楼梯 ${stair.label} 的起止楼层不存在，请重新指定。`,
        elementIds: [stair.id],
      })
      continue
    }
    if (stair.fromLevelId === stair.toLevelId) {
      issues.push({
        id: `stair-same-level-${stair.id}`,
        stage: 'room',
        severity: 'warning',
        message: `楼梯 ${stair.label} 的起止楼层相同，不会形成层间连通。`,
        elementIds: [stair.id],
      })
    }
  }
  if (doc.stairs.length > 0 && doc.levels.length < 2) {
    issues.push({
      id: 'stair-single-level',
      stage: 'room',
      severity: 'warning',
      message: '单层房间里的楼梯只是符号，不会连接楼层。',
      elementIds: doc.stairs.map((stair) => stair.id),
    })
  }
  return issues
}

function openingIssues(doc: LayoutDoc, levelId: string): Issue[] {
  const level = activeLevel(doc, levelId)
  const openings = openingsOnLevel(doc, level.id)
  const issues: Issue[] = []
  if (openings.length === 0) {
    issues.push({
      id: 'room-no-opening',
      stage: 'room',
      severity: 'warning',
      message: `${level.name} 还没有门/窗/外墙洞，出图时建议补上。`,
      elementIds: [],
    })
  }
  for (const opening of openings) {
    const edge = nearestWallEdge(level.outline, opening.point)
    if (!edge || edge.distance > 300) {
      issues.push({
        id: `opening-off-wall-${opening.id}`,
        stage: 'room',
        severity: 'warning',
        message: `${opening.label} 不在墙上，请重新贴墙放置。`,
        elementIds: [opening.id],
      })
    }
  }
  return issues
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
