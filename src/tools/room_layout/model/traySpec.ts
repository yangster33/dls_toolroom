/**
 * 走线架规格与分层的「读时默认值」（第 5 步 P0）。
 *
 * 文档只存用户真的改过的字段；缺的在这里补默认，避免 `normalizeDoc` 把每个 tray 写胖。
 * 分层（tier / medium）是**逻辑标记**，不改 A* 路由，仍是一张二维图与一棵路由树。
 */
import type { Level, TrayItem, TrayKind, TrayMedium } from './types'
import { floorOf } from './floor'
import type { Rect } from '../types'

export const TRAY_DEFAULT_TIER = 0
export const TRAY_DEFAULT_MEDIUM: TrayMedium = 'mixed'
export const TRAY_DEFAULT_ELEVATION = 2400
export const TRAY_DEFAULT_SUPPORT_SPACING = 1500
export const TRAY_DEFAULT_FILL_RATIO = 0.45
/** 桥架高度 / 槽深默认 100mm（GB 50174 线槽高度不宜大于 150mm） */
export const TRAY_DEFAULT_HEIGHT = 100
/** 层号与标高合法区间 */
export const TRAY_TIER_MAX = 8
export const TRAY_ELEVATION_MIN = 100
export const TRAY_ELEVATION_MAX = 6000
/** 桥架高度合法区间（规范 ≤150） */
export const TRAY_HEIGHT_MIN = 30
export const TRAY_HEIGHT_MAX = 150

export const TRAY_MEDIUM_LABELS: Record<TrayMedium, string> = {
  power: '强电',
  signal: '弱电',
  fiber: '光纤',
  mixed: '混合',
}

export const TRAY_KIND_LABELS: Record<TrayKind, string> = {
  main: '主干',
  branch: '分支',
  'fiber-trough': '尾纤槽',
  riser: '竖井',
}

