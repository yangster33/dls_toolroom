/**
 * 静电地板（第 2 步）纯函数层。
 *
 * 口径（2026-11-18 拍板 / 2026-11-18 修订）：
 * - 两种铺装模式：`full` 默认全铺（房间净空 − 洞 − 柱/禁布 − 不铺区）、
 *   `manual` 手工画铺板区（所画闭合面与房间相交部分生效，多面自动合并）；
 * - 不铺区可以画到墙外，最终只取与房间相交的部分；多个不铺区重叠自动合并（多边形布尔）；
 * - 网格排布：以铺装面 bbox 中心对称起铺，整板 / 切割板分开计数；
 * - 支架 = 用到的格子四角去重；横梁 = 用到的格子数 × (w + d)；
 * - 采购板块 = ceil(整板 × (1 + 损耗率)) + 切割板；
 * - 踢脚 = 铺装边界周长（含洞/不铺区边界）− 门类开口宽度。
 *
 * 几何布尔用 @turf/turf（@turf/turf 内部 polyclip-ts，坐标按平面 mm 处理）。
 */
import { difference, featureCollection, intersect, union } from '@turf/turf'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type {
  BBox,
  FloorArea,
  FloorAreaKind,
  FloorBom,
  FloorDoc,
  FloorKind,
  FloorLoadClass,
  FloorPanelSpec,
  Level,
} from './types'
import type { Point, Rect } from '../types'
import {
  bboxOfPoints,
  distancePointToSegment,
  pointInPolygon,
  polygonArea,
  polygonOfRect,
} from './geom'
import { levelHoles } from './levels'
import { normalizeRing, type PolygonSet } from './polygons'

/** 默认架空高度（mm）：GB 50174-2017 板下走线 ≥250、兼静压箱 ≥500，工程常规 350 */
export const DEFAULT_FLOOR_HEIGHT = 350
export const DEFAULT_LOSS_RATE = 0.05
export const DEFAULT_FLOOR_PANEL: FloorPanelSpec = {
  w: 600,
  d: 600,
  t: 35,
  material: 'steel',
  finish: 'hpl',
}

export const FLOOR_HEIGHT_OPTIONS = [250, 300, 350, 400, 500] as const
export const FLOOR_PANEL_OPTIONS: Array<Pick<FloorPanelSpec, 'w' | 'd' | 't'>> = [
  { w: 600, d: 600, t: 35 },
  { w: 500, d: 500, t: 30 },
  { w: 610, d: 610, t: 35 },
]
export const FLOOR_VENT_OPTIONS = [0, 0.17, 0.25, 0.5] as const

export const FLOOR_KIND_LABELS: Record<FloorKind, string> = {
  raised: '架空活动地板',
  mat: '防静电地坪',
  none: '不铺（跳过）',
}

export const FLOOR_MODE_LABELS: Record<FloorDoc['mode'], string> = {
  full: '默认全铺',
  manual: '手工铺板区',
}

export const FLOOR_AREA_KIND_LABELS: Record<FloorAreaKind, string> = {
  none: '不铺（结构面）',
  mat: '不铺（防静电地坪）',
}

export const FLOOR_LOAD_CLASS_LABELS: Record<FloorLoadClass, string> = {
  low: '低（集中 ≤300 kg）',
  mid: '中（集中 ≤450 kg）',
  high: '高（集中 ≥450 kg）',
}

export const FLOOR_PANEL_MATERIAL_LABELS: Record<FloorPanelSpec['material'], string> = {
  steel: '全钢',
  calcium: '硫酸钙',
  ceramic: '陶瓷',
  alu: '铝合金',
  wood: '木基',
}

export function defaultFloor(): FloorDoc {
  return {
    kind: 'raised',
    mode: 'full',
    height: DEFAULT_FLOOR_HEIGHT,
    panel: { ...DEFAULT_FLOOR_PANEL },
    loadClass: 'mid',
    lossRate: DEFAULT_LOSS_RATE,
    ventRatio: 0,
    patches: [],
    areas: [],
    cutouts: [],
  }
}

