/**
 * 多选（选择层地基）：集合维护、框选命中、批量平移 / 对齐 / 旋转。
 *
 * 约定（与页面、画布一致）：
 * - 集合是有序字符串数组，**最后一个 = 主选中**（右栏单值面板认它）；
 * - 墙边/顶点是「单值零件」（`#edge:i` / `#vertex:i`），不参与多选，框选也一律过滤；
 * - 批量平移沿用拖动语义：手工项直接平移，自动项转成锁定副本（"拖动即固定"），
 *   门窗随墙不参与，走线架/铜管/辅助线平移折线端点。
 *
 * 全部为纯函数，只改传入的 draft；id 生成由调用方注入，便于单测。
 */
import type { BBox, EquipmentItem, LayoutDoc, LayoutScene, RowItem, TrayItem } from './types'
import type { Point, Rect } from '../types'
import { bboxOfPoints, pointInRect, rectsOverlap, rowAABB } from './geom'
import { boxOf } from './clearance'
import { findManualItem } from './doc'

const EPS = 0.5

function boxToRect(box: BBox): Rect {
  return { x: box.minX, y: box.minY, w: box.width, h: box.height }
}

/* ---------------- 集合维护 ---------------- */

/** 去掉零件选择（`#` 前缀）与重复项；保持原有顺序。 */
export function normalizeSelection(ids: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of ids) {
    if (!id || id.startsWith('#')) continue
    if (seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

/** Ctrl 单击：在集合里去留该 id。 */
export function toggleInSelection(ids: readonly string[], id: string): string[] {
  if (!id) return [...ids]
  if (id.startsWith('#')) return [id]
  return ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]
}

/** Shift 单击：并入集合（已存在则原样返回）。 */
export function addToSelection(ids: readonly string[], id: string): string[] {
  if (!id) return [...ids]
  if (id.startsWith('#')) return [id]
  return ids.includes(id) ? [...ids] : [...ids, id]
}

/* ---------------- 包围盒 ---------------- */

function onLevel(levelOfEntity: string | undefined, doc: LayoutDoc, levelId?: string): boolean {
  if (!levelId) return true
  return (levelOfEntity ?? doc.levels[0]?.id) === levelId
}

/**
 * 单个对象的轴对齐包围盒。
 * 门窗与墙边/顶点没有独立包围盒（返回 null），门窗随墙、零件不参与多选。
 */
export function itemBox(
  doc: LayoutDoc,
  scene: LayoutScene,
  id: string,
  levelId?: string,
): BBox | null {
  const manual = findManualItem(doc, id)
  if (manual) {
    if (!onLevel(manual.levelId, doc, levelId)) return null
    if (manual.kind === 'tray' || manual.kind === 'ac-pipe') return bboxOfPoints(manual.points)
    if (manual.kind === 'row') {
      const row = scene.rows.find((entry) => entry.id === id)
      if (row) return boxOf(rowAABB(row))
      return {
        minX: manual.x,
        minY: manual.y,
        maxX: manual.x + manual.length,
        maxY: manual.y + 600,
        width: manual.length,
        height: 600,
      }
    }
    return boxOf(manual.rect, 'rotation' in manual ? (manual.rotation ?? 0) : 0)
  }
  const equipment = scene.equipment.find((item) => item.id === id)
  if (equipment) return boxOf(equipment.rect, equipment.rotation ?? 0)
  const row = scene.rows.find((item) => item.id === id)
  if (row) return boxOf(rowAABB(row))
  const tray = scene.trays.find((item) => item.id === id)
  if (tray) return bboxOfPoints(tray.points)
  const pipe = scene.acPipes.find((item) => item.id === id)
  if (pipe) return bboxOfPoints(pipe.points)
  const stair = scene.stairs.find((item) => item.id === id)
  if (stair) return onLevel(stair.levelId, doc, levelId) ? boxOf(stair.rect) : null
  const guide = scene.guides.find((item) => item.id === id)
  if (guide) return onLevel(guide.levelId, doc, levelId) ? bboxOfPoints(guide.points) : null
  return null
}

/** 集合的联合包围盒（用于对齐、状态提示）。 */
export function selectionBox(
  doc: LayoutDoc,
  scene: LayoutScene,
  ids: readonly string[],
  levelId?: string,
): BBox | null {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let found = false
  for (const id of ids) {
    const box = itemBox(doc, scene, id, levelId)
    if (!box) continue
    found = true
    minX = Math.min(minX, box.minX)
    minY = Math.min(minY, box.minY)
    maxX = Math.max(maxX, box.maxX)
    maxY = Math.max(maxY, box.maxY)
  }
  if (!found) return null
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

/* ---------------- 框选 ---------------- */

/**
 * 框选命中的对象 id（按图层顺序：图元 → 行带 → 走线架 → 铜管 → 楼梯 → 门窗 → 辅助线）。
 * 命中口径：包围盒相交即算（crossing 语义），不要求完全框住。
 */
export function idsInBox(
  doc: LayoutDoc,
  scene: LayoutScene,
  box: Rect,
  levelId?: string,
): string[] {
  const ids: string[] = []
  const push = (id: string) => {
    if (!id.startsWith('#') && !ids.includes(id)) ids.push(id)
  }
  const hit = (id: string) => {
    const extent = itemBox(doc, scene, id, levelId)
    return extent ? rectsOverlap(box, boxToRect(extent), 0) : false
  }

  for (const item of doc.items) if (hit(item.id)) push(item.id)
  for (const item of scene.equipment) if (hit(item.id)) push(item.id)
  for (const row of scene.rows) if (hit(row.id)) push(row.id)
  for (const tray of scene.trays) if (hit(tray.id)) push(tray.id)
  for (const pipe of scene.acPipes) if (hit(pipe.id)) push(pipe.id)
  for (const stair of scene.stairs) if (hit(stair.id)) push(stair.id)
  for (const opening of scene.openings) {
    if (!onLevel(opening.levelId, doc, levelId)) continue
    if (pointInRect(opening.point, box)) push(opening.id)
  }
  for (const guide of scene.guides) if (hit(guide.id)) push(guide.id)
  return ids
}

/* ---------------- 自动项转锁定副本 ---------------- */

export interface CopyOptions {
  dx?: number
  dy?: number
  /** 覆盖旋转角（度） */
  rotation?: number
}

/**
 * 把场景里的自动项复制成一条锁定文档项（"固定"）。
 * 已存在于 `doc.items` 的 id 返回 null（调用方走原地修改）。
 */
export function manualCopyOf(
  doc: LayoutDoc,
  scene: LayoutScene,
  id: string,
  makeId: (prefix: string) => string,
  options: CopyOptions = {},
): EquipmentItem | RowItem | TrayItem | null {
  if (findManualItem(doc, id)) return null
  const dx = options.dx ?? 0
  const dy = options.dy ?? 0
  const equipment = scene.equipment.find((entry) => entry.id === id)
  if (equipment) {
    return {
      id: makeId(`man-${equipment.kind}`),
      kind: equipment.kind as EquipmentItem['kind'],
      rect: { ...equipment.rect, x: equipment.rect.x + dx, y: equipment.rect.y + dy },
      label: equipment.label,
      rotation: options.rotation ?? equipment.rotation,
      locked: true,
      ...(equipment.props
        ? { props: JSON.parse(JSON.stringify(equipment.props)) as EquipmentItem['props'] }
        : {}),
    }
  }
  const row = scene.rows.find((entry) => entry.id === id)
  if (row) {
    return {
      id: makeId('man-row'),
      kind: 'row',
      axis: row.axis,
      x: row.x + dx,
      y: row.y + dy,
      length: Math.max(1, row.length),
      label: row.label,
      angle: options.rotation ?? row.angle,
      locked: true,
    }
  }
  const tray = scene.trays.find((entry) => entry.id === id)
  if (tray) {
    return {
      id: makeId('man-tray'),
      kind: 'tray',
      points: tray.points.map((point) => ({ x: point.x + dx, y: point.y + dy })),
      width: tray.width,
      role: tray.role,
      locked: true,
    }
  }
  return null
}

/* ---------------- 批量平移 ---------------- */

export interface MoveOutcome {
  /** 原地平移的 id */
  moved: string[]
  /** 自动项转成锁定副本的 id（原 id） */
  fixed: string[]
  /** 自动项 → 新副本 id 的映射（页面据此保住选中态） */
  replacements: Array<{ from: string; to: string }>
  /** 不支持平移（门窗随墙、零件）的 id */
  skipped: string[]
}

/**
 * 把集合整体平移 (dx, dy)。
 * 自动项（`origin: 'auto'`）没有文档实体，转成锁定副本写回 `doc.items`；
 * 门窗依附墙上，交给墙带动，这里跳过。
 */
export function moveItemsBy(
  doc: LayoutDoc,
  scene: LayoutScene,
  ids: readonly string[],
  dx: number,
  dy: number,
  makeId: (prefix: string) => string,
): MoveOutcome {
  const outcome: MoveOutcome = { moved: [], fixed: [], skipped: [], replacements: [] }
  if (Math.abs(dx) < EPS && Math.abs(dy) < EPS) return outcome
  for (const id of ids) {
    if (!id || id.startsWith('#')) {
      outcome.skipped.push(id)
      continue
    }
    const manual = findManualItem(doc, id)
    if (manual) {
      if (manual.kind === 'tray' || manual.kind === 'ac-pipe') {
        manual.points = manual.points.map((point: Point) => ({ x: point.x + dx, y: point.y + dy }))
      } else if (manual.kind === 'row') {
        manual.x += dx
        manual.y += dy
      } else {
        manual.rect = { ...manual.rect, x: manual.rect.x + dx, y: manual.rect.y + dy }
      }
      outcome.moved.push(id)
      continue
    }
    const guide = (doc.guides ?? []).find((entry) => entry.id === id)
    if (guide) {
      guide.points = [
        { x: guide.points[0].x + dx, y: guide.points[0].y + dy },
        { x: guide.points[1].x + dx, y: guide.points[1].y + dy },
      ]
      outcome.moved.push(id)
      continue
    }
    const stair = doc.stairs.find((entry) => entry.id === id)
    if (stair) {
      stair.rect = { ...stair.rect, x: stair.rect.x + dx, y: stair.rect.y + dy }
      outcome.moved.push(id)
      continue
    }
    const equipment = scene.equipment.find((entry) => entry.id === id)
    const row = scene.rows.find((entry) => entry.id === id)
    const tray = scene.trays.find((entry) => entry.id === id)
    if (equipment || row || tray) {
      const copy = manualCopyOf(doc, scene, id, makeId, { dx, dy })
      if (!copy) {
        outcome.skipped.push(id)
        continue
      }
      doc.items.push(copy)
      outcome.fixed.push(id)
      outcome.replacements.push({ from: id, to: copy.id })
      continue
    }
    outcome.skipped.push(id)
  }
  return outcome
}

/* ---------------- 六向对齐 ---------------- */

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

export const ALIGN_LABELS: Record<AlignMode, string> = {
  left: '左对齐',
  hcenter: '水平居中',
  right: '右对齐',
  top: '上对齐',
  vcenter: '垂直居中',
  bottom: '下对齐',
}

export interface AlignOutcome extends MoveOutcome {
  /** 对齐前的联合包围盒 */
  box: BBox | null
}

/**
 * 按集合联合包围盒做六向对齐。逐个 `moveItemsBy` 平移，自动项转锁定副本，
 * 门窗/零件跳过。
 */
export function alignSelection(
  doc: LayoutDoc,
  scene: LayoutScene,
  ids: readonly string[],
  mode: AlignMode,
  makeId: (prefix: string) => string,
  levelId?: string,
): AlignOutcome {
  const outcome: AlignOutcome = { moved: [], fixed: [], skipped: [], replacements: [], box: null }
  const box = selectionBox(doc, scene, ids, levelId)
  outcome.box = box
  if (!box) {
    outcome.skipped = [...ids]
    return outcome
  }
  const unionCenterX = (box.minX + box.maxX) / 2
  const unionCenterY = (box.minY + box.maxY) / 2
  for (const id of ids) {
    const extent = itemBox(doc, scene, id, levelId)
    if (!extent) {
      outcome.skipped.push(id)
      continue
    }
    const centerX = (extent.minX + extent.maxX) / 2
    const centerY = (extent.minY + extent.maxY) / 2
    let dx = 0
    let dy = 0
    if (mode === 'left') dx = box.minX - extent.minX
    else if (mode === 'right') dx = box.maxX - extent.maxX
    else if (mode === 'hcenter') dx = unionCenterX - centerX
    else if (mode === 'top') dy = box.minY - extent.minY
    else if (mode === 'bottom') dy = box.maxY - extent.maxY
    else dy = unionCenterY - centerY
    if (Math.abs(dx) < EPS && Math.abs(dy) < EPS) continue
    const single = moveItemsBy(doc, scene, [id], dx, dy, makeId)
    outcome.moved.push(...single.moved)
    outcome.fixed.push(...single.fixed)
    outcome.replacements.push(...single.replacements)
    outcome.skipped.push(...single.skipped)
  }
  return outcome
}

/* ---------------- 批量旋转 ---------------- */

/** 批量旋转（只对设备类生效；行带角度与轴相关、折线无旋转，均跳过）。 */
export function rotateSelection(
  doc: LayoutDoc,
  scene: LayoutScene,
  ids: readonly string[],
  makeId: (prefix: string) => string,
  deltaDeg = 90,
): {
  rotated: string[]
  fixed: string[]
  skipped: string[]
  replacements: Array<{ from: string; to: string }>
} {
  const result = {
    rotated: [] as string[],
    fixed: [] as string[],
    skipped: [] as string[],
    replacements: [] as Array<{ from: string; to: string }>,
  }
  const nextAngle = (value: number | undefined) => ((((value ?? 0) + deltaDeg) % 360) + 360) % 360
  for (const id of ids) {
    if (!id || id.startsWith('#')) {
      result.skipped.push(id)
      continue
    }
    const manual = findManualItem(doc, id)
    if (manual) {
      if ('rotation' in manual) {
        manual.rotation = nextAngle(manual.rotation)
        result.rotated.push(id)
      } else {
        result.skipped.push(id)
      }
      continue
    }
    const equipment = scene.equipment.find((entry) => entry.id === id)
    if (equipment) {
      const copy = manualCopyOf(doc, scene, id, makeId, { rotation: nextAngle(equipment.rotation) })
      if (copy) {
        doc.items.push(copy)
        result.fixed.push(id)
        result.replacements.push({ from: id, to: copy.id })
        continue
      }
    }
    result.skipped.push(id)
  }
  return result
}

/* ---------------- 拖动预览 ---------------- */

/** 多选拖动时的联合预览框（原包围盒 + 位移）。 */
export function draggedBox(
  doc: LayoutDoc,
  scene: LayoutScene,
  ids: readonly string[],
  dx: number,
  dy: number,
  levelId?: string,
): BBox | null {
  const box = selectionBox(doc, scene, ids, levelId)
  if (!box) return null
  return {
    minX: box.minX + dx,
    minY: box.minY + dy,
    maxX: box.maxX + dx,
    maxY: box.maxY + dy,
    width: box.width,
    height: box.height,
  }
}
