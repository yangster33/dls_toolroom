/**
 * 格式刷：拾取一个图元的「规格与样式」，套到同类图元上。
 *
 * 只复制规格，不复制身份：id / 名称 / 坐标 / 所属行带 / 槽位都不动。
 * 自动项（`origin: 'auto'`）被套用时按既有语义"转成锁定副本"（与拖动/改属性一致），
 * 因此格式刷也是"先固定、再改"。
 */
import type {
  AcPipeItem,
  EquipmentItem,
  LayoutDoc,
  LayoutScene,
  OpeningKind,
  OpeningSide,
  OpeningSwing,
  SupportProps,
  TrayItem,
} from './types'
import { findManualItem } from './doc'
import { manualCopyOf } from './multiSelect'

export type BrushStyle =
  | {
      type: 'equipment'
      kind: string
      label: string
      w: number
      h: number
      rotation: number
      props?: SupportProps
    }
  | {
      type: 'opening'
      openingKind: OpeningKind
      label: string
      width: number
      swing: OpeningSwing
      side: OpeningSide
    }
  | { type: 'tray'; label: string; width: number }
  | {
      type: 'pipe'
      label: string
      liquidDiameter: number
      gasDiameter: number
      insulation: number
      elevation: number
    }
  | { type: 'rect'; label: string; w: number; h: number }

/** 门窗大类：门 / 窗 / 外墙洞。格式刷只在大类内套用类型。 */
export function openingFamily(kind: OpeningKind): 'door' | 'window' | 'feeder' {
  if (kind.startsWith('door')) return 'door'
  if (kind.startsWith('window')) return 'window'
  return 'feeder'
}

function cloneProps(props: SupportProps | undefined): SupportProps | undefined {
  return props ? (JSON.parse(JSON.stringify(props)) as SupportProps) : undefined
}

/** 拾取格式；不可刷新的对象（墙边/顶点/辅助线/行带）返回 null。 */
export function extractBrush(doc: LayoutDoc, scene: LayoutScene, id: string): BrushStyle | null {
  const opening = doc.openings.find((item) => item.id === id)
  if (opening) {
    return {
      type: 'opening',
      openingKind: opening.openingKind,
      label: opening.label,
      width: opening.width,
      swing: opening.swing ?? 'left',
      side: opening.side ?? 'in',
    }
  }

  const manual = findManualItem(doc, id)
  if (manual) {
    if (manual.kind === 'tray') return { type: 'tray', label: '走线架', width: manual.width }
    if (manual.kind === 'ac-pipe') {
      return {
        type: 'pipe',
        label: manual.label,
        liquidDiameter: manual.liquidDiameter,
        gasDiameter: manual.gasDiameter,
        insulation: manual.insulation,
        elevation: manual.elevation,
      }
    }
    if (manual.kind === 'row') return null
    if (manual.kind === 'column' || manual.kind === 'keepout') {
      return { type: 'rect', label: manual.label, w: manual.rect.w, h: manual.rect.h }
    }
    return {
      type: 'equipment',
      kind: manual.kind,
      label: manual.label,
      w: manual.rect.w,
      h: manual.rect.h,
      rotation: manual.rotation ?? 0,
      ...(manual.props ? { props: cloneProps(manual.props) } : {}),
    }
  }

  const equipment = scene.equipment.find((item) => item.id === id)
  if (equipment) {
    return {
      type: 'equipment',
      kind: equipment.kind,
      label: equipment.label,
      w: equipment.rect.w,
      h: equipment.rect.h,
      rotation: equipment.rotation ?? 0,
      ...(equipment.props ? { props: cloneProps(equipment.props) } : {}),
    }
  }
  const tray = scene.trays.find((item) => item.id === id)
  if (tray) return { type: 'tray', label: '走线架', width: tray.width }
  const pipe = scene.acPipes.find((item) => item.id === id)
  if (pipe) {
    return {
      type: 'pipe',
      label: pipe.label,
      liquidDiameter: pipe.liquidDiameter,
      gasDiameter: pipe.gasDiameter,
      insulation: pipe.insulation,
      elevation: pipe.elevation,
    }
  }
  const stair = doc.stairs.find((item) => item.id === id)
  if (stair) return { type: 'rect', label: stair.label, w: stair.rect.w, h: stair.rect.h }
  return null
}

export function brushLabel(brush: BrushStyle): string {
  if (brush.type === 'equipment') {
    return `${brush.label} ${Math.round(brush.w)}×${Math.round(brush.h)}`
  }
  if (brush.type === 'opening') return `${brush.label} 宽 ${Math.round(brush.width)}`
  if (brush.type === 'tray') return `走线架 宽 ${Math.round(brush.width)}`
  if (brush.type === 'pipe') return `铜管 φ${brush.liquidDiameter}/${brush.gasDiameter}`
  return `${brush.label} ${Math.round(brush.w)}×${Math.round(brush.h)}`
}

