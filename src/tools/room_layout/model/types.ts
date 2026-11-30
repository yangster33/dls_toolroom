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
  | 'format-brush'
  | 'draw-room'
  | 'draw-room-merge'
  | 'draw-room-cut'
  | 'draw-guide'
  | 'draw-floor-cut'
  | 'draw-floor-area'
  | 'place-row'
  | 'place-cabinet'
  | 'place-power'
  | 'place-battery'
  | 'place-ac'
  | 'place-ac-outdoor'
  | 'place-generator'
  | 'place-ground-bar'
  | 'draw-ac-pipe'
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

export type SupportKind = 'power' | 'battery' | 'ac' | 'ac-outdoor' | 'generator' | 'ground-bar'
export type PlaceKind = 'cabinet' | SupportKind | 'column' | 'keepout'

/** 电源类细分：整流柜 / 列头柜 / 配电柜（箱） */
export type PowerFamily = 'rectifier' | 'column-head' | 'distribution'
/** 安装方式：落地 / 挂墙 */
export type MountKind = 'floor' | 'wall'
export type TerminalKind = 'ac-in' | 'dc-out' | 'battery' | 'ground' | 'signal'

export interface Terminal {
  id: string
  kind: TerminalKind
  /** 出线面 */
  side: 'N' | 'S' | 'E' | 'W'
  /** 沿该边偏移比例 0~1 */
  offset: number
  capacityA?: number
}

/** 配套设备属性（第 3 步）。缺省值见 model/support.ts。 */
export interface SupportProps {
  family?: PowerFamily
  mount: MountKind
  /** 挂墙安装高度（底边距地板面） */
  wallHeight?: number
  /** 落地设备基础高度 */
  baseHeight?: number
  weightKg?: number
  powerKw?: number
  heatKw?: number
  capacityKw?: number
  /** 列头柜服务哪些行带（第 4 步回填） */
  servedRowIds?: string[]
  terminals?: Terminal[]
  /** 油机 */
  tankLitres?: number
  fuelType?: 'diesel' | 'gas'
  /** 空调 */
  condensate?: boolean

  /* ---- 设备清单用的具体参数（第 3 步补充） ---- */
  /** 厂家型号，如 "ZXD-3000" */
  model?: string
  /** 额定电压 V（直流 -48 / 交流 380 / 220） */
  ratedVoltage?: number
  /** 额定电流 A（整流/配电/列头柜） */
  ratedCurrentA?: number
  /** 输出/馈电回路数 */
  circuits?: number
  /** 电池组数 / 每组只数 / 单只容量 Ah */
  groups?: number
  cells?: number
  capacityAh?: number
  /** 空调制冷量 kW / 风量 m³/h / 冷媒类型 */
  coolingKw?: number
  airflowM3h?: number
  refrigerant?: string
  /** 配电箱/落地柜体外形高度 mm（清单里标注） */
  heightMm?: number
  /** 备注 */
  remark?: string
}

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
  /** 本行带排深 mm（柜深）；缺省回落到 `rules.cabinetD`。第 4 步 */
  depth?: number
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
  /**
   * 物理规格（功率 / 发热 / 重量 / 安装方式）。
   *
   * 机柜与配套共用这一份：冷量、功率密度、楼面荷载校核都从这里取数
   * （`engine/checks/cooling.ts`、`engine/support.ts`）。
   */
  props?: SupportProps
  /** 机柜专属属性（柜型 / U 高 / 朝向 / 所属列头柜）；仅 `kind === 'cabinet'` 有 */
  cabinetProps?: CabinetProps
  locked: boolean
}

/** 机柜类型（第 4 步） */
export type CabinetType = 'server' | 'network' | 'transmission' | 'odf' | 'other'

/** 机柜朝向：正面法线方向（n = 房间坐标 -Y）；缺省 `s` */
export type CabinetFacing = 'n' | 's' | 'e' | 'w'

/**
 * 机柜专属属性（第 4 步）。
 *
 * 只放「机柜才有」的字段；功率/发热/重量/安装方式仍在 `props` 里，
 * 因为校核与设备清单已经按 `props` 读，搬过来会分裂同一事实。
 * 全部可选，缺省值在 `model/cabinetSpec.ts` 读时补，不写回文档。
 */