/** 取一层的有效地板配置（缺省补默认值，不写回文档）。 */
export function floorOf(level: Level): FloorDoc {
  const raw = level.floor
  if (!raw) return defaultFloor()
  return {
    kind: raw.kind ?? 'raised',
    mode: raw.mode === 'manual' ? 'manual' : 'full',
    height: Math.max(0, raw.height ?? DEFAULT_FLOOR_HEIGHT),
    panel: {
      w: Math.max(100, raw.panel?.w ?? DEFAULT_FLOOR_PANEL.w),
      d: Math.max(100, raw.panel?.d ?? DEFAULT_FLOOR_PANEL.d),
      t: Math.max(1, raw.panel?.t ?? DEFAULT_FLOOR_PANEL.t),
      material: raw.panel?.material ?? DEFAULT_FLOOR_PANEL.material,
      finish: raw.panel?.finish ?? DEFAULT_FLOOR_PANEL.finish,
    },
    loadClass: raw.loadClass ?? 'mid',
    lossRate: Math.min(0.5, Math.max(0, raw.lossRate ?? DEFAULT_LOSS_RATE)),
    ventRatio: Math.min(1, Math.max(0, raw.ventRatio ?? 0)),
    patches: Array.isArray(raw.patches) ? raw.patches : [],
    areas: Array.isArray(raw.areas) ? raw.areas : [],
    cutouts: Array.isArray(raw.cutouts) ? raw.cutouts : [],
  }
}

/** 参与标高计算的地板高度：跳过（none）按 0。 */
export function floorHeightOf(level: Level): number {
  const floor = floorOf(level)
  return floor.kind === 'none' ? 0 : floor.height
}

/** 地板面标高 = 楼面标高 + 架空高度。 */
export function floorElevation(level: Level): number {
  return level.elevation + floorHeightOf(level)
}

/** 面板标题用的短标签。 */
export function floorLabel(level: Level): string {
  const floor = floorOf(level)
  if (floor.kind === 'none') return '不铺（跳过）'
  const kind = FLOOR_KIND_LABELS[floor.kind]
  const mode = floor.mode === 'manual' ? ` · 手工 ${floor.patches.length} 区` : ''
  return `${kind}${mode} · h=${floor.height} · ${floor.panel.w}×${floor.panel.d}`
}

/* ------------------------------------------------------------------ *
 * 几何：铺装面（多边形布尔）
 * ------------------------------------------------------------------ */

type Geom = Feature<Polygon | MultiPolygon>

function ringFeature(ring: Point[]): Geom | null {
  const cleaned = normalizeRing(ring)
  if (cleaned.length < 3) return null
  const closed = [...cleaned, cleaned[0]!].map((point) => [point.x, point.y] as [number, number])
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [closed] },
  } as Geom
}

function polySetFeature(set: PolygonSet): Geom | null {
  const outer = normalizeRing(set.outer)
  if (outer.length < 3) return null
  const rings: [number, number][][] = [
    [...outer, outer[0]!].map((point) => [point.x, point.y] as [number, number]),
  ]
  for (const hole of set.holes) {
    const cleaned = normalizeRing(hole)
    if (cleaned.length < 3) continue
    rings.push([...cleaned, cleaned[0]!].map((point) => [point.x, point.y] as [number, number]))
  }
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: rings },
  } as Geom
}

function polysOf(geometry: Geom): PolygonSet[] {
  const list: number[][][][] =
    geometry.geometry.type === 'Polygon'
      ? [geometry.geometry.coordinates]
      : geometry.geometry.coordinates
  const result: PolygonSet[] = []
  for (const rings of list) {
    const outer = normalizeRing((rings[0] ?? []).map(([x = 0, y = 0]) => ({ x, y })))
    if (outer.length < 3) continue
    const holes = rings
      .slice(1)
      .map((ring) => normalizeRing(ring.map(([x = 0, y = 0]) => ({ x, y }))))
      .filter((hole) => hole.length >= 3)
    result.push({ outer, holes })
  }
  return result
}

function safeIntersect(a: Geom, b: Geom): Geom | null {
  try {
    return (intersect(featureCollection([a, b])) as Geom | null) ?? null
  } catch {
    return null
  }
}

function safeUnion(items: Geom[]): Geom | null {
  if (items.length === 0) return null
  if (items.length === 1) return items[0]!
  try {
    return (union(featureCollection(items)) as Geom | null) ?? null
  } catch {
    return null
  }
}

function safeDifference(base: Geom, subtracts: Geom[]): Geom | null {
  if (subtracts.length === 0) return base
  try {
    return (difference(featureCollection([base, ...subtracts])) as Geom | null) ?? null
  } catch {
    return base
  }
}

export interface PavingGeometry {
  /** 结果多边形（外环 + 洞），可能多块（手工铺板区不连通时） */
  polygons: PolygonSet[]
  /** 渲染用扁平环表：外环 + 洞（evenodd 填充） */
  rings: Point[][]
  /** 不铺区（已裁到房间内）的渲染环 */
  cutRings: Point[][]
  /** 有效铺装面积 mm² */
  area: number
  bbox: BBox
}

