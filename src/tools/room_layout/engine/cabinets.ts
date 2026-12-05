/**
 * 机柜阶段：手工柜锁定占槽，自动柜按行带/槽位补足到目标数。
 *
 * 槽位支持行带角度：槽位保留局部 rect，同时带世界 center/polygon；
 * 机柜以 center + w/h + row.angle 放置，冲突用 OBB/SAT。
 */
import type { LayoutDoc, EquipmentItem, Issue, SceneEquipment, SceneRow } from '../model/types'
import type { Point, Rect } from '../types'
import {
  equipmentPolygon,
  orientedRectInsidePolygon,
  pointInOrientedRect,
  polygonOfRect,
  polygonsOverlap,
  rectCenter,
  rotatePoint,
  rowAABB,
  rowRect,
} from '../model/geom'
import type { RoomModel } from './room'
import { nearestRow } from './rows'

export interface CabinetBuild {
  rows: SceneRow[]
  equipment: SceneEquipment[]
  target: number
  issues: Issue[]
}

function slotIndexFor(row: SceneRow, point: Point, cabinetW: number): number {
  if (row.slots.length === 0) return -1
  const local = rotatePoint(point, { x: row.x, y: row.y }, -row.angle)
  const raw = (local.x - row.x) / cabinetW - 0.5
  return Math.min(row.slots.length - 1, Math.max(0, Math.round(raw)))
}

function slotEquipmentRect(slot: SceneRow['slots'][number], rect: Rect): Rect {
  return {
    x: slot.center.x - rect.w / 2,
    y: slot.center.y - rect.h / 2,
    w: rect.w,
    h: rect.h,
  }
}

function ensureSlot(row: SceneRow, doc: LayoutDoc): void {
  if (row.slots.length > 0) return
  row.length = Math.max(row.length, doc.rules.cabinetW)
  const rect: Rect = { x: row.x, y: row.y, w: doc.rules.cabinetW, h: row.depth }
  const polygon = polygonOfRect(rect, row.angle, { x: row.x, y: row.y })
  row.slots.push({
    key: `${row.id}-slot-0`,
    index: 0,
    rect,
    center: rectCenter(rect),
    polygon,
    state: 'free',
  })
}

function findRowForCabinet(
  rows: SceneRow[],
  rowId: string | undefined,
  rect: Rect,
): SceneRow | undefined {
  const center = rectCenter(rect)
  if (rowId) {
    const byId = rows.find((row) => row.id === rowId)
    if (byId && pointInOrientedRect(center, rowRect(byId), byId.angle)) return byId
  }
  const exact = rows.find((row) => pointInOrientedRect(center, rowRect(row), row.angle))
  if (exact) return exact
  const nearest = nearestRow(rows, center)
  if (!nearest) return undefined
  const nearRect = rowAABB(nearest)
  const expanded: Rect = {
    x: nearRect.x - 400,
    y: nearRect.y - 400,
    w: nearRect.w + 800,
    h: nearRect.h + 800,
  }
  return pointInOrientedRect(center, expanded, 0) ? nearest : undefined
}

function freeLabel(rowLabel: string, used: Set<string>): string {
  for (let index = 1; index <= 99; index += 1) {
    const label = `${rowLabel}-${String(index).padStart(2, '0')}`
    if (!used.has(label)) return label
  }
  return `${rowLabel}-${String(used.size + 1).padStart(2, '0')}`
}

