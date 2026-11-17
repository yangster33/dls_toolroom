/**
 * 交互式机房布局 —— 文档与派生场景类型。
 *
 * 设计约定：
 * - LayoutDoc 是唯一真相，只存人工/锁定项；
 * - 自动项由 engine/compute 派生，不写回文档；
 * - 所有几何坐标 mm，任意多边形轮廓不存重复闭合点。
 */
import type { CableKind, EquipmentKind, LayoutRules, Point, Rect } from '../types'

export type StageKey = 'room' | 'rows' | 'cabinets' | 'support' | 'trays' | 'cables'
export type Axis = 'x' | 'y'
export type Origin = 'manual' | 'auto'
export type ToolMode =
  | 'select'
  | 'draw-room'
  | 'draw-room-merge'
  | 'draw-room-cut'
  | 'draw-guide'
  | 'place-row'
  | 'place-cabinet'
  | 'place-power'
  | 'place-battery'
  | 'place-ac'
  | 'place-feeder'
  | 'place-column'
  | 'place-keepout'
  | 'place-stair'
  | 'place-door'
  | 'place-window'
  | 'place-feeder-window'
  | 'draw-tray'
  | 'pan'
  | 'measure'
  | 'measure-angle'

export type SupportKind = 'power' | 'battery' | 'ac' | 'feeder'
export type PlaceKind = 'cabinet' | SupportKind | 'column' | 'keepout'

export interface BBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
  width: number
  height: number
}

export interface RowItem {
  id: string
  kind: 'row'
  axis: Axis
  x: number
  y: number
  length: number
  label: string
  /** 绕 (x,y) 旋转的角度；默认 0 */
  angle?: number
  /** 所属楼层；缺省为第一层 */
  levelId?: string
  locked: true
}

export interface EquipmentItem {
  id: string
  kind: 'cabinet' | SupportKind
  rect: Rect
  label: string
  rowId?: string
  /** 绕矩形中心旋转的角度；默认 0 */
  rotation?: number
  /** 所属楼层；缺省为第一层 */
  levelId?: string
  locked: boolean
}

export interface ColumnItem {
  id: string
  kind: 'column'
  rect: Rect
  label: string
  /** 所属楼层；缺省为第一层 */
  levelId?: string
  locked: true
}

export interface KeepoutItem {
  id: string
  kind: 'keepout'
  rect: Rect
  label: string
  /** 所属楼层；缺省为第一层 */
  levelId?: string
  locked: true
}

export interface TrayItem {
  id: string
  kind: 'tray'
  points: Point[]
  width: number
  role: 'main' | 'branch'
  rowId?: string
  /** 所属楼层；缺省为第一层 */
  levelId?: string
  locked: true
}

export type LayoutItem = RowItem | EquipmentItem | ColumnItem | KeepoutItem | TrayItem

/** 楼层（首版 1~2 层）。 */
export interface Level {
  id: string
  name: string
  /** 楼面标高 mm；L1 默认 0 */
  elevation: number
  /** 层高 mm，默认 4000 */
  height: number
  /** 本层轮廓，不含重复闭合点 */
  outline: Point[]
  /** 墙厚 mm，默认 240；外轮廓内偏 / 洞外扩得到净空 */
  wallThickness: number
  /** 房间洞环（楼板洞/井道/永久障碍）：面积扣减、设备禁入 */
  voids?: Point[][]
}

/** 辅助线：仅两点线段，按层归属；只作吸附目标，不参与正交。 */
export interface GuideItem {
  id: string
  kind: 'guide'
  levelId: string
  points: [Point, Point]
  label: string
  locked: true
}

export type StairDirection = 'up' | 'down' | 'both'

/** 楼梯：矩形占位 + 起止楼层；首版只做符号，不做详图。 */
export interface StairItem {
  id: string
  kind: 'stair'
  levelId: string
  rect: Rect
  fromLevelId: string
  toLevelId: string
  direction: StairDirection
  width: number
  label: string
  locked: true
}

/**
 * 门窗类型。
 *
 * 门：单开 / 双开 / 卷帘 / 滑动；窗：推拉 / 平开 / 固定；另有外墙洞。
 * 旧值 `door` / `window` 在 `normalizeOpenings` 里映射到默认子类型，老文档仍可读。
 */
export type OpeningKind =
  | 'door-single'
  | 'door-double'
  | 'door-rolling'
  | 'door-sliding'
  | 'window-sliding'
  | 'window-casement'
  | 'window-fixed'
  | 'feeder-window'

/** 沿墙方向看，合页/铰链在哪一端 */
export type OpeningSwing = 'left' | 'right'
/** 朝房间内开还是朝外开 */
export type OpeningSide = 'in' | 'out'

/** 门窗/外墙洞：点位 + 沿墙方向 + 洞宽。 */
export interface OpeningItem {
  id: string
  kind: 'opening'
  levelId: string
  openingKind: OpeningKind
  point: Point
  /** 沿墙方向，度 */
  angle: number
  width: number
  wallEdgeIndex?: number
  /** 合页侧（沿墙方向），默认 left */
  swing?: OpeningSwing
  /** 开启方向（朝房间内 / 朝外），默认 in */
  side?: OpeningSide
  label: string
  locked: true
}

