/**
 * 机柜阶段：手工柜锁定占槽，自动柜按行带/槽位补足到目标数。
 *
 * 插入语义：手工柜占住槽位；自动柜重新计算时自然跳到下一个空槽，
 * 效果就是「锁定项不动，自动项顺移」。
 */
import type { LayoutDoc, EquipmentItem, Issue, SceneEquipment, SceneRow } from '../model/types'
import type { Point, Rect } from '../types'
import { nextRowLabel } from '../model/doc'
import {
  overlapsAny,
  pointInRect,
  rectCenter,
  rectInsidePolygon,
  rectsOverlap,
  rowRect,
} from '../model/geom'
import type { RoomModel } from './room'
import { makeSlots, nearestRow } from './rows'

export interface CabinetBuild {
  rows: SceneRow[]
  equipment: SceneEquipment[]
  target: number
  issues: Issue[]
}

function slotIndexFor(row: SceneRow, point: Point, cabinetW: number): number {
  if (row.slots.length === 0) return -1
  const raw =
    row.axis === 'y'
      ? (point.y - row.y) / cabinetW - 0.5
      : (point.x - row.x) / cabinetW - 0.5
  return Math.min(row.slots.length - 1, Math.max(0, Math.round(raw)))
}

function ensureSlot(row: SceneRow, doc: LayoutDoc): void {
  if (row.slots.length > 0) return
  row.length = Math.max(row.length, doc.rules.cabinetW)
  const rect: Rect =
    row.axis === 'y'
      ? { x: row.x, y: row.y, w: row.depth, h: doc.rules.cabinetW }
      : { x: row.x, y: row.y, w: doc.rules.cabinetW, h: row.depth }
  row.slots.push({ key: `${row.id}-slot-0`, index: 0, rect, state: 'free' })
}

function findRowForCabinet(rows: SceneRow[], rowId: string | undefined, rect: Rect): SceneRow | undefined {
  const center = rectCenter(rect)
  if (rowId) {
    const byId = rows.find((row) => row.id === rowId)
    if (byId && pointInRect(center, rowRect(byId))) return byId
  }
  const exact = rows.find((row) => pointInRect(center, rowRect(row)))
  if (exact) return exact
  const nearest = nearestRow(rows, center)
  if (!nearest) return undefined
  const nearRect = rowRect(nearest)
  const expanded: Rect = {
    x: nearRect.x - 400,
    y: nearRect.y - 400,
    w: nearRect.w + 800,
    h: nearRect.h + 800,
  }
  return pointInRect(center, expanded) ? nearest : undefined
}

function createAnchoredRow(
  rows: SceneRow[],
  doc: LayoutDoc,
  room: RoomModel,
  item: EquipmentItem,
): SceneRow {
  const label = nextRowLabel(rows.map((row) => row.label))
  const row: SceneRow = {
    id: `row-anchor-${item.id}`,
    label,
    axis: 'x',
    x: item.rect.x,
    y: item.rect.y,
    length: Math.max(doc.rules.cabinetW, item.rect.w),
    depth: doc.rules.cabinetD,
    slots: [],
    origin: 'manual',
    locked: true,
  }
  row.slots = makeSlots(row, doc, room, room.obstacles)
  ensureSlot(row, doc)
  rows.push(row)
  return row
}

function freeLabel(rowLabel: string, used: Set<string>): string {
  for (let index = 1; index <= 99; index += 1) {
    const label = `${rowLabel}-${String(index).padStart(2, '0')}`
    if (!used.has(label)) return label
  }
  return `${rowLabel}-${String(used.size + 1).padStart(2, '0')}`
}

export function placeCabinets(doc: LayoutDoc, room: RoomModel, sourceRows: SceneRow[]): CabinetBuild {
  const rows = sourceRows.map((row) => ({ ...row, slots: row.slots.map((slot) => ({ ...slot })) }))
  const equipment: SceneEquipment[] = []
  const issues: Issue[] = []
  const usedLabels = new Set<string>()

  for (const item of doc.items) {
    if (item.kind !== 'cabinet') continue
    let row = findRowForCabinet(rows, item.rowId, item.rect)
    if (!row) {
      row = createAnchoredRow(rows, doc, room, item)
    }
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
    slot.state = 'locked'
    slot.occupiedBy = item.id
    usedLabels.add(item.label)
    equipment.push({
      id: item.id,
      kind: 'cabinet',
      rect: { ...item.rect },
      label: item.label,
      rowId: row.id,
      slotKey: slot.key,
      origin: 'manual',
      locked: true,
    })
    if (!rectInsidePolygon(item.rect, room.outline)) {
      issues.push({
        id: `cab-out-${item.id}`,
        stage: 'cabinets',
        severity: 'error',
        message: `机柜 ${item.label} 不在房间轮廓内；已保留，请移回室内。`,
        elementIds: [item.id],
      })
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

  const manualSupportRects = doc.items
    .filter(
      (item): item is EquipmentItem =>
        item.kind === 'power' ||
        item.kind === 'battery' ||
        item.kind === 'ac' ||
        item.kind === 'feeder',
    )
    .map((item) => item.rect)
  const occupied: Rect[] = [
    ...equipment.map((item) => item.rect),
    ...room.obstacles,
    ...manualSupportRects,
  ]
  let placed = manualCount

  for (const row of rows) {
    for (const slot of row.slots) {
      if (placed >= target) break
      if (slot.state !== 'free') continue
      if (
        !rectInsidePolygon(slot.rect, room.outline) ||
        overlapsAny(slot.rect, room.obstacles) ||
        occupied.some((rect) => rectsOverlap(slot.rect, rect))
      ) {
        slot.state = 'blocked'
        continue
      }
      const id = `cab-${row.id}-${slot.index}`
      const label = freeLabel(row.label, usedLabels)
      usedLabels.add(label)
      slot.state = 'auto'
      slot.occupiedBy = id
      occupied.push(slot.rect)
      equipment.push({
        id,
        kind: 'cabinet',
        rect: { ...slot.rect },
        label,
        rowId: row.id,
        slotKey: slot.key,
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