const EMPTY_GEOMETRY: PavingGeometry = {
  polygons: [],
  rings: [],
  cutRings: [],
  area: 0,
  bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
}

/**
 * 计算铺装面：
 * - full：房间净空 − 楼板洞 − 柱/禁布 − 不铺区；
 * - manual：所画铺板区（与房间求交、互相合并）− 柱/禁布 − 不铺区；
 * - 不铺区一律先裁到房间内，重叠自动合并。
 */
export function pavingGeometry(level: Level, obstacleRects: Rect[] = []): PavingGeometry {
  const floor = floorOf(level)
  if (floor.kind === 'none') return EMPTY_GEOMETRY
  if (level.outline.length < 3) return EMPTY_GEOMETRY

  const roomFeature = polySetFeature({
    outer: level.outline,
    holes: levelHoles(level),
  })
  if (!roomFeature) return EMPTY_GEOMETRY

  let base: Geom | null
  if (floor.mode === 'manual') {
    const parts: Geom[] = []
    for (const patch of floor.patches) {
      const ring = ringFeature(patch)
      if (!ring) continue
      const clipped = safeIntersect(ring, roomFeature)
      if (clipped) parts.push(clipped)
    }
    base = safeUnion(parts)
  } else {
    base = roomFeature
  }
  if (!base) return EMPTY_GEOMETRY

  const obstacles = obstacleRects
    .filter((rect) => rect.w > 0 && rect.h > 0)
    .map((rect) => ringFeature(polygonOfRect(rect)))
    .filter((item): item is Geom => item !== null)
  const afterObstacles = safeDifference(base, obstacles)

  const cutFeatures: Geom[] = []
  const cutRings: Point[][] = []
  for (const area of floor.areas) {
    const ring = ringFeature(area.ring)
    if (!ring) continue
    const clipped = safeIntersect(ring, roomFeature)
    if (!clipped) continue
    cutFeatures.push(clipped)
    for (const set of polysOf(clipped)) cutRings.push(set.outer, ...set.holes)
  }

  const final = afterObstacles ? safeDifference(afterObstacles, cutFeatures) : null
  const polygons = final ? polysOf(final) : []
  const rings = polygons.flatMap((set) => [set.outer, ...set.holes])
  let area = 0
  for (const set of polygons) {
    area += Math.abs(polygonArea(set.outer))
    for (const hole of set.holes) area -= Math.abs(polygonArea(hole))
  }
  const outerPoints = polygons.flatMap((set) => set.outer)

  return {
    polygons,
    rings,
    cutRings,
    area: Math.max(0, area),
    bbox: bboxOfPoints(outerPoints.length ? outerPoints : level.outline),
  }
}

/** 有效铺装面积（mm²）。 */
export function pavingArea(geometry: PavingGeometry): number {
  return geometry.area
}

/** 点是否落在铺装面内（even-odd 判定扁平环表；用于设备避让不铺区）。 */
export function pointInRings(point: Point, rings: Point[][]): boolean {
  let inside = false
  for (const ring of rings) {
    if (ring.length < 3) continue
    if (pointInPolygon(point, ring)) inside = !inside
  }
  return inside
}

/** 点是否落在铺装面内（边线 0.5 mm 容差，贴墙整板不算切割板）。 */
function onRingBoundary(point: Point, ring: Point[], eps = 0.5): boolean {
  for (let index = 0; index < ring.length; index += 1) {
    const start = ring[index]!
    const end = ring[(index + 1) % ring.length]!
    if (distancePointToSegment(point, start, end) <= eps) return true
  }
  return false
}

function insidePaving(point: Point, geometry: PavingGeometry): boolean {
  for (const set of geometry.polygons) {
    const inOuter = pointInPolygon(point, set.outer) || onRingBoundary(point, set.outer)
    if (!inOuter) continue
    const inHole = set.holes.some(
      (hole) => pointInPolygon(point, hole) || onRingBoundary(point, hole),
    )
    if (!inHole) return true
  }
  return false
}

function ringPerimeter(ring: Point[]): number {
  let total = 0
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index]!
    const next = ring[(index + 1) % ring.length]!
    total += Math.hypot(next.x - current.x, next.y - current.y)
  }
  return total
}

