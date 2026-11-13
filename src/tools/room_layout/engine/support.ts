/**
 * 配套设备：电源/电池/空调/馈线窗。
 *
 * 手工项先占位；自动项沿房间包围盒边缘扫描空位，并用任意多边形包含
 * 判断兜底，避免放到斜边/凹口外。斜边墙上仍按轴对齐放置（首版边界）。
 */
import type { LayoutDoc, Issue, SceneEquipment, SceneRow, SupportKind } from '../model/types'
import type { Rect } from '../types'
import {
  bboxOfPoints,
  equipmentPolygon,
  orientedRectInsidePolygon,
  overlapsAny,
  rectInsidePolygon,
  rowAABB,
} from '../model/geom'
import type { RoomModel } from './room'

export interface SupportBuild {
  equipment: SceneEquipment[]
  issues: Issue[]
}

const KIND_LABEL: Record<SupportKind, string> = {
  power: 'P',
  battery: 'B',
  ac: 'AC',
  feeder: '馈线窗',
}

function nextLabel(kind: SupportKind, used: Set<string>): string {
  if (kind === 'feeder') {
    let index = 1
    while (used.has(`馈线窗${index}`)) index += 1
    return `馈线窗${index}`
  }
  let index = 1
  while (used.has(`${KIND_LABEL[kind]}${index}`)) index += 1
  return `${KIND_LABEL[kind]}${index}`
}

function sizeOf(kind: SupportKind, doc: LayoutDoc): { w: number; h: number } {
  const { rules } = doc
  if (kind === 'power') return { w: rules.powerD, h: rules.powerW }
  if (kind === 'battery') return { w: rules.batteryD, h: rules.batteryW }
  if (kind === 'ac') return { w: rules.acW, h: rules.acD }
  return { w: 300, h: 300 }
}

function addIssue(
  issues: Issue[],
  id: string,
  severity: Issue['severity'],
  message: string,
  elementIds: string[] = [],
): void {
  issues.push({ id, stage: 'support', severity, message, elementIds })
}

function tryPlace(
  rect: Rect,
  doc: LayoutDoc,
  room: RoomModel,
  obstacles: Rect[],
): boolean {
  if (!rectInsidePolygon(rect, room.outline)) return false
  if (overlapsAny(rect, obstacles)) return false
  return true
}

function scanVertical(
  kind: 'power' | 'battery',
  side: 'left' | 'right',
  count: number,
  doc: LayoutDoc,
  room: RoomModel,
  obstacles: Rect[],
  equipment: SceneEquipment[],
  usedLabels: Set<string>,
  issues: Issue[],
): number {
  const { bbox } = room
  const { w, h } = sizeOf(kind, doc)
  const x = side === 'left' ? bbox.minX + doc.rules.perimeter : bbox.maxX - doc.rules.perimeter - w
  const startY =
    kind === 'power'
      ? bbox.minY + doc.rules.perimeter
      : bbox.maxY - doc.rules.perimeter - h
  const step = h + 200
  const direction = kind === 'power' ? 1 : -1
  let placed = 0
  for (let index = 0; index < 200 && placed < count; index += 1) {
    const y = startY + direction * index * step
    const rect: Rect = { x, y, w, h }
    if (!tryPlace(rect, doc, room, [...obstacles, ...equipment.map((item) => item.rect)])) {
      continue
    }
    const label = nextLabel(kind, usedLabels)
    usedLabels.add(label)
    equipment.push({
      id: `auto-${kind}-${label}`,
      kind,
      rect,
      label,
      rotation: 0,
      origin: 'auto',
      locked: false,
    })
    placed += 1
  }
  if (placed < count) {
    addIssue(
      issues,
      `support-${kind}-short`,
      'warning',
      `${kind === 'power' ? '电源柜' : '电池架'} 仅放置 ${placed}/${count} 台；边墙空间不足。`,
    )
  }
  return placed
}

function scanAc(
  count: number,
  doc: LayoutDoc,
  room: RoomModel,
  obstacles: Rect[],
  equipment: SceneEquipment[],
  usedLabels: Set<string>,
  issues: Issue[],
): void {
  const { bbox } = room
  const { w, h } = sizeOf('ac', doc)
  const y = bbox.maxY - doc.rules.perimeter - h
  let placed = 0
  for (let index = 0; index < 200 && placed < count; index += 1) {
    const x = bbox.minX + doc.rules.perimeter + index * (w + 300)
    if (x + w > bbox.maxX - doc.rules.perimeter) break
    const rect: Rect = { x, y, w, h }
    if (!tryPlace(rect, doc, room, [...obstacles, ...equipment.map((item) => item.rect)])) {
      continue
    }
    const label = nextLabel('ac', usedLabels)
    usedLabels.add(label)
    equipment.push({
      id: `auto-ac-${label}`,
      kind: 'ac',
      rect,
      label,
      rotation: 0,
      origin: 'auto',
      locked: false,
    })
    placed += 1
  }
  if (placed < count) {
    addIssue(
      issues,
      'support-ac-short',
      'warning',
      `空调仅放置 ${placed}/${count} 台；南侧墙空间不足。`,
    )
  }
}

