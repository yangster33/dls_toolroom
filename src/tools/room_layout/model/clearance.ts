/**
 * 净距计算（校核用）：轴对齐包围盒之间的净距、对象朝向面的走廊净距、到房间内表面的净距。
 *
 * 为什么单独一个文件：画布里的净距标注是"选中项"视角的展示逻辑（`canvas/RoomCanvas.vue`），
 * 校核需要的是"每个对象 × 每个方向"的可计算量，且要能被单测直接调用。
 * 两者口径必须一致，所以几何基础统一放到这里（画布继续用自己那份，后续可迁过来）。
 *
 * 口径约定（与 GB 常用做法一致）：
 * - 净距为**内表面到内表面**的最小距离；相交或贴合记 0（重叠另由 overlap 规则报）；
 * - 房间按**内空包围盒**取近似（矩形精确，L 形为外接矩形近似），与标尺/面积口径一致；
 * - 只有 90° 倍数的朝向有明确正/背/左/右；其它角度返回 null，由调用方跳过。
 */
import type { BBox } from './types'
import type { Point, Rect } from '../types'
import { bboxOfPoints, polygonOfRect } from './geom'
import type { RoomModel } from '../engine/room'

export type Face = 'front' | 'back' | 'left' | 'right'
export type Axis = 'x' | 'y'

export interface FaceGap {
  /** 净距 mm（≥0） */
  gap: number
  /** 遮挡对象 id；null 表示受制于墙 */
  id: string | null
  source: 'object' | 'wall'
  /** 遮挡对象朝向该面的最近边（用于画标注） */
  at?: Point
}

interface DirSpec {
  axis: Axis
  sign: 1 | -1
}

/** 朝向表：rotation 0=正面朝北(+Y)，90=朝东(+X)，180=朝南(-Y)，270=朝西(-X)。 */
export function faceDirs(rotation: number): Record<Face, DirSpec> | null {
  const r = ((Math.round(rotation || 0) % 360) + 360) % 360
  switch (r) {
    case 0:
      return {
        front: { axis: 'y', sign: 1 },
        back: { axis: 'y', sign: -1 },
        left: { axis: 'x', sign: -1 },
        right: { axis: 'x', sign: 1 },
      }
    case 90:
      return {
        front: { axis: 'x', sign: 1 },
        back: { axis: 'x', sign: -1 },
        left: { axis: 'y', sign: 1 },
        right: { axis: 'y', sign: -1 },
      }
    case 180:
      return {
        front: { axis: 'y', sign: -1 },
        back: { axis: 'y', sign: 1 },
        left: { axis: 'x', sign: 1 },
        right: { axis: 'x', sign: -1 },
      }
    case 270:
      return {
        front: { axis: 'x', sign: -1 },
        back: { axis: 'x', sign: 1 },
        left: { axis: 'y', sign: -1 },
        right: { axis: 'y', sign: 1 },
      }
    default:
      return null
  }
}

/** 矩形（可旋转，`rect` 为左上角 + 宽高）→ 世界轴对齐包围盒。 */
export function boxOf(rect: Rect, rotation = 0): BBox {
  if (!rotation) {
    return {
      minX: rect.x,
      minY: rect.y,
      maxX: rect.x + rect.w,
      maxY: rect.y + rect.h,
      width: rect.w,
      height: rect.h,
    }
  }
  return bboxOfPoints(polygonOfRect(rect, rotation))
}

/** 两个包围盒在指定轴上的净距（正数=分开，0=贴合或相交）。 */
export function axisGap(a: BBox, b: BBox, axis: Axis, sign: 1 | -1): number {
  if (axis === 'x') {
    return sign > 0 ? Math.max(0, b.minX - a.maxX) : Math.max(0, a.minX - b.maxX)
  }
  return sign > 0 ? Math.max(0, b.minY - a.maxY) : Math.max(0, a.minY - b.maxY)
}