/** 空算料结果。 */
export function emptyBom(lossRate = DEFAULT_LOSS_RATE): FloorBom {
  return {
    areaMm2: 0,
    fullPanels: 0,
    cutPanels: 0,
    buyPanels: 0,
    stands: 0,
    beamLengthMm: 0,
    edgeTrimMm: 0,
    ventPanels: 0,
    lossRate,
    panelAreaMm2: 0,
  }
}

export interface BomOptions {
  /** 门类开口总宽（用于扣踢脚） */
  doorWidthMm?: number
  /** 网格计算上限，超过则退回面积估算 */
  maxCells?: number
}

/**
 * 网格排布 + 算料。
 *
 * 整板：四角都在铺装面内；切割板：四角不全在，但角/中心至少一个在面内。
 */
export function computeBom(
  level: Level,
  geometry: PavingGeometry,
  options: BomOptions = {},
): FloorBom {
  const floor = floorOf(level)
  if (floor.kind === 'none' || geometry.polygons.length === 0) {
    return emptyBom(floor.lossRate)
  }
  const { w, d } = floor.panel
  const panelArea = w * d
  const doorWidth = Math.max(0, options.doorWidthMm ?? 0)
  const edgeTrimMm = Math.max(
    0,
    geometry.rings.reduce((sum, ring) => sum + ringPerimeter(ring), 0) - doorWidth,
  )
  const lossRate = floor.lossRate

  const bbox = geometry.bbox
  const cols = Math.max(1, Math.ceil(bbox.width / w))
  const rows = Math.max(1, Math.ceil(bbox.height / d))
  const maxCells = options.maxCells ?? 40000
  if (cols * rows > maxCells) {
    // 房间过大：退回面积估算，数量按整板计，不留切割板
    const fullPanels = Math.ceil(geometry.area / panelArea)
    return {
      areaMm2: geometry.area,
      fullPanels,
      cutPanels: 0,
      buyPanels: Math.ceil(fullPanels * (1 + lossRate)),
      stands: 0,
      beamLengthMm: fullPanels * (w + d),
      edgeTrimMm,
      ventPanels: Math.round(fullPanels * floor.ventRatio),
      lossRate,
      panelAreaMm2: panelArea,
    }
  }

  const startX = bbox.minX + bbox.width / 2 - (cols * w) / 2
  const startY = bbox.minY + bbox.height / 2 - (rows * d) / 2
  let fullPanels = 0
  let cutPanels = 0
  const nodes = new Set<string>()

  for (let col = 0; col < cols; col += 1) {
    for (let row = 0; row < rows; row += 1) {
      const x0 = startX + col * w
      const y0 = startY + row * d
      const corners: Point[] = [
        { x: x0, y: y0 },
        { x: x0 + w, y: y0 },
        { x: x0 + w, y: y0 + d },
        { x: x0, y: y0 + d },
      ]
      const insideCorners = corners.filter((corner) => insidePaving(corner, geometry)).length
      const centerInside = insidePaving({ x: x0 + w / 2, y: y0 + d / 2 }, geometry)
      if (insideCorners === 4) {
        fullPanels += 1
        addNodes(nodes, col, row)
      } else if (insideCorners > 0 || centerInside) {
        cutPanels += 1
        addNodes(nodes, col, row)
      }
    }
  }

  const usedCells = fullPanels + cutPanels
  return {
    areaMm2: geometry.area,
    fullPanels,
    cutPanels,
    buyPanels: Math.ceil(fullPanels * (1 + lossRate)) + cutPanels,
    stands: nodes.size,
    beamLengthMm: usedCells * (w + d),
    edgeTrimMm,
    ventPanels: Math.round(fullPanels * floor.ventRatio),
    lossRate,
    panelAreaMm2: panelArea,
  }
}

function addNodes(nodes: Set<string>, col: number, row: number): void {
  nodes.add(`${col},${row}`)
  nodes.add(`${col + 1},${row}`)
  nodes.add(`${col},${row + 1}`)
  nodes.add(`${col + 1},${row + 1}`)
}

/** 新不铺区默认名。 */
export function nextFloorAreaLabel(areas: FloorArea[]): string {
  const used = new Set(areas.map((area) => area.label))
  for (let index = 1; index < 1000; index += 1) {
    const label = `不铺区${index}`
    if (!used.has(label)) return label
  }
  return `不铺区${areas.length + 1}`
}

/** 新铺板区默认名。 */
export function nextFloorPatchLabel(patches: Point[][]): string {
  return `铺板区${patches.length + 1}`
}
