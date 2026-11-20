/**
 * 楼层、楼梯、门窗的纯函数。
 *
 * 约定（见 plan/2026-11-14-tool28-step1-room-plan.md）：
 * - `levels` 是唯一真相，`room.outline` 只是 `levels[0].outline` 的别名；
 * - 只有当前层参与 compute()，其他层只存轮廓/楼梯/门窗；
 * - 楼梯/门窗不进 doc.items，避免污染阶段归属。
 */
import type { Point, Rect } from '../types'
import { distancePointToSegment, polygonArea } from './geom'
import type {
  LayoutDoc,
  LayoutItem,
  Level,
  OpeningItem,
  OpeningKind,
  StairItem,
} from './types'

export const DEFAULT_LEVEL_HEIGHT = 4000
export const DEFAULT_WALL_THICKNESS = 240
export const DEFAULT_STAIR_WIDTH = 1200
export const DEFAULT_STAIR_SIZE = 2400
export const OPENING_WIDTHS: Record<OpeningKind, number> = {
  'door-single': 900,
  'door-double': 1500,
  'door-rolling': 3000,
  'door-sliding': 1500,
  'window-sliding': 1200,
  'window-casement': 900,
  'window-fixed': 1200,
  'feeder-window': 600,
}

export const OPENING_LABELS: Record<OpeningKind, string> = {
  'door-single': '单开门',
  'door-double': '双开门',
  'door-rolling': '卷帘门',
  'door-sliding': '滑动门',
  'window-sliding': '推拉窗',
  'window-casement': '平开窗',
  'window-fixed': '固定窗',
  'feeder-window': '外墙洞',
}

/** 是否有"开启弧"（单开/双开/平开） */
export const SWING_OPENING_KINDS: OpeningKind[] = [
  'door-single',
  'door-double',
  'window-casement',
]

export const SCENE_OPENING_KINDS: OpeningKind[] = [
  'door-single',
  'door-double',
  'door-rolling',
  'door-sliding',
  'window-sliding',
  'window-casement',
  'window-fixed',
  'feeder-window',
]

/** 旧文档兼容：door / window 落到默认子类型 */
export function normalizeOpeningKind(value: unknown): OpeningKind {
  if (value === 'door') return 'door-single'
  if (value === 'window') return 'window-sliding'
  return SCENE_OPENING_KINDS.includes(value as OpeningKind)
    ? (value as OpeningKind)
    : 'door-single'
}

/** 属性面板里的分组（门 / 窗 / 洞） */
export const OPENING_KIND_GROUPS: Array<{ label: string; kinds: OpeningKind[] }> = [
  {
    label: '门',
    kinds: ['door-single', 'door-double', 'door-rolling', 'door-sliding'],
  },
  {
    label: '窗',
    kinds: ['window-sliding', 'window-casement', 'window-fixed'],
  },
  { label: '洞', kinds: ['feeder-window'] },
]

/** 门窗离墙超过该距离（mm）视为不可放置。 */
export const MAX_OPENING_WALL_DISTANCE = 600
/** 门窗最小洞宽（mm）。 */
export const MIN_OPENING_WIDTH = 300
/** 门窗洞口距墙角的最小净距（mm）。 */
export const OPENING_EDGE_MARGIN = 100

export function levelById(doc: LayoutDoc, id: string | undefined): Level | undefined {
  if (!id) return undefined
  return doc.levels.find((level) => level.id === id)
}

/** 当前层：显式 levelId → doc.activeLevelId → 第一层。 */
export function activeLevel(doc: LayoutDoc, levelId?: string): Level {
  return levelById(doc, levelId) ?? levelById(doc, doc.activeLevelId) ?? doc.levels[0]!
}

export function levelOutline(doc: LayoutDoc, levelId?: string): Point[] {
  return activeLevel(doc, levelId).outline
}

