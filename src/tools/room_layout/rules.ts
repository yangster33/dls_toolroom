/**
 * 默认规则（工程建议值，可在页面覆盖）。
 *
 * 来源：GB 50174 / GB 51194 / GB 50311 的常用取值；不同项目/等级可能更严，
 * 页面明确标注「方案示意，需工程师复核」。
 */
import type { LayoutRules } from './types'

export const DEFAULT_RULES: LayoutRules = {
  cabinetW: 600,
  cabinetD: 1200,
  cabinetH: 2000,
  powerW: 800,
  powerD: 600,
  batteryW: 600,
  batteryD: 800,
  acW: 800,
  acD: 800,
  coldAisle: 1200,
  hotAisle: 1000,
  handlingAisle: 1500,
  sideMaintenance: 600,
  perimeter: 600,
  powerFront: 1500,
  batteryAisle: 1000,
  acFront: 1500,
  trayWidth: 400,
  branchTrayWidth: 300,
  trayFillRatio: 0.45,
  trayElevation: 2400,
  trayClearanceMin: 400,
  trayTopClearanceMin: 300,
  trayTierGap: 300,
  supportWallGap: 100,
  columnHeadW: 600,
  columnHeadD: 1200,
  distributionW: 800,
  distributionD: 600,
  generatorW: 3000,
  generatorD: 1200,
  groundBarL: 2000,
  groundBarW: 40,
  acPipeElevation: 2600,
  acPipeLiquid: 9.52,
  acPipeGas: 15.88,
  acPipeChargePerM: 0.06,
  outdoorW: 1000,
  outdoorD: 800,
}