export interface TraySpec {
  tier: number
  medium: TrayMedium
  elevation: number
  height: number
  kind: TrayKind
  supportSpacing: number
  fillRatio: number
  fromLevelId?: string
  toLevelId?: string
  groundBar?: string
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

function clampRatio(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(1, Math.max(0, value))
}

function pickMedium(value: unknown): TrayMedium {
  return value === 'power' || value === 'signal' || value === 'fiber' || value === 'mixed'
    ? value
    : TRAY_DEFAULT_MEDIUM
}

function pickKind(value: unknown, role: 'main' | 'branch'): TrayKind {
  return value === 'main' || value === 'branch' || value === 'fiber-trough' || value === 'riser'
    ? value
    : role
}

/** 走线架规格（缺字段补默认、越界夹取）。老文档无新字段也安全。 */
export function traySpecOf(
  item: { role: 'main' | 'branch' } & Partial<
    Pick<
      TrayItem,
      | 'tier'
      | 'medium'
      | 'elevation'
      | 'height'
      | 'kindType'
      | 'fromLevelId'
      | 'toLevelId'
      | 'supportSpacing'
      | 'fillRatio'
      | 'groundBar'
    >
  >,
  defaults: { elevation: number; fillRatio: number } = {
    elevation: TRAY_DEFAULT_ELEVATION,
    fillRatio: TRAY_DEFAULT_FILL_RATIO,
  },
): TraySpec {
  const kind = pickKind(item.kindType, item.role)
  return {
    tier: clamp(item.tier, 0, TRAY_TIER_MAX, TRAY_DEFAULT_TIER),
    medium: pickMedium(item.medium),
    elevation: clamp(item.elevation, TRAY_ELEVATION_MIN, TRAY_ELEVATION_MAX, defaults.elevation),
    height: clamp(item.height, TRAY_HEIGHT_MIN, TRAY_HEIGHT_MAX, TRAY_DEFAULT_HEIGHT),
    kind,
    supportSpacing: Math.max(
      300,
      clamp(item.supportSpacing, 300, 6000, TRAY_DEFAULT_SUPPORT_SPACING),
    ),
    fillRatio: clampRatio(item.fillRatio, defaults.fillRatio),
    ...(typeof item.fromLevelId === 'string' && item.fromLevelId
      ? { fromLevelId: item.fromLevelId }
      : {}),
    ...(typeof item.toLevelId === 'string' && item.toLevelId ? { toLevelId: item.toLevelId } : {}),
    ...(typeof item.groundBar === 'string' && item.groundBar ? { groundBar: item.groundBar } : {}),
  }
}

/** 地板面标高（第 2 步的基准）。 */
export function floorSurfaceOf(level: Level): number {
  return floorOf(level).kind === 'none' ? level.elevation : level.elevation + floorOf(level).height
}

/** 走线架绝对底标高 = 地板面 + 相对 elevation。 */
export function trayElevationOf(level: Level, item: Parameters<typeof traySpecOf>[0]): number {
  return floorSurfaceOf(level) + traySpecOf(item).elevation
}

/**
 * 走线架所在的**物理层高**：地板面 + 基准标高 + 层号 × tierGap。
 *
 * `elevation` 是用户可覆盖的精确值；`tier` 只是分组，默认按 300mm/层映射，
 * 让「多层」「强弱电垂直间距」有几何口径可算。
 */
export function tierElevationOf(
  level: Level,
  tier: number,
  baseElevation: number,
  tierGap = 300,
): number {
  const safeTier = Math.min(TRAY_TIER_MAX, Math.max(0, Math.round(tier)))
  return floorSurfaceOf(level) + baseElevation + safeTier * Math.max(0, tierGap)
}

/**
 * 走线架顶标高处的**梁下净空**（规范对齐补丁）。
 *
 * 净空 = 层高 − 地板高 −（相对底标高 + 桥架高度）；
 * 用 `height`（垂直占用）而**不是** `width`（水平宽度）——这是本次修的口径错误。
 */
export function trayClearanceOf(level: Level, item: Parameters<typeof traySpecOf>[0]): number {
  const floor = floorOf(level)
  const floorHeight = floor.kind === 'none' ? 0 : floor.height
  const spec = traySpecOf(item)
  return Math.round(level.height - floorHeight - (spec.elevation + spec.height))
}

/**
 * 走线架顶部距楼板/障碍物的净距（与梁下净空是两件事）。
 * = 层高 − 地板高 −（相对标高 + 桥架高度）− tier 抬升；单层时等于梁下净空。
 */
export function trayTopClearanceOf(
  level: Level,
  item: Parameters<typeof traySpecOf>[0],
  tierGap = 300,
): number {
  const spec = traySpecOf(item)
  const floor = floorOf(level)
  const floorHeight = floor.kind === 'none' ? 0 : floor.height
  return Math.round(
    level.height - floorHeight - (spec.elevation + spec.height + spec.tier * Math.max(0, tierGap)),
  )
}

/** SceneTray 上分层字段的形状（注意字段名是 kindType，避免与图元 kind 混淆）。 */
export interface TraySpecFields {
  tier: number
  medium: TrayMedium
  elevation: number
  height: number
  kindType: TrayKind
  supportSpacing: number
  fillRatio: number
  fromLevelId?: string
  toLevelId?: string
  groundBar?: string
}

/** 把读时默认的分层字段挂到 SceneTray 上（manual / auto 都走这里，口径一致）。 */
export function withTraySpec<T extends object>(
  base: T,
  item: Parameters<typeof traySpecOf>[0],
  defaults?: { elevation: number; fillRatio: number },
): T & TraySpecFields {
  const spec = traySpecOf(item, defaults)
  return {
    ...base,
    tier: spec.tier,
    medium: spec.medium,
    elevation: spec.elevation,
    height: spec.height,
    kindType: spec.kind,
    supportSpacing: spec.supportSpacing,
    fillRatio: spec.fillRatio,
    ...(spec.fromLevelId ? { fromLevelId: spec.fromLevelId } : {}),
    ...(spec.toLevelId ? { toLevelId: spec.toLevelId } : {}),
    ...(spec.groundBar ? { groundBar: spec.groundBar } : {}),
  }
}

/** 框选/校核用的折线外接框（避免依赖 canvas 层）。 */
export function trayAabbOf(points: Array<{ x: number; y: number }>): Rect {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY }
}