export function placeCabinets(
  doc: LayoutDoc,
  room: RoomModel,
  sourceRows: SceneRow[],
  extraObstacles: Rect[] = [],
): CabinetBuild {
  const rows = sourceRows.map((row) => ({
    ...row,
    slots: row.slots.map((slot) => ({
      ...slot,
      polygon: slot.polygon.map((point) => ({ ...point })),
    })),
  }))
  const equipment: SceneEquipment[] = []
  const issues: Issue[] = []
  const usedLabels = new Set<string>()

  for (const item of doc.items) {
    if (item.kind !== 'cabinet') continue
    const row = findRowForCabinet(rows, item.rowId, item.rect)
    if (row) {
      ensureSlot(row, doc)
      const index = slotIndexFor(row, rectCenter(item.rect), doc.rules.cabinetW)
      const slot = row.slots[Math.max(0, index)]!
      if (slot.occupiedBy) {
        issues.push({
          id: `cab-inter-${item.id}`,
          stage: 'cabinets',
          severity: 'warning',
          message: `机柜 ${item.label} 与另一台手工柜落在同一槽位。`,
          elementIds: [item.id, slot.occupiedBy],
        })
      }
      const rotation = item.rotation ?? row.angle
      const rect = slotEquipmentRect(slot, item.rect)
      slot.state = 'locked'
      slot.occupiedBy = item.id
      usedLabels.add(item.label)
      equipment.push({
        id: item.id,
        kind: 'cabinet',
        rect,
        label: item.label,
        rowId: row.id,
        slotKey: slot.key,
        props: item.props,
        ...(item.cabinetProps ? { cabinetProps: item.cabinetProps } : {}),
        rotation,
        origin: 'manual',
        locked: true,
      })
      if (!orientedRectInsidePolygon(rect, rotation, room.outline)) {
        issues.push({
          id: `cab-out-${item.id}`,
          stage: 'cabinets',
          severity: 'error',
          message: `机柜 ${item.label} 不在房间轮廓内；已保留，请移回室内。`,
          elementIds: [item.id],
        })
      }
    } else {
      const rotation = item.rotation ?? 0
      usedLabels.add(item.label)
      equipment.push({
        id: item.id,
        kind: 'cabinet',
        rect: { ...item.rect },
        label: item.label,
        props: item.props,
        ...(item.cabinetProps ? { cabinetProps: item.cabinetProps } : {}),
        rotation,
        origin: 'manual',
        locked: true,
      })
      if (!orientedRectInsidePolygon(item.rect, rotation, room.outline)) {
        issues.push({
          id: `cab-out-${item.id}`,
          stage: 'cabinets',
          severity: 'error',
          message: `机柜 ${item.label} 不在房间轮廓内；已保留，请移回室内。`,
          elementIds: [item.id],
        })
      }
    }
  }

  const manualCount = equipment.length
  const target = Math.max(
    manualCount,
    Math.round(doc.goals.cabinetCount * (1 - doc.goals.reservedRatio)),
  )
  if (manualCount > target) {
    issues.push({
      id: 'cab-manual-over-target',
      stage: 'cabinets',
      severity: 'info',
      message: `手工柜 ${manualCount} 台，已超过目标 ${target} 台；目标按手工数计。`,
      elementIds: equipment.map((item) => item.id),
    })
  }

  const manualSupport = doc.items
    .filter(
      (item): item is EquipmentItem =>
        item.kind === 'power' ||
        item.kind === 'battery' ||
        item.kind === 'ac' ||
        item.kind === 'generator' ||
        item.kind === 'ground-bar',
    )
    .filter((item) => (item.props?.mount ?? 'floor') === 'floor')
    .map((item) => equipmentPolygon(item))
  const obstaclePolygons = [
    ...room.obstacles.map((rect) => polygonOfRect(rect, 0)),
    ...extraObstacles.map((rect) => polygonOfRect(rect, 0)),
    ...manualSupport,
  ]
  const occupiedPolygons: Point[][] = [
    ...equipment.map((item) => equipmentPolygon(item)),
    ...obstaclePolygons,
  ]
  let placed = manualCount

  for (const row of rows) {
    for (const slot of row.slots) {
      if (placed >= target) break
      if (slot.state !== 'free') continue
      // 机柜填满行带排深：行带可以逐行带覆盖柜深，槽位与柜体必须同深，否则碰撞判定按槽位算会漏
      const depth = Math.max(100, row.depth)
      const rect: Rect = {
        x: slot.center.x - doc.rules.cabinetW / 2,
        y: slot.center.y - depth / 2,
        w: doc.rules.cabinetW,
        h: depth,
      }
      const rotation = row.angle
      if (
        !orientedRectInsidePolygon(rect, rotation, room.outline) ||
        obstaclePolygons.some((polygon) => polygonsOverlap(slot.polygon, polygon)) ||
        occupiedPolygons.some((polygon) => polygonsOverlap(slot.polygon, polygon))
      ) {
        slot.state = 'blocked'
        continue
      }
      const id = `cab-${row.id}-${slot.index}`
      const label = freeLabel(row.label, usedLabels)
      usedLabels.add(label)
      slot.state = 'auto'
      slot.occupiedBy = id
      occupiedPolygons.push(slot.polygon.map((point) => ({ ...point })))
      equipment.push({
        id,
        kind: 'cabinet',
        rect,
        label,
        rowId: row.id,
        slotKey: slot.key,
        rotation,
        origin: 'auto',
        locked: false,
      })
      placed += 1
    }
    if (placed >= target) break
  }

  if (placed < target) {
    issues.push({
      id: 'cab-shortfall',
      stage: 'cabinets',
      severity: 'warning',
      message: `仅布置 ${placed}/${target} 台机柜；可扩大房间、减小柜宽或增加行带。`,
      elementIds: [],
    })
  }

  return { rows, equipment, target, issues }
}