export interface SceneLevel {
  id: string
  name: string
  elevation: number
  height: number
  wallThickness: number
  /** 净空轮廓（绘制边界） */
  outline: Point[]
  holes: Point[][]
  /** 结构外环（净空向外扩墙厚） */
  wallOutline: Point[]
  /** 建筑口径面积（含墙厚） */
  area: number
  /** 净使用面积（绘制轮廓 − 洞） */
  netArea: number
  bbox: BBox
}

export interface SceneGuide extends GuideItem {
  origin: Origin
}

export interface SceneStair extends StairItem {
  origin: Origin
}

export interface SceneOpening extends OpeningItem {
  origin: Origin
}

/** RESERVE(step7): 轴网；首版只落字段，不参与计算与渲染。 */
export interface AxisGrid {
  spacingX: number
  spacingY: number
  origin?: Point
}

export interface LayoutDoc {
  schema: 3
  name: string
  updatedAt: string
  /** 楼层；至少 1 层，第一层轮廓与 room.outline 互为别名 */
  levels: Level[]
  /** 当前计算/编辑的楼层 */
  activeLevelId: string
  stairs: StairItem[]
  openings: OpeningItem[]
  /** 辅助线（两点线段） */
  guides?: GuideItem[]
  /** 指北针：图纸上方相对正北的偏角（度，顺时针为正；0 = 上方为正北） */
  northAngle?: number
  /** RESERVE(step7): 轴网 */
  axisGrid?: AxisGrid
  /** 兼容别名：恒等于 levels[0].outline */
  room: { outline: Point[] }
  goals: {
    cabinetCount: number
    powerCount: number
    batteryCount: number
    acCount: number
    reservedRatio: number
  }
  rules: LayoutRules
  auto: {
    /** 0 表示按房间宽度自动决定 */
    perRow: number
    powerSide: 'auto' | 'left' | 'right'
    batterySide: 'auto' | 'left' | 'right'
    seed: number
    autoAddRow: boolean
  }
  items: LayoutItem[]
}

export interface SceneSlot {
  key: string
  index: number
  /** 行带局部坐标（未旋转） */
  rect: Rect
  /** 世界坐标中心 */
  center: Point
  /** 世界坐标多边形 */
  polygon: Point[]
  state: 'free' | 'locked' | 'auto' | 'blocked'
  occupiedBy?: string
}

export interface SceneRow {
  id: string
  label: string
  axis: Axis
  x: number
  y: number
  length: number
  depth: number
  /** 度；绕 (x,y) 旋转 */
  angle: number
  slots: SceneSlot[]
  origin: Origin
  locked: boolean
}

export interface SceneEquipment {
  id: string
  kind: EquipmentKind
  rect: Rect
  label: string
  rowId?: string
  slotKey?: string
  /** 度；绕 rect 中心旋转 */
  rotation: number
  origin: Origin
  locked: boolean
}

export interface SceneTray {
  id: string
  points: Point[]
  width: number
  role: 'main' | 'branch'
  rowId?: string
  origin: Origin
  locked: boolean
}

export interface SceneCable {
  id: string
  cabinetId: string
  kind: CableKind
  points: Point[]
  length: number
}

export interface SceneCheck {
  key: string
  label: string
  required: string
  actual: string
  pass: boolean
  severity: 'error' | 'warning' | 'info'
  message: string
  elementIds: string[]
}

export interface Issue {
  id: string
  stage: StageKey
  severity: 'error' | 'warning' | 'info'
  message: string
  elementIds: string[]
}

export interface Metrics {
  cabinetCount: number
  targetCabinets: number
  rowCount: number
  areaUtilization: number
  cableLengthM: number
  trayLengthM: number
  coldAisle: number
  hotAisle: number
  handlingAisle: number
  score: number
  supportCounts: Record<SupportKind, number>
}

export interface LayoutScene {
  /** 当前层净空外轮廓（绘制边界） */
  outline: Point[]
  /** 当前层洞环 */
  holes: Point[][]
  /** 当前层结构外环（墙外皮） */
  wallOutline: Point[]
  /** 净使用面积（绘制轮廓 − 洞） */
  area: number
  /** 建筑口径面积（含墙厚） */
  grossArea: number
  /** 净使用面积（与 area 相同，语义化别名） */
  netArea: number
  bbox: BBox
  levels: SceneLevel[]
  activeLevelId: string
  stairs: SceneStair[]
  openings: SceneOpening[]
  guides: SceneGuide[]
  rows: SceneRow[]
  equipment: SceneEquipment[]
  trays: SceneTray[]
  cables: SceneCable[]
  checks: SceneCheck[]
  issues: Issue[]
  metrics: Metrics
}

export interface SceneDiff {
  added: string[]
  removed: string[]
  moved: string[]
  lockedTouched: string[]
}
