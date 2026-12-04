/**
 * 行带提案：手工行带优先，自动行带按房间跨度从房间顶部向下排。
 *
 * 行带是机柜的容器；槽位按 cabinetW 切分。此阶段只决定几何和槽位，
 * 是否占用由 cabinets 阶段处理。
 */
import type { LayoutDoc, Issue, SceneRow, SceneSlot } from '../model/types'
import type { Point, Rect } from '../types'
import { nextRowLabel } from '../model/doc'
import { rowDepthOf } from '../model/cabinetSpec'
import {
  bboxOfPoints,
  orientedRectInsidePolygon,
  pointInOrientedRect,
  polygonOfRect,
  polygonsOverlap,
  rowAABB,
  rowRect,
} from '../model/geom'
import type { RoomModel } from './room'
import { freeSpansForBand } from './room'

export interface RowBuild {
  rows: SceneRow[]
  issues: Issue[]
}

function slotRect(row: { x: number; y: number }, index: number, width: number, depth: number): Rect {
  return { x: row.x + index * width, y: row.y, w: width, h: depth }
}

export function makeSlots(
  row: Omit<SceneRow, 'slots'>,
  doc: LayoutDoc,
  room: RoomModel,
  extraObstacles: Rect[],
): SceneSlot[] {
  const slots: SceneSlot[] = []
  const count = Math.max(0, Math.floor(row.length / doc.rules.cabinetW))
  const origin = { x: row.x, y: row.y }
  for (let index = 0; index < count; index += 1) {
    const rect = slotRect(row, index, doc.rules.cabinetW, row.depth)
    const polygon = polygonOfRect(rect, row.angle, origin)
    const center = {
      x: (polygon[0]!.x + polygon[2]!.x) / 2,
      y: (polygon[0]!.y + polygon[2]!.y) / 2,
    }
    const blocked =
      !orientedRectInsidePolygon(rect, row.angle, room.outline, origin) ||
      extraObstacles.some((obstacle) =>
        polygonsOverlap(polygon, polygonOfRect(obstacle, 0)),
      )
    slots.push({
      key: `${row.id}-slot-${index}`,
      index,
      rect,
      center,
      polygon,
      state: blocked ? 'blocked' : 'free',
    })
  }
  return slots
}

function collectManualObstacles(
  doc: LayoutDoc,
  room: RoomModel,
): { rowObstacles: Rect[]; equipmentObstacles: Rect[] } {
  const equipmentObstacles: Rect[] = []
  const rowObstacles: Rect[] = [...room.obstacles]
  for (const item of doc.items) {
    if (item.kind === 'row') {
      const angle = item.axis === 'y' ? 90 + (item.angle ?? 0) : (item.angle ?? 0)
      const polygon = polygonOfRect(
        { x: item.x, y: item.y, w: item.length, h: doc.rules.cabinetD },
        angle,
        { x: item.x, y: item.y },
      )
      const box = bboxOfPoints(polygon)
      rowObstacles.push({
        x: box.minX - doc.rules.hotAisle / 2,
        y: box.minY - doc.rules.hotAisle / 2,
        w: box.width + doc.rules.hotAisle,
        h: box.height + doc.rules.hotAisle,
      })
    } else if (
      item.kind === 'power' ||
      item.kind === 'battery' ||
      item.kind === 'ac' ||
      item.kind === 'generator'
    ) {
      // 挂墙设备不占地面（接地排/挂墙配电箱），不参与行带避让
      if ((item.props?.mount ?? 'floor') === 'wall') continue
      // 手工机柜不参与行带避让：它们应落到槽位里，而不是把行带截短。
      const box = bboxOfPoints(polygonOfRect(item.rect, item.rotation ?? 0))
      equipmentObstacles.push({ x: box.minX, y: box.minY, w: box.width, h: box.height })
    }
  }
  return { rowObstacles: [...rowObstacles, ...equipmentObstacles], equipmentObstacles }
}

function sideZone(doc: LayoutDoc, side: 'left' | 'right'): number {
  const { goals, auto, rules } = doc
  let zone = 0
  const powerOn =
    goals.powerCount > 0 &&
    (auto.powerSide === side || (auto.powerSide === 'auto' && side === 'left'))
  const batteryOn =
    goals.batteryCount > 0 &&
    (auto.batterySide === side || (auto.batterySide === 'auto' && side === 'right'))
  if (powerOn) zone += rules.powerD + rules.powerFront
  if (batteryOn) zone += rules.batteryD + rules.batteryAisle
  return zone
}

function reservedZones(doc: LayoutDoc, room: RoomModel): Rect[] {
  const { bbox } = room
  const { rules } = doc
  const zones: Rect[] = []
  const left = sideZone(doc, 'left')
  const right = sideZone(doc, 'right')
  if (left > 0) {
    zones.push({
      x: bbox.minX,
      y: bbox.minY,
      w: rules.perimeter + left,
      h: bbox.height,
    })
  }
  if (right > 0) {
    zones.push({
      x: bbox.maxX - rules.perimeter - right,
      y: bbox.minY,
      w: rules.perimeter + right,
      h: bbox.height,
    })
  }
  const reserveFeederZone = false
  if (reserveFeederZone) {
    zones.push({
      x: bbox.maxX - rules.perimeter - 300,
      y: bbox.minY + rules.perimeter,
      w: 300,
      h: 300,
    })
  }
  return zones
}

