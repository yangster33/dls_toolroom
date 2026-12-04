/**
 * 列头柜归属推导（第 4 步 P4）。
 *
 * 三级优先（方案 §8 #8）：
 * 1. 手工填的 `cabinetProps.servedByColumnHeadId`（且该列头柜还在）；
 * 2. 列头柜 `props.servedRowIds` 命中机柜所在行带；
 * 3. 几何最近（柜体中心到列头柜中心）。
 *
 * 只在「没有有效手工归属」时推导，不覆盖用户的选择。
 */
import type { CabinetProps, LayoutDoc, SupportProps } from './types'
import { rectCenter } from './geom'
import type { Rect } from '../types'

export interface ColumnHeadLike {
  id: string
  label: string
  rect: Rect
  props?: SupportProps
}

export interface CabinetLike {
  id: string
  rect: Rect
  rowId?: string
  cabinetProps?: CabinetProps
}

/** 列头柜：第 3 步的 `power` 家族之一。 */
export function isColumnHead(item: { kind: string; props?: SupportProps }): boolean {
  return item.kind === 'power' && item.props?.family === 'column-head'
}

export function columnHeadsOf(
  items: ReadonlyArray<{
    kind: string
    id: string
    label: string
    rect: Rect
    props?: SupportProps
  }>,
): ColumnHeadLike[] {
  return items
    .filter((item) => item.kind === 'power' && item.props?.family === 'column-head')
    .map((item) => ({ id: item.id, label: item.label, rect: item.rect, props: item.props }))
}

/** 该机柜应绑定哪个列头柜；没有列头柜时返回 undefined。 */
export function resolveColumnHeadId(
  cabinet: CabinetLike,
  columnHeads: ReadonlyArray<ColumnHeadLike>,
): string | undefined {
  if (columnHeads.length === 0) return undefined

  const manual = cabinet.cabinetProps?.servedByColumnHeadId
  if (manual && columnHeads.some((head) => head.id === manual)) return manual

  if (cabinet.rowId) {
    const byRow = columnHeads.find((head) =>
      (head.props?.servedRowIds ?? []).includes(cabinet.rowId as string),
    )
    if (byRow) return byRow.id
  }

  const center = rectCenter(cabinet.rect)
  let best: { id: string; distance: number } | null = null
  for (const head of columnHeads) {
    const headCenter = rectCenter(head.rect)
    const distance = Math.hypot(headCenter.x - center.x, headCenter.y - center.y)
    if (!best || distance < best.distance) best = { id: head.id, distance }
  }
  return best?.id
}

/**
 * 把推导结果写进草稿文档，返回改动数量。
 *
 * 直接改传入的草稿（调用方负责 `update()` 一次提交）；有手工归属的机柜不动。
 */
export function bindCabinetsToColumnHeads(draft: LayoutDoc): number {
  const heads = columnHeadsOf(draft.items.filter((item) => 'rect' in item))
  if (heads.length === 0) return 0
  let changed = 0
  for (const item of draft.items) {
    if (item.kind !== 'cabinet') continue
    if (item.cabinetProps?.servedByColumnHeadId) continue
    const headId = resolveColumnHeadId(item, heads)
    if (!headId) continue
    item.cabinetProps = { ...item.cabinetProps, servedByColumnHeadId: headId }
    changed += 1
  }
  return changed
}
