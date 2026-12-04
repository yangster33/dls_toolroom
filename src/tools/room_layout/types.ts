/**
 * 机房平面图生成器（MVP）——类型定义。
 *
 * 所有几何坐标使用 mm 整数；渲染时再缩放到 px。
 * 首版边界：矩形 / L 形房间、横向机柜列、四类设备、单主干+分支走线架、
 * 加权单目标模拟退火、Top 3 方案。
 */

export type EquipmentKind =
  | 'cabinet'
  | 'power'
  | 'battery'
  | 'ac'
  | 'column'
  | 'generator'
  | 'ground-bar'
  | 'ac-outdoor'
export type CableKind = 'ac' | 'dc' | 'fiber' | 'signal'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Point {
  x: number
  y: number
}

export interface LayoutRules {
  cabinetW: number
  cabinetD: number
  cabinetH: number
  powerW: number
  powerD: number
  batteryW: number
  batteryD: number
  acW: number
  acD: number
  coldAisle: number
  hotAisle: number
  handlingAisle: number
  sideMaintenance: number
  perimeter: number
  powerFront: number
  batteryAisle: number
  acFront: number
  trayWidth: number
  branchTrayWidth: number
  trayFillRatio: number
  /** 走线架相对地板面的默认底标高（mm，第 5 步） */
  trayElevation: number
  /** 走线架梁下最小净空（mm，第 5 步） */
  trayClearanceMin: number
  /** 走线架顶部距楼板/障碍物最小净距（mm，规范对齐补丁） */
  trayTopClearanceMin: number
  /** 相邻 tier 的高度间隔（mm，用户拍板 300） */
  trayTierGap: number
  /** 落地配套距墙（mm） */
  supportWallGap: number
  /** 列头柜 宽×深 */
  columnHeadW: number
  columnHeadD: number
  /** 配电柜 宽×深 */
  distributionW: number
  distributionD: number
  /** 油机 宽×深 */
  generatorW: number
  generatorD: number
  /** 接地排长度×厚度 */
  groundBarL: number
  groundBarW: number
  /** 空调铜管：路由高度、液管/气管默认管径、冷媒追加系数 kg/m */
  acPipeElevation: number
  acPipeLiquid: number
  acPipeGas: number
  acPipeChargePerM: number
  /** 空调室外机 宽×深 */
  outdoorW: number
  outdoorD: number
}
