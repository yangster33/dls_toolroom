/**
 * 十字光标测距：光标每移动一格，给出"左 / 右 / 上 / 下"四个方向最近的参考线距离。
 *
 * 参考线来自吸附候选（墙、辅助线、设备边/中线、行带边），与吸附同一套数据，
 * 所以吸到哪条线，标出来的就是到哪条线的距离——不会出现"吸了但读数对不上"。
 */
import type { Point } from '../types'

export type RulerDir = 'left' | 'right' | 'up' | 'down'

export interface RulerMark {
  dir: RulerDir
  /** 净距 mm（≥0） */
  gap: number
  /** 参考线上的点 */
  from: Point
  /** 光标点 */
  to: Point
}

interface AxisLine {
  value: number
}

export interface AxisLines {
  x: AxisLine[]
  y: AxisLine[]
}

/** 四个方向各取最近一条参考线；没有参考线的方向不返回。 */
export function rulersAt(point: Point, lines: AxisLines): RulerMark[] {
  let left: number | null = null
  let right: number | null = null
  let up: number | null = null
  let down: number | null = null

  for (const line of lines.x) {
    if (!Number.isFinite(line.value)) continue
    if (line.value <= point.x - 0.5) {
      left = left === null ? line.value : Math.max(left, line.value)
    } else if (line.value >= point.x + 0.5) {
      right = right === null ? line.value : Math.min(right, line.value)
    }
  }
  for (const line of lines.y) {
    if (!Number.isFinite(line.value)) continue
    if (line.value <= point.y - 0.5) {
      up = up === null ? line.value : Math.max(up, line.value)
    } else if (line.value >= point.y + 0.5) {
      down = down === null ? line.value : Math.min(down, line.value)
    }
  }

  const marks: RulerMark[] = []
  if (left !== null) {
    marks.push({
      dir: 'left',
      gap: point.x - left,
      from: { x: left, y: point.y },
      to: { ...point },
    })
  }
  if (right !== null) {
    marks.push({
      dir: 'right',
      gap: right - point.x,
      from: { x: right, y: point.y },
      to: { ...point },
    })
  }
  if (up !== null) {
    marks.push({ dir: 'up', gap: point.y - up, from: { x: point.x, y: up }, to: { ...point } })
  }
  if (down !== null) {
    marks.push({
      dir: 'down',
      gap: down - point.y,
      from: { x: point.x, y: down },
      to: { ...point },
    })
  }
  return marks
}

/** 方向箭头（标签前缀） */
export function rulerArrow(dir: RulerDir): string {
  return dir === 'left' ? '←' : dir === 'right' ? '→' : dir === 'up' ? '↑' : '↓'
}