function placeFeeder(
  doc: LayoutDoc,
  room: RoomModel,
  obstacles: Rect[],
  equipment: SceneEquipment[],
  usedLabels: Set<string>,
  issues: Issue[],
): void {
  const { bbox } = room
  const candidates: Rect[] = [
    {
      x: bbox.maxX - doc.rules.perimeter - 300,
      y: bbox.minY + doc.rules.perimeter,
      w: 300,
      h: 300,
    },
    {
      x: bbox.maxX - doc.rules.perimeter - 300,
      y: bbox.minY + doc.rules.perimeter + 500,
      w: 300,
      h: 300,
    },
    {
      x: bbox.minX + doc.rules.perimeter,
      y: bbox.minY + doc.rules.perimeter,
      w: 300,
      h: 300,
    },
    {
      x: bbox.maxX - doc.rules.perimeter - 300,
      y: bbox.maxY - doc.rules.perimeter - 300,
      w: 300,
      h: 300,
    },
  ]
  for (const rect of candidates) {
    if (!tryPlace(rect, doc, room, [...obstacles, ...equipment.map((item) => item.rect)])) {
      continue
    }
    const label = nextLabel('feeder', usedLabels)
    usedLabels.add(label)
    equipment.push({
      id: 'auto-feeder',
      kind: 'feeder',
      rect,
      label,
      rotation: 0,
      origin: 'auto',
      locked: false,
    })
    return
  }
  addIssue(issues, 'support-feeder-missing', 'warning', '馈线窗没有找到空位，线缆将按右上方估算。')
}

export function placeSupport(
  doc: LayoutDoc,
  room: RoomModel,
  cabinets: SceneEquipment[],
  rows: SceneRow[],
): SupportBuild {
  const equipment: SceneEquipment[] = []
  const issues: Issue[] = []
  const usedLabels = new Set<string>()
  const manualCounts: Record<SupportKind, number> = {
    power: 0,
    battery: 0,
    ac: 0,
    feeder: 0,
  }

  for (const item of doc.items) {
    if (item.kind !== 'power' && item.kind !== 'battery' && item.kind !== 'ac' && item.kind !== 'feeder') {
      continue
    }
    manualCounts[item.kind] += 1
    usedLabels.add(item.label)
    equipment.push({
      id: item.id,
      kind: item.kind,
      rect: { ...item.rect },
      label: item.label,
      rotation: item.rotation ?? 0,
      origin: 'manual',
      locked: true,
    })
    if (!orientedRectInsidePolygon(item.rect, item.rotation ?? 0, room.outline)) {
      addIssue(
        issues,
        `support-out-${item.id}`,
        'error',
        `${item.label} 不在房间轮廓内；已保留，请移回室内。`,
        [item.id],
      )
    }
  }

  const obstacles: Rect[] = [
    ...room.obstacles,
    ...cabinets.map((item) => {
      const box = bboxOfPoints(equipmentPolygon(item))
      return { x: box.minX, y: box.minY, w: box.width, h: box.height }
    }),
    ...rows.map((row) => rowAABB(row)),
  ]
  const remaining = {
    power: Math.max(0, doc.goals.powerCount - manualCounts.power),
    battery: Math.max(0, doc.goals.batteryCount - manualCounts.battery),
    ac: Math.max(0, doc.goals.acCount - manualCounts.ac),
    feeder: manualCounts.feeder > 0 ? 0 : 1,
  }

  const powerSide =
    doc.auto.powerSide === 'auto' ? 'left' : doc.auto.powerSide
  const batterySide =
    doc.auto.batterySide === 'auto' ? 'right' : doc.auto.batterySide
  if (remaining.feeder > 0) {
    placeFeeder(doc, room, obstacles, equipment, usedLabels, issues)
  }
  scanVertical(
    'power',
    powerSide,
    remaining.power,
    doc,
    room,
    obstacles,
    equipment,
    usedLabels,
    issues,
  )
  scanVertical(
    'battery',
    batterySide,
    remaining.battery,
    doc,
    room,
    obstacles,
    equipment,
    usedLabels,
    issues,
  )
  scanAc(remaining.ac, doc, room, obstacles, equipment, usedLabels, issues)

  return { equipment, issues }
}