export function itemLevelId(doc: LayoutDoc, item: LayoutItem): string {
  const first = doc.levels[0]?.id ?? 'L1'
  return levelById(doc, item.levelId)?.id ?? first
}

/** 改某一层轮廓，同时同步 room.outline 别名。 */
export function setLevelOutline(doc: LayoutDoc, points: Point[], levelId?: string): void {
  const level = levelById(doc, levelId ?? doc.activeLevelId) ?? doc.levels[0]!
  level.outline = points.map((point) => ({ ...point }))
  const anchor = doc.levels[0]!
  doc.room.outline = anchor.outline.map((point) => ({ ...point }))
}

export function levelArea(level: Level): number {
  return polygonArea(level.outline)
}

/** 楼层洞环（楼板洞/井道），缺省空数组。 */
export function levelHoles(level: Level): Point[][] {
  return Array.isArray(level.voids) ? level.voids : []
}

export function nextLevelId(doc: LayoutDoc): string {
  const used = new Set(doc.levels.map((level) => level.id))
  for (let index = 1; index < 100; index += 1) {
    const id = `L${index}`
    if (!used.has(id)) return id
  }
  return `L${doc.levels.length + 1}`
}

export function nextLevelName(doc: LayoutDoc): string {
  const used = new Set(doc.levels.map((level) => level.name))
  for (let index = 1; index < 100; index += 1) {
    const name = `${index}F`
    if (!used.has(name)) return name
  }
  return `${doc.levels.length + 1}F`
}

export function nextLevelElevation(doc: LayoutDoc): number {
  let elevation = 0
  for (const level of doc.levels) {
    elevation = Math.max(elevation, level.elevation + level.height)
  }
  return elevation
}

/** 新建一层：默认复制参考层轮廓（没有参考层时用当前层）。 */
export function createLevel(doc: LayoutDoc, fromLevelId?: string): Level {
  const source = levelById(doc, fromLevelId) ?? doc.levels[0]
  const outline = source ? source.outline : []
  const sourceFloor = source?.floor
  return {
    id: nextLevelId(doc),
    name: nextLevelName(doc),
    elevation: nextLevelElevation(doc),
    height: source?.height ?? DEFAULT_LEVEL_HEIGHT,
    outline: outline.map((point) => ({ ...point })),
    wallThickness: source?.wallThickness ?? DEFAULT_WALL_THICKNESS,
    voids: [],
    // 2F 继承 1F 的地板参数（高度/板块/承载/损耗），不铺区不继承。
    floor: sourceFloor
      ? { ...sourceFloor, panel: { ...sourceFloor.panel }, areas: [], cutouts: [] }
      : undefined,
  }
}

export function stairsVisibleOn(doc: LayoutDoc, levelId: string): StairItem[] {
  return doc.stairs.filter(
    (stair) =>
      stair.levelId === levelId ||
      stair.fromLevelId === levelId ||
      stair.toLevelId === levelId,
  )
}

export function openingsOnLevel(doc: LayoutDoc, levelId: string): OpeningItem[] {
  return doc.openings.filter((opening) => opening.levelId === levelId)
}

export interface WallEdge {
  index: number
  /** 投影点（在墙边线上） */
  point: Point
  /** 沿墙方向，度 */
  angle: number
  distance: number
  /** 投影点在墙段上的归一化位置 0~1 */
  t: number
  /** 墙段长度 mm */
  length: number
}

/** 最近墙边（含投影点、沿墙方向、点到墙距离）。 */
export function nearestWallEdge(outline: Point[], point: Point): WallEdge | null {
  if (outline.length < 2) return null
  let best: WallEdge | null = null
  for (let index = 0; index < outline.length; index += 1) {
    const start = outline[index]!
    const end = outline[(index + 1) % outline.length]!
    const dx = end.x - start.x
    const dy = end.y - start.y
    const lengthSquared = dx * dx + dy * dy
    if (lengthSquared < 1e-6) continue
    const t = Math.min(
      1,
      Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
    )
    const projected = { x: start.x + t * dx, y: start.y + t * dy }
    const distance = distancePointToSegment(point, start, end)
    if (!best || distance < best.distance) {
      best = {
        index,
        point: projected,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        distance,
        t,
        length: Math.sqrt(lengthSquared),
      }
    }
  }
  return best
}

