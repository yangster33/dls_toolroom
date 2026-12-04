/**
 * 十字光标射线：从光标向四个方向发射，遇到墙或实体（设备/行带/柱/禁布/楼梯）就**停住**，
 * 不再穿透过去。没有遮挡的方向延伸到当前视口边缘。
 *
 * 为什么单独一个纯函数：射线遮挡是纯几何，画布只负责把场景拆成"墙环 + 实体包围盒"，
 * 这样可以直接单测（墙、盒子、起点在盒子里、射线擦过盒子角等）。
 */
import type { Point } from '../types'
import type { BBox } from './types'

export type RayDir = 'left' | 'right' | 'up' | 'down'

export interface CrosshairRay {
  dir: RayDir
  from: Point
  to: Point
  /** 是否被墙/实体挡住（false = 一直延伸到视口边缘） */
  blocked: boolean
}

export interface RayBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface RayObstacles {
  /** 墙环（房间轮廓 + 洞），按线段求交 */
  walls?: Point[][]
  /** 实体包围盒（设备/行带/柱/禁布/楼梯） */
  boxes?: BBox[]
}

const EPS = 1e-6

/** 射线与一条线段求交，返回沿射线方向的非负距离；不相交/相交在身后返回 null。 */
function hitSegment(origin: Point, dir: RayDir, a: Point, b: Point): number | null {
  if (dir === 'left' || dir === 'right') {
    const dy = b.y - a.y
    if (Math.abs(dy) < EPS) {
      // 与射线平行的水平墙段：共线才算挡住（取最近端点）
      if (Math.abs(a.y - origin.y) > EPS) return null
      const x = dir === 'right' ? Math.min(a.x, b.x) : Math.max(a.x, b.x)
      const distance = dir === 'right' ? x - origin.x : origin.x - x
      return distance > EPS ? distance : null
    }
    const t = (origin.y - a.y) / dy
    if (t < -EPS || t > 1 + EPS) return null
    const x = a.x + t * (b.x - a.x)
    const distance = dir === 'right' ? x - origin.x : origin.x - x
    return distance > EPS ? distance : null
  }
  const dx = b.x - a.x
  if (Math.abs(dx) < EPS) {
    // 与射线平行的竖直墙段：共线才算挡住
    if (Math.abs(a.x - origin.x) > EPS) return null
    const y = dir === 'up' ? Math.min(a.y, b.y) : Math.max(a.y, b.y)
    const distance = dir === 'up' ? origin.y - y : y - origin.y
    return distance > EPS ? distance : null
  }
  const t = (origin.x - a.x) / dx
  if (t < -EPS || t > 1 + EPS) return null
  const y = a.y + t * (b.y - a.y)
  const distance = dir === 'up' ? origin.y - y : y - origin.y
  return distance > EPS ? distance : null
}

/** 射线与包围盒求交；起点在盒子里返回 0（该方向不画）。 */
function hitBox(origin: Point, dir: RayDir, box: BBox): number | null {
  const inside =
    origin.x >= box.minX && origin.x <= box.maxX && origin.y >= box.minY && origin.y <= box.maxY
  if (inside) return 0
  if (dir === 'left' || dir === 'right') {
    if (origin.y < box.minY || origin.y > box.maxY) return null
    if (dir === 'right') {
      if (box.minX <= origin.x) return null
      return box.minX - origin.x
    }
    if (box.maxX >= origin.x) return null
    return origin.x - box.maxX
  }
  if (origin.x < box.minX || origin.x > box.maxX) return null
  if (dir === 'up') {
    if (box.maxY >= origin.y) return null
    return origin.y - box.maxY
  }
  if (box.minY <= origin.y) return null
  return box.minY - origin.y
}

function limitOf(origin: Point, dir: RayDir, bounds: RayBounds): number {
  if (dir === 'left') return origin.x - bounds.minX
  if (dir === 'right') return bounds.maxX - origin.x
  if (dir === 'up') return origin.y - bounds.minY
  return bounds.maxY - origin.y
}

function pointAt(origin: Point, dir: RayDir, distance: number): Point {
  if (dir === 'left') return { x: origin.x - distance, y: origin.y }
  if (dir === 'right') return { x: origin.x + distance, y: origin.y }
  if (dir === 'up') return { x: origin.x, y: origin.y - distance }
  return { x: origin.x, y: origin.y + distance }
}

const DIRECTIONS: RayDir[] = ['left', 'right', 'up', 'down']

/** 起点在盒子里时，沿该方向到盒子边界的距离（不在盒子里返回 0）。 */
function exitDistance(box: BBox, origin: Point, dir: RayDir): number {
  const inside =
    origin.x >= box.minX && origin.x <= box.maxX && origin.y >= box.minY && origin.y <= box.maxY
  if (!inside) return 0
  if (dir === 'right') return box.maxX - origin.x
  if (dir === 'left') return origin.x - box.minX
  if (dir === 'up') return origin.y - box.minY
  return box.maxY - origin.y
}

/**
 * 四个方向的遮挡射线。起点落在实体里时该方向不返回（等于被"包住"），
 * 全部被包住时返回空数组。
 *
 * `originBox` 是"正在拖动/放置的对象自身"：射线从它的边界出发，
 * 避免十字光标从预览框内部穿过去。
 */
export function crosshairRays(
  origin: Point,
  bounds: RayBounds,
  obstacles: RayObstacles = {},
  originBox?: BBox,
): CrosshairRay[] {
  const rays: CrosshairRay[] = []
  const walls = obstacles.walls ?? []
  const boxes = obstacles.boxes ?? []

  for (const dir of DIRECTIONS) {
    const limit = limitOf(origin, dir, bounds)
    if (!(limit > 0.5)) continue
    let best = limit
    let blocked = false

    for (const ring of walls) {
      for (let index = 0; index < ring.length; index += 1) {
        const start = ring[index]!
        const end = ring[(index + 1) % ring.length]!
        const distance = hitSegment(origin, dir, start, end)
        if (distance !== null && distance <= best + EPS) {
          best = Math.min(best, distance)
          blocked = true
        }
      }
    }
    for (const box of boxes) {
      const distance = hitBox(origin, dir, box)
      if (distance === null) continue
      if (distance <= 0.5) {
        // 起点就在这个实体里：这个方向整根不画
        best = 0
        blocked = true
        break
      }
      if (distance <= best + EPS) {
        best = Math.min(best, distance)
        blocked = true
      }
    }
    if (best <= 0.5) continue
    const startOffset = originBox ? exitDistance(originBox, origin, dir) : 0
    // 自身预览已经顶到遮挡物/视口边缘：该方向没有可画的射线
    if (startOffset >= best - 0.5) continue
    rays.push({
      dir,
      from: pointAt(origin, dir, startOffset),
      to: pointAt(origin, dir, best),
      blocked,
    })
  }
  return rays
}