export interface BrushResult {
  ok: boolean
  /** 该目标被转成了锁定副本（自动项） */
  created?: boolean
  reason?: string
}

/** 把刷子套到单个目标上；返回是否命中。 */
export function applyBrush(
  doc: LayoutDoc,
  scene: LayoutScene,
  id: string,
  brush: BrushStyle,
  makeId: (prefix: string) => string,
): BrushResult {
  if (!id || id.startsWith('#')) return { ok: false, reason: '墙边/顶点不能刷' }

  if (brush.type === 'opening') {
    const opening = doc.openings.find((item) => item.id === id)
    if (!opening) return { ok: false, reason: '门窗只能刷门窗' }
    if (openingFamily(opening.openingKind) !== openingFamily(brush.openingKind)) {
      return { ok: false, reason: '门 / 窗 / 外墙洞不能互刷' }
    }
    opening.width = Math.max(100, brush.width)
    opening.swing = brush.swing
    opening.side = brush.side
    opening.openingKind = brush.openingKind
    return { ok: true }
  }

  const manual = findManualItem(doc, id)

  if (brush.type === 'rect') {
    const stair = doc.stairs.find((item) => item.id === id)
    if (stair) {
      stair.rect = { ...stair.rect, w: Math.max(100, brush.w), h: Math.max(100, brush.h) }
      return { ok: true }
    }
    if (manual && (manual.kind === 'column' || manual.kind === 'keepout')) {
      manual.rect = { ...manual.rect, w: Math.max(100, brush.w), h: Math.max(100, brush.h) }
      return { ok: true }
    }
    return { ok: false, reason: '柱/禁布/楼梯只能互相刷' }
  }

  if (brush.type === 'tray') {
    if (manual) {
      if (manual.kind !== 'tray') return { ok: false, reason: '走线架只能刷走线架' }
      manual.width = Math.max(50, brush.width)
      return { ok: true }
    }
    const copy = manualCopyOf(doc, scene, id, makeId) as TrayItem | null
    if (!copy) return { ok: false, reason: '走线架只能刷走线架' }
    copy.width = Math.max(50, brush.width)
    doc.items.push(copy)
    return { ok: true, created: true }
  }

  if (brush.type === 'pipe') {
    if (manual) {
      if (manual.kind !== 'ac-pipe') return { ok: false, reason: '铜管只能刷铜管' }
      manual.liquidDiameter = brush.liquidDiameter
      manual.gasDiameter = brush.gasDiameter
      manual.insulation = brush.insulation
      manual.elevation = brush.elevation
      return { ok: true }
    }
    const pipe = scene.acPipes.find((item) => item.id === id)
    if (!pipe) return { ok: false, reason: '铜管只能刷铜管' }
    const item: AcPipeItem = {
      id: makeId('ac-pipe'),
      kind: 'ac-pipe',
      levelId: pipe.levelId,
      points: pipe.points.map((point) => ({ ...point })),
      medium: pipe.medium,
      liquidDiameter: brush.liquidDiameter,
      gasDiameter: brush.gasDiameter,
      insulation: brush.insulation,
      elevation: brush.elevation,
      ...(pipe.fromEquipmentId ? { fromEquipmentId: pipe.fromEquipmentId } : {}),
      ...(pipe.toOpeningId ? { toOpeningId: pipe.toOpeningId } : {}),
      ...(pipe.toEquipmentId ? { toEquipmentId: pipe.toEquipmentId } : {}),
      label: pipe.label,
      locked: true,
    }
    doc.items.push(item)
    return { ok: true, created: true }
  }

  // equipment
  if (manual) {
    if (
      manual.kind === 'row' ||
      manual.kind === 'column' ||
      manual.kind === 'keepout' ||
      manual.kind === 'tray' ||
      manual.kind === 'ac-pipe'
    ) {
      return { ok: false, reason: '设备只能刷设备' }
    }
    if (manual.kind !== brush.kind) return { ok: false, reason: '设备类型不同，不能互相刷' }
    if (!manual.rowId) {
      manual.rect = { ...manual.rect, w: Math.max(100, brush.w), h: Math.max(100, brush.h) }
    }
    manual.rotation = brush.rotation
    if (brush.props) manual.props = cloneProps(brush.props)
    return { ok: true }
  }

  const equipment = scene.equipment.find((item) => item.id === id)
  if (!equipment) return { ok: false, reason: '设备只能刷设备' }
  if (equipment.kind !== brush.kind) return { ok: false, reason: '设备类型不同，不能互相刷' }
  const copy = manualCopyOf(doc, scene, id, makeId, { rotation: brush.rotation })
  if (!copy || copy.kind === 'row' || copy.kind === 'tray') {
    return { ok: false, reason: '设备复制失败' }
  }
  const item = copy as EquipmentItem
  if (!item.rowId)
    item.rect = { ...item.rect, w: Math.max(100, brush.w), h: Math.max(100, brush.h) }
  if (brush.props) item.props = cloneProps(brush.props)
  doc.items.push(item)
  return { ok: true, created: true }
}
