/**
 * 机柜规格与行带排深的「读时默认值」。
 *
 * 文档里只存用户真的改过的字段；没填的在这里补默认，避免 `normalizeDoc` 把每个机柜都写胖。
 * 与 `props`（功率/发热/重量）分工：那几项机柜和配套共用，校核与清单已经按 `props` 读。
 */
import type { CabinetFacing, CabinetProps, CabinetType, RowItem } from './types'

export const CABINET_DEFAULT_TYPE: CabinetType = 'server'
export const CABINET_DEFAULT_U = 42
export const CABINET_DEFAULT_FACING: CabinetFacing = 's'
/** U 高合法区间（夹取用） */
export const CABINET_U_MIN = 1
export const CABINET_U_MAX = 60

/** 朝向 → 角度（度，顺时针，0 = 正北 / 房间坐标 -Y） */
export const CABINET_FACING_ANGLE: Record<CabinetFacing, number> = {
  n: 0,
  e: 90,
  s: 180,
  w: 270,
}

export const CABINET_TYPE_LABELS: Record<CabinetType, string> = {
  server: '服务器柜',
  network: '网络柜',
  transmission: '传输柜',
  odf: '光纤配线柜',
  other: '其他',
}

export const CABINET_FACING_LABELS: Record<CabinetFacing, string> = {
  n: '朝北',
  e: '朝东',
  s: '朝南',
  w: '朝西',
}

export interface CabinetSpec {
  cabinetType: CabinetType
  uHeight: number
  facing: CabinetFacing
  facingAngle: number
  servedByColumnHeadId?: string
}

function clampU(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return CABINET_DEFAULT_U
  return Math.min(CABINET_U_MAX, Math.max(CABINET_U_MIN, Math.round(value)))
}

function pickFacing(value: unknown): CabinetFacing {
  return value === 'n' || value === 'e' || value === 's' || value === 'w'
    ? value
    : CABINET_DEFAULT_FACING
}

function pickType(value: unknown): CabinetType {
  return value === 'server' ||
    value === 'network' ||
    value === 'transmission' ||
    value === 'odf' ||
    value === 'other'
    ? value
    : CABINET_DEFAULT_TYPE
}

/** 机柜规格（缺字段补默认、越界夹取）。非机柜也可安全调用。 */
export function cabinetSpecOf(item: { cabinetProps?: CabinetProps }): CabinetSpec {
  const props = item.cabinetProps
  const facing = pickFacing(props?.facing)
  const angle =
    typeof props?.facingAngle === 'number' && Number.isFinite(props.facingAngle)
      ? ((Math.round(props.facingAngle) % 360) + 360) % 360
      : CABINET_FACING_ANGLE[facing]
  return {
    cabinetType: pickType(props?.cabinetType),
    uHeight: clampU(props?.uHeight),
    facing,
    facingAngle: angle,
    ...(typeof props?.servedByColumnHeadId === 'string' && props.servedByColumnHeadId
      ? { servedByColumnHeadId: props.servedByColumnHeadId }
      : {}),
  }
}

/** 行带排深：行带自己的 `depth` 优先，否则回落到全局柜深。 */
export function rowDepthOf(item: Pick<RowItem, 'depth'>, fallback: number): number {
  const own = item.depth
  if (typeof own === 'number' && Number.isFinite(own) && own >= 100) return Math.round(own)
  return Math.max(100, Math.round(fallback))
}

/** 判定「朝向与行带平行」的容差（度）：正面本来应垂直于行进方向。 */
const FACING_ROW_TOLERANCE = 22.5

/**
 * 朝向是否与行带方向平行。
 *
 * 机柜正面应垂直于行带走向（一排柜一起朝冷通道）；平行说明朝向填错了，
 * 只用于 UI 提示，不改数据、不改几何。
 */
export function facingParallelToRow(facingAngle: number, rowAngle: number): boolean {
  const diff = Math.abs((((facingAngle - rowAngle) % 180) + 180) % 180)
  return diff < FACING_ROW_TOLERANCE || diff > 180 - FACING_ROW_TOLERANCE
}

/** U 高夹取（面板输入用）。 */
export function clampUHeight(value: unknown): number {
  return clampU(value)
}
