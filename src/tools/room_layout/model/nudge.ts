/**
 * 方向键微调：把文档里的图元整体平移 (dx, dy)。
 *
 * 与拖动同一套语义：墙/走线架整体平移；矩形类（机柜/配套/柱/禁布）平移矩形；
 * 门窗依附在墙上（`wallId`/`wallEdgeIndex` + 沿墙位置），不参与整体平移——
 * 由所属墙带动，避免"墙动门掉"。
 *
 * 纯函数（只改传入的 draft），便于单测与撤销合并。
 */
import type { LayoutDoc, LayoutItem } from './types'
import type { Point } from '../types'

type Shiftable = {
  rect?: { x: number; y: number; w: number; h: number }
  points?: Point[]
  x?: number
  y?: number
}

function shift(item: Shiftable, dx: number, dy: number): boolean {
  if (item.rect) {
    item.rect = { ...item.rect, x: item.rect.x + dx, y: item.rect.y + dy }
    return true
  }
  if (item.points && Array.isArray(item.points)) {
    item.points = item.points.map((point) => ({ x: point.x + dx, y: point.y + dy }))
    return true
  }
  if (typeof item.x === 'number' && typeof item.y === 'number') {
    item.x += dx
    item.y += dy
    return true
  }
  return false
}

/** 按 id 微调一个图元；返回是否真的移动了。 */
export function nudgeItem(doc: LayoutDoc, id: string, dx: number, dy: number): boolean {
  const item = doc.items.find((entry) => entry.id === id) as LayoutItem | undefined
  if (!item) return false
  return shift(item as unknown as Shiftable, dx, dy)
}
