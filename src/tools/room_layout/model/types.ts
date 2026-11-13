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
  | 'place-row'
  | 'place-cabinet'
  | 'place-power'
  | 'place-battery'
  | 'place-ac'
  | 'place-feeder'
  | 'place-column'
  | 'place-keepout'
  | 'draw-tray'
  | 'pan'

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
  locked: boolean
}

export interface ColumnItem {
  id: string
  kind: 'column'
  rect: Rect
  label: string
  locked: true
}

export interface KeepoutItem {
  id: string
  kind: 'keepout'
  rect: Rect
  label: string
  locked: true
}

export interface TrayItem {
  id: string
  kind: 'tray'
  points: Point[]
  width: number
  role: 'main' | 'branch'
  rowId?: string
  locked: true
}

export type LayoutItem = RowItem | EquipmentItem | ColumnItem | KeepoutItem | TrayItem

export interface LayoutDoc {
  schema: 2
  name: string
  updatedAt: string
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
  outline: Point[]
  area: number
  bbox: BBox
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