export function buildRows(
  doc: LayoutDoc,
  room: RoomModel,
  extraObstacles: Rect[] = [],
): RowBuild {
  const issues: Issue[] = []
  const rows: SceneRow[] = []
  const labels: string[] = []
  const { rowObstacles, equipmentObstacles } = collectManualObstacles(doc, room)
  const autoRowObstacles = [...rowObstacles, ...reservedZones(doc, room), ...extraObstacles]

  for (const item of doc.items) {
    if (item.kind !== 'row') continue
    const row: SceneRow = {
      id: item.id,
      label: item.label,
      axis: item.axis,
      x: item.x,
      y: item.y,
      length: item.length,
      depth: rowDepthOf(item, doc.rules.cabinetD),
      angle: item.axis === 'y' ? 90 + (item.angle ?? 0) : (item.angle ?? 0),
      slots: [],
      origin: 'manual',
      locked: true,
    }
    row.slots = makeSlots(row, doc, room, [...room.obstacles, ...equipmentObstacles])
    rows.push(row)
    labels.push(item.label)
    if (row.slots.length === 0) {
      issues.push({
        id: `row-empty-${item.id}`,
        stage: 'rows',
        severity: 'warning',
        message: `手工行带 ${item.label} 太短，按当前柜宽切不出槽位。`,
        elementIds: [item.id],
      })
    }
  }

  const { bbox } = room
  const { rules, auto } = doc
  const acZone = doc.goals.acCount > 0 ? rules.acD + rules.acFront : 0
  const top = bbox.minY + rules.perimeter
  const bottom = bbox.maxY - rules.perimeter - acZone
  let y = top
  let rowIndex = 0
  let guard = 0

  while (y + rules.cabinetD <= bottom + 1 && guard < 200) {
    guard += 1
    const spans = freeSpansForBand(room.outline, y, y + rules.cabinetD, autoRowObstacles)
    const widest = spans.reduce<{ x1: number; x2: number } | null>((best, span) => {
      if (!best) return span
      return span.x2 - span.x1 > best.x2 - best.x1 ? span : best
    }, null)
    const maxByWidth = widest ? Math.floor((widest.x2 - widest.x1) / rules.cabinetW) : 0
    const maxSlots = auto.perRow > 0 ? Math.min(auto.perRow, maxByWidth) : maxByWidth
    if (widest && maxSlots >= 2) {
      const length = maxSlots * rules.cabinetW
      const x = widest.x1 + (widest.x2 - widest.x1 - length) / 2
      const label = nextRowLabel([...labels, ...rows.map((row) => row.label)])
      labels.push(label)
      const row: SceneRow = {
        id: `row-auto-${label}`,
        label,
        axis: 'x',
        x: Math.round(x / 10) * 10,
        y: Math.round(y / 10) * 10,
        length,
        depth: rules.cabinetD,
        angle: 0,
        slots: [],
        origin: 'auto',
        locked: false,
      }
      row.slots = makeSlots(row, doc, room, autoRowObstacles)
      rows.push(row)
      const gap = rowIndex % 2 === 0 ? rules.coldAisle : rules.hotAisle
      y += rules.cabinetD + gap
      rowIndex += 1
    } else {
      y += Math.max(200, rules.cabinetD / 2)
    }
  }

  if (rows.length === 0) {
    issues.push({
      id: 'rows-none',
      stage: 'rows',
      severity: 'warning',
      message: '当前房间跨度放不下两连柜行带；请扩大房间或手工放置行带。',
      elementIds: [],
    })
  }

  return { rows, issues }
}

export function rowObstacles(doc: LayoutDoc, rows: SceneRow[]): Rect[] {
  const obstacles: Rect[] = []
  for (const row of rows) {
    obstacles.push(rowAABB(row))
    for (const slot of row.slots) {
      if (slot.state === 'blocked') {
        const box = bboxOfPoints(slot.polygon)
        obstacles.push({ x: box.minX, y: box.minY, w: box.width, h: box.height })
      }
    }
  }
  return obstacles
}

export function nearestRow(rows: SceneRow[], point: Point): SceneRow | undefined {
  return rows.reduce<SceneRow | undefined>((best, row) => {
    if (pointInOrientedRect(point, rowRect(row), row.angle)) return row
    if (!best) return row
    const rect = rowAABB(row)
    const distance = Math.hypot(
      point.x - (rect.x + rect.w / 2),
      point.y - (rect.y + rect.h / 2),
    )
    const bestRect = rowAABB(best)
    const bestDistance = Math.hypot(
      point.x - (bestRect.x + bestRect.w / 2),
      point.y - (bestRect.y + bestRect.h / 2),
    )
    return distance < bestDistance ? row : best
  }, undefined)
}
