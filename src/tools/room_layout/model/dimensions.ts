/**
 * 工程标注图元：尺寸线 + 延长线 + 箭头 + 文字。
 *
 * 只产出**世界坐标**几何，屏幕尺度由调用方换算（`ScreenSpace.px()`），
 * 这样同一套几何既能给交互画布用（屏幕恒定），也能给导出图纸用（图面 mm）。
 *
 * 建筑制图习惯（本项目的默认口径）：
 * - 尺寸线与被测线段平行，按法向偏移；
 * - 两端画**延长线**（从被量点引出，越过尺寸线一小段），而不是穿过式斜杠；
 * - 箭头为实心三角，尖端落在尺寸线端点、指向外侧；
 * - 文字沿尺寸线方向、翻正到 -90°~90°，置于尺寸线上方 textGap 处。
 */
import type { Point } from '../types'

export interface Segment {
  start: Point
  end: Point
}

export interface DimensionArrow {
  points: Point[]
}

export interface DimensionGeometry {
  key: string
  label: string
  /** 尺寸线 */
  line: Segment
  /** 延长线（被量点 → 越过尺寸线） */
  extensions: Segment[]
  /** 箭头（实心三角） */
  arrows: DimensionArrow[]
  /** 文字位置与旋转角（已翻正） */
  text: { at: Point; angle: number }
}

export interface LinearDimensionSpec {
  key: string
  /** 被测线段起点（世界坐标） */
  start: Point
  /** 被测线段终点（世界坐标） */
  end: Point
  /** 尺寸线法向偏移（世界单位；调用方用 px() 换算） */
  offset: number
  label: string
  /** 法向参考点：法向指向远离该点的一侧（一般传房间质心） */
  toward?: Point
  /** 延长线越过尺寸线的长度（世界单位） */
  beyond?: number
  /** 箭头长度（世界单位） */
  arrowSize?: number
  /** 文字与尺寸线的间距（世界单位） */
  textGap?: number
}

const EPS = 1e-9

/** 线段的单位方向；零长度退化为 +X。 */
export function directionOf(start: Point, end: Point): Point {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  if (length < EPS) return { x: 1, y: 0 }
  return { x: dx / length, y: dy / length }
}

/** 左法向（逆时针 90°）。 */
export function perpendicular(direction: Point): Point {
  return { x: -direction.y, y: direction.x }
}

/**
 * 文字旋转角压到 `[-90, 90)`（正向可读），避免倒字。
 *
 * 区间取左闭右开是刻意的：竖直方向（±90°）**统一落到 -90°**，即逆时针 90°。
 * 否则同一条竖墙，画在朝下方向时文字顺时针、朝上时逆时针，看起来"一会儿
 * 正一会儿反"。标注与角度标注共用同一口径。
 */
export function readableAngle(angle: number): number {
  let value = angle
  while (value >= 90) value -= 180
  while (value < -90) value += 180
  return value
}

function arrowAt(tip: Point, inward: Point, size: number): DimensionArrow {
  const half = size * 0.38
  const back = { x: tip.x + inward.x * size, y: tip.y + inward.y * size }
  const side = perpendicular(inward)
  return {
    points: [
      { x: tip.x, y: tip.y },
      { x: back.x + side.x * half, y: back.y + side.y * half },
      { x: back.x - side.x * half, y: back.y - side.y * half },
    ],
  }
}

export function linearDimension(spec: LinearDimensionSpec): DimensionGeometry {
  const start = spec.start
  const end = spec.end
  const dir = directionOf(start, end)
  let normal = perpendicular(dir)

  if (spec.toward) {
    const midX = (start.x + end.x) / 2
    const midY = (start.y + end.y) / 2
    const toRef = { x: spec.toward.x - midX, y: spec.toward.y - midY }
    if (normal.x * toRef.x + normal.y * toRef.y > 0) normal = { x: -normal.x, y: -normal.y }
  }

  const offset = Number.isFinite(spec.offset) ? spec.offset : 0
  const beyond = Math.max(0, Number.isFinite(spec.beyond ?? 0) ? (spec.beyond ?? 0) : 0)
  const arrowSize = Math.max(0, Number.isFinite(spec.arrowSize ?? 0) ? (spec.arrowSize ?? 0) : 0)
  const textGap = Number.isFinite(spec.textGap ?? 0) ? (spec.textGap ?? 0) : 0

  const lineStart = { x: start.x + normal.x * offset, y: start.y + normal.y * offset }
  const lineEnd = { x: end.x + normal.x * offset, y: end.y + normal.y * offset }

  const extensions: Segment[] =
    offset === 0 && beyond === 0
      ? []
      : [
          {
            start: { x: start.x, y: start.y },
            end: {
              x: lineStart.x + normal.x * beyond,
              y: lineStart.y + normal.y * beyond,
            },
          },
          {
            start: { x: end.x, y: end.y },
            end: {
              x: lineEnd.x + normal.x * beyond,
              y: lineEnd.y + normal.y * beyond,
            },
          },
        ]

  const arrows: DimensionArrow[] =
    arrowSize > 0
      ? [arrowAt(lineStart, dir, arrowSize), arrowAt(lineEnd, { x: -dir.x, y: -dir.y }, arrowSize)]
      : []

  const midX = (lineStart.x + lineEnd.x) / 2
  const midY = (lineStart.y + lineEnd.y) / 2

  return {
    key: spec.key,
    label: spec.label,
    line: { start: lineStart, end: lineEnd },
    extensions,
    arrows,
    text: {
      at: { x: midX + normal.x * textGap, y: midY + normal.y * textGap },
      angle: readableAngle((Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI),
    },
  }
}

/** 标注层级：外圈总尺寸 > 分段尺寸，用于挑是否画粗线。 */
export interface DimensionDrawOptions {
  major?: boolean
  parentKey?: string
}