/** 把点投影到指定墙段，返回归一化位置 t 与投影点。 */
export function projectOnEdge(
  outline: Point[],
  edgeIndex: number,
  point: Point,
): { t: number; point: Point } {
  const start = outline[edgeIndex] ?? outline[0]!
  const end = outline[(edgeIndex + 1) % outline.length] ?? start
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  const t =
    lengthSquared < 1e-6
      ? 0
      : Math.min(
          1,
          Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
        )
  return { t, point: { x: start.x + t * dx, y: start.y + t * dy } }
}

export interface OpeningPlacement {
  point: Point
  angle: number
  width: number
  wallEdgeIndex: number
  valid: boolean
}

/** 在指定墙边按给定洞宽居中放一个洞口；墙段不够长时标为不可放置。 */
export function clampOpeningOnWall(
  outline: Point[],
  edge: WallEdge,
  width: number,
): OpeningPlacement {
  const margin = OPENING_EDGE_MARGIN / edge.length
  const half = width / 2 / edge.length
  const valid = edge.length >= width + OPENING_EDGE_MARGIN * 2
  const t = valid ? Math.min(1 - half - margin, Math.max(half + margin, edge.t)) : 0.5
  const start = outline[edge.index]!
  const end = outline[(edge.index + 1) % outline.length]!
  return {
    point: {
      x: Math.round(start.x + (end.x - start.x) * t),
      y: Math.round(start.y + (end.y - start.y) * t),
    },
    angle: Math.round(edge.angle * 10) / 10,
    width: Math.round(width),
    wallEdgeIndex: edge.index,
    valid,
  }
}

/** 由沿墙拖动的起止位置算洞宽与中心；两端留净距，宽度不足时标为不可放置。 */
export function openingFromSpan(
  outline: Point[],
  edge: WallEdge,
  startT: number,
  endT: number,
): OpeningPlacement {
  const margin = OPENING_EDGE_MARGIN / edge.length
  let a = Math.min(startT, endT)
  let b = Math.max(startT, endT)
  a = Math.min(1 - margin, Math.max(margin, a))
  b = Math.min(1 - margin, Math.max(margin, b))
  const rawWidth = (b - a) * edge.length
  const width = Math.max(MIN_OPENING_WIDTH, Math.min(edge.length - OPENING_EDGE_MARGIN * 2, rawWidth))
  const centerT = Math.min(
    1 - margin - width / 2 / edge.length,
    Math.max(margin + width / 2 / edge.length, (a + b) / 2),
  )
  const start = outline[edge.index]!
  const end = outline[(edge.index + 1) % outline.length]!
  return {
    point: {
      x: Math.round(start.x + (end.x - start.x) * centerT),
      y: Math.round(start.y + (end.y - start.y) * centerT),
    },
    angle: Math.round(edge.angle * 10) / 10,
    width: Math.round(width),
    wallEdgeIndex: edge.index,
    valid: rawWidth >= MIN_OPENING_WIDTH && edge.length >= MIN_OPENING_WIDTH + OPENING_EDGE_MARGIN * 2,
  }
}

export function stairRect(center: Point, size = DEFAULT_STAIR_SIZE): Rect {
  return {
    x: Math.round((center.x - size / 2) / 100) * 100,
    y: Math.round((center.y - size / 2) / 100) * 100,
    w: size,
    h: size,
  }
}

export function stairTargetLevel(doc: LayoutDoc, levelId: string): string {
  const index = doc.levels.findIndex((level) => level.id === levelId)
  const other = doc.levels[index + 1] ?? doc.levels[index - 1]
  return other?.id ?? levelId
}
