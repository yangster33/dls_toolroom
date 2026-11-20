/**
 * 实时净距标尺（对标 DC Designer 的 drawLiveDims / drawWallDims）。
 *
 * 两套：
 * - 红色（near）：放置/拖动时，与被参照对象最近邻居的 X 向、Y 向净距；
 * - 蓝色（wall）：同一对象到房间四周墙内表面的净距。
 *
 * 与 DC 的口径一致：
 * - 投影重叠时标注线就是垂足连线（ext=false）；对角分布时垂足在真实边上、标注线取两端中点（ext=true）；
 * - 每个方向取 gap 最小的候选，相贴（gap=0）也算有效值（"已贴齐"要看得见）；
 * - 对象越出该方向墙内表面时该方向不画（负值会误导）。
 */
import type { Point } from '../types'
import type { BBox } from './types'

export type LiveTone = 'near' | 'wall'

export interface LiveDim {
  key: string
  /** true：水平标注线（测 X 向净距）；false：垂直标注线（测 Y 向净距） */
  horiz: boolean
  /** 垂足 A（被参照对象轮廓上） */
  a: Point
  /** 垂足 B（邻居/墙面上） */
  b: Point
  /** 标注线坐标：horiz 时为 y，否则为 x */
  dim: number
  /** 净距 mm（0 = 相贴） */
  gap: number
  /** 需要把垂足向标注线正交延长（对角分布） */
  ext: boolean
  tone: LiveTone
}

interface RawDim {
  horiz: boolean
  a: Point
  b: Point
  dim: number
  gap: number
  ext: boolean
}

/** X 向净距几何（Y 投影重叠走垂足连线，否则按包围盒边距 + 对角延长）。 */
function horizontalDim(A: BBox, B: BBox): RawDim | null {
  const lo = Math.max(A.minY, B.minY)
  const hi = Math.min(A.maxY, B.maxY)
  if (hi > lo) {
    const y = (lo + hi) / 2
    if (A.maxX <= B.minX) {
      return {
        horiz: true,
        gap: B.minX - A.maxX,
        a: { x: A.maxX, y },
        b: { x: B.minX, y },
        dim: y,
        ext: false,
      }
    }
    if (B.maxX <= A.minX) {
      return {
        horiz: true,
        gap: A.minX - B.maxX,
        a: { x: A.minX, y },
        b: { x: B.maxX, y },
        dim: y,
        ext: false,
      }
    }
    return null
  }
  let xa = 0
  let xb = 0
  let gap = 0
  if (A.maxX <= B.minX) {
    gap = B.minX - A.maxX
    xa = A.maxX
    xb = B.minX
  } else if (B.maxX <= A.minX) {
    gap = A.minX - B.maxX
    xa = A.minX
    xb = B.maxX
  } else {
    return null
  }
  const bAbove = B.minY >= A.maxY
  const ya = bAbove ? A.maxY : A.minY
  const yb = bAbove ? B.minY : B.maxY
  return {
    horiz: true,
    gap,
    a: { x: xa, y: ya },
    b: { x: xb, y: yb },
    dim: (ya + yb) / 2,
    ext: true,
  }
}

function swapBox(box: BBox): BBox {
  return {
    minX: box.minY,
    minY: box.minX,
    maxX: box.maxY,
    maxY: box.maxX,
    width: box.height,
    height: box.width,
  }
}

/** 两对象净距：h = X 向，v = Y 向（任一方向投影重叠则该方向为 null）。 */
export function pairDims(
  A: BBox,
  B: BBox,
  prefix = 'near',
): { h: LiveDim | null; v: LiveDim | null } {
  const h = horizontalDim(A, B)
  const rawV = horizontalDim(swapBox(A), swapBox(B))
  const v = rawV
    ? {
        horiz: false,
        gap: rawV.gap,
        a: { x: rawV.a.y, y: rawV.a.x },
        b: { x: rawV.b.y, y: rawV.b.x },
        dim: rawV.dim,
        ext: rawV.ext,
      }
    : null
  return {
    h: h ? { ...h, key: `${prefix}-h`, tone: 'near' } : null,
    v: v ? { ...v, key: `${prefix}-v`, tone: 'near' } : null,
  }
}

/** 与候选集中最近邻居的净距：每个方向各取 gap 最小的一个。 */
export function nearestObjectDims(
  subject: BBox,
  others: readonly BBox[],
  prefix = 'near',
): { h: LiveDim | null; v: LiveDim | null } {
  let h: LiveDim | null = null
  let v: LiveDim | null = null
  for (const other of others) {
    const pair = pairDims(subject, other, prefix)
    if (pair.h && (!h || pair.h.gap < h.gap)) h = pair.h
    if (pair.v && (!v || pair.v.gap < v.gap)) v = pair.v
  }
  return { h, v }
}

/** 到房间四周墙内表面的净距（四个方向，越界方向跳过）。 */
export function wallDims(box: BBox, room: BBox, prefix = 'wall'): LiveDim[] {
  const out: LiveDim[] = []
  const cx = (box.minX + box.maxX) / 2
  const cy = (box.minY + box.maxY) / 2
  const left = box.minX - room.minX
  if (left >= 0) {
    out.push({
      key: `${prefix}-left`,
      horiz: true,
      a: { x: box.minX, y: cy },
      b: { x: room.minX, y: cy },
      dim: cy,
      gap: left,
      ext: false,
      tone: 'wall',
    })
  }
  const right = room.maxX - box.maxX
  if (right >= 0) {
    out.push({
      key: `${prefix}-right`,
      horiz: true,
      a: { x: box.maxX, y: cy },
      b: { x: room.maxX, y: cy },
      dim: cy,
      gap: right,
      ext: false,
      tone: 'wall',
    })
  }
  const bottom = box.minY - room.minY
  if (bottom >= 0) {
    out.push({
      key: `${prefix}-bottom`,
      horiz: false,
      a: { x: cx, y: box.minY },
      b: { x: cx, y: room.minY },
      dim: cx,
      gap: bottom,
      ext: false,
      tone: 'wall',
    })
  }
  const top = room.maxY - box.maxY
  if (top >= 0) {
    out.push({
      key: `${prefix}-top`,
      horiz: false,
      a: { x: cx, y: box.maxY },
      b: { x: cx, y: room.maxY },
      dim: cx,
      gap: top,
      ext: false,
      tone: 'wall',
    })
  }
  return out
}
