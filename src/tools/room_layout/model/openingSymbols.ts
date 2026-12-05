/**
 * 门窗符号几何（局部坐标）。
 *
 * 局部坐标约定：原点在洞口中心（墙线中点），**+x 沿墙方向**，**+y 朝外**
 * （即洞口法线方向，与 `RoomCanvas` 里 `openingFrame` 的 `sign * normal` 一致）。
 * 墙体厚度方向为 y ∈ [0, thickness]；朝房间内是 y < 0。
 *
 * 只产出几何，线宽、虚线、字号由渲染层按屏幕尺度处理（`ScreenSpace`）。
 * 纯函数，便于单测。
 */
import type { OpeningKind, OpeningSide, OpeningSwing } from './types'
import type { Point } from '../types'

export interface LocalLine {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface LocalPolyline {
  points: Point[]
}

export interface OpeningSymbolSpec {
  kind: OpeningKind
  /** 洞宽（mm） */
  width: number
  /** 墙厚（mm） */
  thickness: number
  swing?: OpeningSwing
  side?: OpeningSide
}

export interface OpeningSymbolGeometry {
  /** 洞口面板（覆盖墙厚） */
  panel: { x: number; y: number; w: number; h: number }
  /** 直线：门扇、滑轨、卷帘斜线、固定窗分隔 */
  lines: LocalLine[]
  /** 开启弧（折线近似，避免 A 命令的 sweep 方向坑） */
  arcs: LocalPolyline[]
  /** 箭头（滑动门方向） */
  arrows: LocalPolyline[]
}

const ARC_STEPS = 24

function arcPoints(
  cx: number,
  cy: number,
  radius: number,
  fromDeg: number,
  toDeg: number,
): Point[] {
  const points: Point[] = []
  for (let index = 0; index <= ARC_STEPS; index += 1) {
    const t = fromDeg + ((toDeg - fromDeg) * index) / ARC_STEPS
    const rad = (t * Math.PI) / 180
    points.push({ x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) })
  }
  return points
}

function arrowHead(tip: Point, direction: Point, size: number): LocalPolyline {
  const back = { x: tip.x - direction.x * size, y: tip.y - direction.y * size }
  const side = { x: -direction.y, y: direction.x }
  const half = size * 0.42
  return {
    points: [
      { x: tip.x, y: tip.y },
      { x: back.x + side.x * half, y: back.y + side.y * half },
      { x: back.x - side.x * half, y: back.y - side.y * half },
    ],
  }
}

/**
 * 开启弧：合页在洞口端，半径 = 扇宽。
 * 左开从洞口另一端（0°）扫到门扇（±90°），右开从 180° 扫到 180∓90°。
 */
function swingArc(
  openingWidth: number,
  leafWidth: number,
  at: OpeningSwing,
  inward: boolean,
): { arc: LocalPolyline; leaf: LocalLine } {
  const hingeX = at === 'left' ? -openingWidth / 2 : openingWidth / 2
  const sign = inward ? -1 : 1
  if (at === 'left') {
    return {
      arc: { points: arcPoints(hingeX, 0, leafWidth, 0, sign * 90) },
      leaf: { x1: hingeX, y1: 0, x2: hingeX, y2: sign * leafWidth },
    }
  }
  return {
    arc: { points: arcPoints(hingeX, 0, leafWidth, 180, 180 - sign * 90) },
    leaf: { x1: hingeX, y1: 0, x2: hingeX, y2: sign * leafWidth },
  }
}

export function openingSymbol(spec: OpeningSymbolSpec): OpeningSymbolGeometry {
  const width = Math.max(100, spec.width)
  const thickness = Math.max(60, spec.thickness)
  const swing: OpeningSwing = spec.swing ?? 'left'
  const inward = (spec.side ?? 'in') === 'in'
  const half = width / 2
  const panel = { x: -half, y: 0, w: width, h: thickness }
  const geometry: OpeningSymbolGeometry = { panel, lines: [], arcs: [], arrows: [] }

  const addSwing = (leafWidth: number, at: OpeningSwing, withLeaf: boolean): void => {
    const symbol = swingArc(width, leafWidth, at, inward)
    geometry.arcs.push(symbol.arc)
    if (withLeaf) geometry.lines.push(symbol.leaf)
  }

  switch (spec.kind) {
    case 'door-single': {
      addSwing(width, swing, true)
      break
    }
    case 'door-double': {
      // 两扇各半宽，合页在洞口两端
      addSwing(width / 2, 'left', true)
      addSwing(width / 2, 'right', true)
      break
    }
    case 'window-casement': {
      // 平开窗只画开启弧，没有门扇
      addSwing(width, swing, false)
      break
    }
    case 'door-rolling': {
      const count = 4
      for (let index = 0; index < count; index += 1) {
        const x = -half + (width * (index + 0.15)) / count
        geometry.lines.push({ x1: x, y1: 0, x2: x + width / 14, y2: thickness })
      }
      break
    }
    case 'door-sliding': {
      // 两段错位滑轨 + 指向开启侧的箭头
      geometry.lines.push({ x1: -half, y1: thickness / 3, x2: 0, y2: thickness / 3 })
      geometry.lines.push({ x1: 0, y1: (thickness * 2) / 3, x2: half, y2: (thickness * 2) / 3 })
      const targetX = swing === 'left' ? -half : half
      const direction = { x: swing === 'left' ? -1 : 1, y: 0 }
      geometry.arrows.push(arrowHead({ x: targetX, y: thickness / 2 }, direction, width / 8))
      break
    }
    case 'window-sliding': {
      geometry.lines.push({ x1: -half, y1: thickness / 3, x2: half * 0.1, y2: thickness / 3 })
      geometry.lines.push({
        x1: -half * 0.1,
        y1: (thickness * 2) / 3,
        x2: half,
        y2: (thickness * 2) / 3,
      })
      break
    }
    case 'window-fixed': {
      geometry.lines.push({ x1: 0, y1: 0, x2: 0, y2: thickness })
      break
    }
    case 'feeder-window':
    default: {
      // 外墙洞：只有洞口面板，虚线样式由渲染层决定
      break
    }
  }

  return geometry
}

/** 该类型是否带开启弧（用于渲染层决定是否画弧、面板里是否显示开向控件）。 */
export function hasSwingSymbol(kind: OpeningKind): boolean {
  return kind === 'door-single' || kind === 'door-double' || kind === 'window-casement'
}