export interface CabinetProps {
  cabinetType?: CabinetType
  /** U 高，默认 42 */
  uHeight?: number
  facing?: CabinetFacing
  /** 朝向角度（度，顺时针，0 = 正北）；缺省由 `facing` 推导 */
  facingAngle?: number
  /** 所属列头柜（第 3 步 `power` + `family === 'column-head'` 的 id） */
  servedByColumnHeadId?: string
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

/** 走线架介质（第 5 步） */
export type TrayMedium = 'power' | 'signal' | 'fiber' | 'mixed'
/** 走线架几何类型（第 5 步）；main / branch 由 role 推导，这里只表达新增类型 */
export type TrayKind = 'main' | 'branch' | 'fiber-trough' | 'riser'

export interface TrayItem {
  id: string
  kind: 'tray'
  points: Point[]
  width: number
  role: 'main' | 'branch'
  rowId?: string
  /** 所属楼层；缺省为第一层 */
  levelId?: string
  /** 层号，默认 0（第 5 步） */
  tier?: number
  /** 介质，默认 mixed（第 5 步） */
  medium?: TrayMedium
  /** 相对地板面的底标高 mm，默认 rules.trayElevation（第 5 步） */
  elevation?: number
  /** 桥架高度 / 槽深 mm（垂直占用），默认 100，合法 30~150（规范对齐补丁） */
  height?: number
  /** 几何类型，默认由 role 推导（第 5 步） */
  kindType?: TrayKind
  /** 竖井起止层；仅 kindType='riser'（第 5 步） */
  fromLevelId?: string
  toLevelId?: string
  /** 支吊架间距 mm，默认 1500（第 5 步） */
  supportSpacing?: number
  /** 填充率，默认 rules.trayFillRatio；第 7 步读（第 5 步） */
  fillRatio?: number
  /** 接地铜排规格，如 40×4；预留不出实体（第 5 步） */
  groundBar?: string
  locked: true
}

export type LayoutItem = RowItem | EquipmentItem | ColumnItem | KeepoutItem | TrayItem | AcPipeItem

/** 空调冷媒铜管：折线，和 tray 同一套交互（冷凝水管本期不做） */
export type AcPipeMedium = 'refrigerant'

export interface AcPipeItem {
  id: string
  kind: 'ac-pipe'
  levelId: string
  /** 折线：空调接管点 → 穿墙点 → 室外 */
  points: Point[]
  medium: AcPipeMedium
  /** 液管管径 mm */
  liquidDiameter: number
  /** 气管管径 mm */
  gasDiameter: number
  /** 保温层厚度 mm */
  insulation: number
  /** 路由高度（相对地板面）mm */
  elevation: number
  /** 起点室内机 */
  fromEquipmentId?: string
  /** 出口外墙洞 */
  toOpeningId?: string
  /** 出口室外机（优先于外墙洞） */
  toEquipmentId?: string
  label: string
  locked: true
}

export interface SceneAcPipe extends AcPipeItem {
  /** 折线长 + 两端垂直段（mm） */
  length: number
  /** 冷媒追加量 kg（液管长 × 系数） */
  refrigerantKg: number
  origin: Origin
}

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
  /** 静电地板（第 2 步）；缺省按 DEFAULT_FLOOR 迁移为“全铺 350” */
  floor?: FloorDoc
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

/* ------------------------------------------------------------------ *
 * 第 2 步 · 静电地板（架空活动地板）
 * ------------------------------------------------------------------ */

/** 地板类型：raised 架空活动地板 / mat 防静电地坪 / none 跳过 */
export type FloorKind = 'raised' | 'mat' | 'none'
/** 不铺区类型：none 结构面（无地板）/ mat 防静电地坪 */
export type FloorAreaKind = 'none' | 'mat'
/** 承载等级：低/中/高（对应不同集中荷载档） */
export type FloorLoadClass = 'low' | 'mid' | 'high'
export type FloorPanelMaterial = 'steel' | 'calcium' | 'ceramic' | 'alu' | 'wood'
export type FloorPanelFinish = 'hpl' | 'pvc'
export type FloorCutoutKind = 'cable' | 'vent' | 'socket' | 'base'

export interface FloorPanelSpec {
  /** 板宽 mm，默认 600 */
  w: number
  /** 板深 mm，默认 600 */
  d: number
  /** 板厚 mm，默认 35 */
  t: number
  material: FloorPanelMaterial
  finish: FloorPanelFinish
}

/** 不铺区：从全铺里挖掉的闭合环 */
export interface FloorArea {
  id: string
  kind: FloorAreaKind
  ring: Point[]
  label: string
}

/** 地板开孔：走线口 / 风口 / 地插 / 设备基础 */
export interface FloorCutout {
  id: string
  kind: FloorCutoutKind
  point: Point
  w: number
  h: number
}

/** 一层的静电地板定义（挂在 Level 上）。 */
export interface FloorDoc {
  kind: FloorKind
  /** 铺装模式：full 默认全铺 / manual 手工画铺板区 */
  mode: 'full' | 'manual'
  /** 架空高度 mm；kind='none' 时按 0 参与标高 */
  height: number
  panel: FloorPanelSpec
  loadClass: FloorLoadClass
  /** 损耗率，默认 0.05 */
  lossRate: number
  /** 通风率 0 / 0.17 / 0.25 / 0.5；>0 视为兼作空调静压箱 */
  ventRatio: number
  /** 手工铺板区（mode='manual' 时生效；与房间求交、互相合并） */
  patches: Point[][]
  /** 手工不铺区（可画到墙外，最终只取与房间相交部分；重叠自动合并） */
  areas: FloorArea[]
  cutouts: FloorCutout[]
}

/** 算料结果：只出数量/长度，不含价格 */
export interface FloorBom {
  /** 有效铺装面积 mm² */
  areaMm2: number
  /** 整板数 */
  fullPanels: number
  /** 切割板（异形板）数 */
  cutPanels: number
  /** 采购板块数 = ceil(整板 × (1+损耗)) + 切割板 */
  buyPanels: number
  /** 支架数（用到的网格角点去重） */
  stands: number
  /** 横梁总长 mm */
  beamLengthMm: number
  /** 踢脚/收边长度 mm（外环周长 − 门洞宽） */
  edgeTrimMm: number
  /** 通风地板数（按 ventRatio 占位） */
  ventPanels: number
  lossRate: number
  panelAreaMm2: number
}

/** 场景层：渲染与面板读数只需要环 + 数字 */
export interface SceneFloor {
  levelId: string
  kind: FloorKind
  height: number
  /** 地板面标高 = level.elevation + height */
  elevation: number
  /** 铺装面环（外环 + 洞，洞含楼板洞/禁布/柱/不铺区） */
  rings: Point[][]
  /** 不铺区环，渲染成虚线 */
  cutRings: Point[][]
  bom: FloorBom
  bbox: BBox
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
    distributionCount: number
    batteryCount: number
    acCount: number
    generatorCount: number
    reservedRatio: number
  }
  rules: LayoutRules
  auto: {
    /** 0 表示按房间宽度自动决定 */
    perRow: number
    powerSide: 'auto' | 'left' | 'right'
    batterySide: 'auto' | 'left' | 'right'
    /** 配套布置方案种子：换一个数就是一套新设计（可复现） */
    supportSeed?: number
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
  /** 物理规格（机柜与配套共用） */
  props?: SupportProps
  /** 机柜专属属性；仅机柜有 */
  cabinetProps?: CabinetProps
  /** 安装标高（mm，绝对）：落地 = 地板面 + 基础，挂墙 = 地板面 + 安装高度 */
  elevation?: number
}

export interface SceneTray {
  id: string
  points: Point[]
  width: number
  role: 'main' | 'branch'
  rowId?: string
  origin: Origin
  locked: boolean
  /** 第 5 步：分层属性（读时补默认，见 model/traySpec.ts） */
  tier?: number
  medium?: TrayMedium
  elevation?: number
  height?: number
  kindType?: TrayKind
  fromLevelId?: string
  toLevelId?: string
  supportSpacing?: number
  fillRatio?: number
  groundBar?: string
}

export interface SceneCable {
  id: string
  cabinetId: string
  kind: CableKind
  points: Point[]
  length: number
}

/** 规范出处（参考）：只记录标准号与主题，条号待与规范库逐条对照后再写。 */
export interface ClauseRef {
  /** 标准号，如 GB 50174-2017；经验值写「经验值」 */
  code: string
  /** 标准名称 */
  title?: string
  /** 条款号（可为空） */
  article?: string
  /** 主题 / 说明 */
  note?: string
}

/** 校核问题（逐条）：一条 = 一个可定位的具体问题，用于面板清单与报告导出。 */
export interface SceneIssue {
  level: 'error' | 'warning' | 'info'
  /** 所属校核项 key（与 SceneCheck.key 对齐） */
  key: string
  /** 分类：布局 / 净距 / 电力 / 制冷 / 消防 / 承重 / 土建 */
  category: IssueCategory
  /** 一句话说明（含实测值与建议值） */
  message: string
  actual: string
  expect: string
  elementIds: string[]
  /** 定位点（世界坐标 mm） */
  x?: number
  y?: number
  /** 规范出处（参考） */
  clause?: ClauseRef
}

export type IssueCategory = '布局' | '净距' | '电力' | '制冷' | '消防' | '承重' | '土建'

export interface SceneCheck {
  key: string
  label: string
  required: string
  actual: string
  pass: boolean
  severity: 'error' | 'warning' | 'info'
  message: string
  elementIds: string[]
  /** 逐条问题（新）：面板可逐条定位，报告按条导出。不填 = 该检查项只有汇总结论。 */
  issues?: SceneIssue[]
  /** 分类：面板分组与报告分组用 */
  category?: IssueCategory
  /** 阈值来源（参考） */
  clause?: ClauseRef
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
  /** 有效铺装面积 m² */
  floorArea: number
  /** 采购板块数（整板 + 切割板） */
  floorPanelCount: number
  /** 空调铜管总长 m */
  acPipeLengthM: number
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
  /** 静电地板（当前层）；无地板时为 null，kind='none' 时仍返回结构（bom 全 0） */
  floor: SceneFloor | null
  /** 空调冷媒铜管（第 3 步） */
  acPipes: SceneAcPipe[]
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