/** 两个包围盒在垂直轴上的投影重叠长度（≤0 表示斜对着，不构成遮挡）。 */
export function perpendicularOverlap(a: BBox, b: BBox, axis: Axis): number {
  if (axis === 'x') return Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY)
  return Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)
}

/** 到房间内空包围盒某一侧的净距（负值=越界，由 outRoom 规则负责，这里夹到 0）。 */
export function wallGapOf(box: BBox, room: Pick<RoomModel, 'bbox'>, dir: DirSpec): number {
  const inner = room.bbox
  if (dir.axis === 'x') {
    return dir.sign > 0 ? Math.max(0, inner.maxX - box.maxX) : Math.max(0, box.minX - inner.minX)
  }
  return dir.sign > 0 ? Math.max(0, inner.maxY - box.maxY) : Math.max(0, box.minY - inner.minY)
}

export interface FaceSubject {
  id: string
  rect: Rect
  rotation?: number
}

export interface FaceObstacle extends FaceSubject {
  type?: string
}

export interface FaceGapOptions {
  /** 不参与遮挡的对象类型（如地面风口与地面齐平） */
  ignoreTypes?: readonly string[]
  /** 走廊判定容差（mm），默认 1mm */
  corridorTolerance?: number
}

/**
 * 某对象朝指定面的净距：该方向"走廊内"最近遮挡物与本方向墙面净距取较小者。
 * 走廊 = 与该对象在垂直轴上的投影有重叠（>`corridorTolerance`），斜对着的不算遮挡。
 */
export function faceGap(
  subject: FaceSubject,
  obstacles: readonly FaceObstacle[],
  room: Pick<RoomModel, 'bbox'>,
  face: Face,
  options: FaceGapOptions = {},
): FaceGap | null {
  const dirs = faceDirs(subject.rotation ?? 0)
  if (!dirs) return null
  const dir = dirs[face]
  const tolerance = options.corridorTolerance ?? 1
  const ignore = new Set(options.ignoreTypes ?? [])
  const self = boxOf(subject.rect, subject.rotation ?? 0)
  let best: FaceGap | null = null
  for (const other of obstacles) {
    if (other.id === subject.id) continue
    if (other.type && ignore.has(other.type)) continue
    const box = boxOf(other.rect, other.rotation ?? 0)
    // 必须在该方向的半平面内（中心在正侧）
    const centerA = dir.axis === 'x' ? (self.minX + self.maxX) / 2 : (self.minY + self.maxY) / 2
    const centerB = dir.axis === 'x' ? (box.minX + box.maxX) / 2 : (box.minY + box.maxY) / 2
    if ((centerB - centerA) * dir.sign <= 0) continue
    if (perpendicularOverlap(self, box, dir.axis) <= tolerance) continue
    const gap = axisGap(self, box, dir.axis, dir.sign)
    if (!best || gap < best.gap) best = { gap, id: other.id, source: 'object' }
  }
  const wall = wallGapOf(self, room, dir)
  if (!best || wall < best.gap) best = { gap: wall, id: null, source: 'wall' }
  return best
}

/** 两个任意对象之间的最小净距（X/Y 分别返回），用于双选正交标尺与报告。 */
export function pairGap(
  a: FaceSubject,
  b: FaceSubject,
): { x: number; y: number; cx: number; cy: number } {
  const ba = boxOf(a.rect, a.rotation ?? 0)
  const bb = boxOf(b.rect, b.rotation ?? 0)
  const x = bb.minX >= ba.maxX ? bb.minX - ba.maxX : ba.minX >= bb.maxX ? ba.minX - bb.maxX : 0
  const y = bb.minY >= ba.maxY ? bb.minY - ba.maxY : ba.minY >= bb.maxY ? ba.minY - bb.maxY : 0
  const cx = (ba.minX + ba.maxX) / 2
  const cy = (ba.minY + ba.maxY) / 2
  return { x, y, cx, cy }
}
