/**
 * 图元的 id / 标签 / 楼层归属查询与小型几何工具。
 */
import type { Point } from '../../types'
import { bboxOfPoints, polygonArea, snapPoint } from '../geom'
import type { BBox, LayoutDoc, LayoutItem, RowItem, StageKey, SupportKind } from '../types'

export function rowItemFromScene(row: {
  id: string
  axis: 'x' | 'y'
  x: number
  y: number
  length: number
  label: string
  angle?: number
  levelId?: string
}): RowItem {
  return {
    id: row.id,
    kind: 'row',
    axis: row.axis,
    x: row.x,
    y: row.y,
    length: row.length,
    label: row.label,
    angle: row.angle ?? 0,
    levelId: row.levelId,
    locked: true,
  }
}

export function docBBox(doc: LayoutDoc): BBox {
  return bboxOfPoints(doc.room.outline)
}

export function docArea(doc: LayoutDoc): number {
  return polygonArea(doc.room.outline)
}

export function nextRowLabel(existing: string[]): string {
  const used = new Set(existing)
  for (let index = 0; index < 52; index += 1) {
    const letter =
      index < 26 ? String.fromCharCode(65 + index) : `A${String.fromCharCode(65 + (index - 26))}`
    if (!used.has(letter)) return letter
  }
  return `R${existing.length + 1}`
}

export function nextManualLabel(prefix: string, existing: string[]): string {
  const used = new Set(existing)
  for (let index = 1; index < 10000; index += 1) {
    const label = `${prefix}${index}`
    if (!used.has(label)) return label
  }
  return `${prefix}${existing.length + 1}`
}

export function stageOfItem(item: LayoutItem): StageKey {
  if (item.kind === 'row') return 'rows'
  if (item.kind === 'cabinet') return 'cabinets'
  if (item.kind === 'tray') return 'trays'
  if (item.kind === 'column' || item.kind === 'keepout') return 'room'
  // 空调铜管跟着配套走（第 3 步）
  if (item.kind === 'ac-pipe') return 'support'
  return 'support'
}

export function manualItemsOfStage(doc: LayoutDoc, stage: StageKey): LayoutItem[] {
  return doc.items.filter((item) => stageOfItem(item) === stage)
}

export function countManualSupport(doc: LayoutDoc, kind: SupportKind): number {
  return doc.items.filter((item) => item.kind === kind).length
}

export function findManualItem(doc: LayoutDoc, id: string): LayoutItem | undefined {
  return doc.items.find((item) => item.id === id)
}

export function snapOutlinePoint(point: Point): Point {
  return snapPoint(point, 100)
}
