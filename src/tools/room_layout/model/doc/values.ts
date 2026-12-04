/**
 * 字段级归一化：规则、轮廓、洞环、地板与配套属性。
 *
 * 只做“把不可信 JSON 变成合法值”，不做文档级组装。
 */
import { DEFAULT_RULES } from '../../rules'
import type { LayoutRules, Point } from '../../types'
import {
  DEFAULT_FLOOR_HEIGHT,
  DEFAULT_FLOOR_PANEL,
  DEFAULT_LOSS_RATE,
  defaultFloor,
} from '../floor'
import type {
  FloorArea,
  FloorAreaKind,
  FloorCutout,
  FloorCutoutKind,
  FloorDoc,
  FloorKind,
  FloorLoadClass,
  FloorPanelFinish,
  FloorPanelMaterial,
  FloorPanelSpec,
  PowerFamily,
  SupportKind,
  SupportProps,
  Terminal,
} from '../types'
import { DEFAULT_OUTLINE } from './factory'

export function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function normalizeRules(input: Partial<LayoutRules> | undefined): LayoutRules {
  const merged: LayoutRules = { ...DEFAULT_RULES, ...input }
  const keys = Object.keys(DEFAULT_RULES) as Array<keyof LayoutRules>
  for (const key of keys) {
    const value = finite(merged[key], DEFAULT_RULES[key])
    merged[key] = value > 0 ? value : DEFAULT_RULES[key]
  }
  return merged
}

export function normalizeOutline(points: Point[] | undefined): Point[] {
  if (!Array.isArray(points)) return DEFAULT_OUTLINE.map((point) => ({ ...point }))
  const cleaned: Point[] = []
  for (const point of points) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    const next = { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }
    const previous = cleaned[cleaned.length - 1]
    if (previous && Math.abs(previous.x - next.x) < 0.01 && Math.abs(previous.y - next.y) < 0.01) {
      continue
    }
    cleaned.push(next)
  }
  if (
    cleaned.length > 1 &&
    Math.abs(cleaned[0]!.x - cleaned[cleaned.length - 1]!.x) < 0.01 &&
    Math.abs(cleaned[0]!.y - cleaned[cleaned.length - 1]!.y) < 0.01
  ) {
    cleaned.pop()
  }
  return cleaned.length >= 3 ? cleaned : DEFAULT_OUTLINE.map((point) => ({ ...point }))
}

/** 楼层轮廓允许暂时不足 3 点（自检报 blocker），但至少要能存。 */
export function normalizeLevelOutline(points: Point[] | undefined): Point[] {
  if (!Array.isArray(points) || points.length === 0) {
    return DEFAULT_OUTLINE.map((point) => ({ ...point }))
  }
  const cleaned: Point[] = []
  for (const point of points) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    const next = { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }
    const previous = cleaned[cleaned.length - 1]
    if (previous && Math.abs(previous.x - next.x) < 0.01 && Math.abs(previous.y - next.y) < 0.01) {
      continue
    }
    cleaned.push(next)
  }
  return cleaned
}

export function cleanRing(input: unknown): Point[] {
  if (!Array.isArray(input)) return []
  const cleaned: Point[] = []
  for (const point of input) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    const next = { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }
    const previous = cleaned[cleaned.length - 1]
    if (previous && Math.abs(previous.x - next.x) < 0.01 && Math.abs(previous.y - next.y) < 0.01) {
      continue
    }
    cleaned.push(next)
  }
  if (
    cleaned.length > 1 &&
    Math.abs(cleaned[0]!.x - cleaned[cleaned.length - 1]!.x) < 0.01 &&
    Math.abs(cleaned[0]!.y - cleaned[cleaned.length - 1]!.y) < 0.01
  ) {
    cleaned.pop()
  }
  return cleaned
}

export function normalizeVoids(input: unknown): Point[][] {
  if (!Array.isArray(input)) return []
  const voids: Point[][] = []
  for (const hole of input) {
    const cleaned = cleanRing(hole)
    if (cleaned.length >= 3) voids.push(cleaned)
  }
  return voids
}

const FLOOR_KINDS: FloorKind[] = ['raised', 'mat', 'none']
const FLOOR_AREA_KINDS: FloorAreaKind[] = ['none', 'mat']
const FLOOR_LOAD_CLASSES: FloorLoadClass[] = ['low', 'mid', 'high']
const FLOOR_MATERIALS: FloorPanelMaterial[] = ['steel', 'calcium', 'ceramic', 'alu', 'wood']
const FLOOR_FINISHES: FloorPanelFinish[] = ['hpl', 'pvc']
const FLOOR_CUTOUT_KINDS: FloorCutoutKind[] = ['cable', 'vent', 'socket', 'base']

export function normalizeFloorAreas(input: unknown): FloorArea[] {
  if (!Array.isArray(input)) return []
  const areas: FloorArea[] = []
  for (const raw of input) {
    if (!raw || typeof raw.id !== 'string') continue
    const ring = cleanRing(raw.ring)
    if (ring.length < 3) continue
    areas.push({
      id: raw.id,
      kind: FLOOR_AREA_KINDS.includes(raw.kind) ? raw.kind : 'none',
      ring,
      label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : '不铺区',
    })
  }
  return areas
}

/** 铺板区：手工绘制的闭合环（与房间求交后生效）。 */
export function normalizeFloorPatches(input: unknown): Point[][] {
  if (!Array.isArray(input)) return []
  const patches: Point[][] = []
  for (const raw of input) {
    const ring = cleanRing(raw)
    if (ring.length >= 3) patches.push(ring)
  }
  return patches
}

const POWER_FAMILIES: PowerFamily[] = ['rectifier', 'column-head', 'distribution']
const TERMINAL_KINDS: Terminal['kind'][] = ['ac-in', 'dc-out', 'battery', 'ground', 'signal']
const TERMINAL_SIDES: Terminal['side'][] = ['N', 'S', 'E', 'W']

export function normalizeTerminals(input: unknown): Terminal[] | undefined {
  if (!Array.isArray(input)) return undefined
  const terminals: Terminal[] = []
  for (const raw of input) {
    if (!raw || typeof raw.id !== 'string') continue
    if (!TERMINAL_KINDS.includes(raw.kind)) continue
    terminals.push({
      id: raw.id,
      kind: raw.kind,
      side: TERMINAL_SIDES.includes(raw.side) ? raw.side : 'N',
      offset: Math.min(1, Math.max(0, finite(raw.offset, 0.5))),
      ...(Number.isFinite(raw.capacityA) ? { capacityA: raw.capacityA } : {}),
    })
  }
  return terminals.length ? terminals : undefined
}

/** 配套属性：只保留合法字段，缺省交给 model/support.ts 的 propsOf 补。 */
export function normalizeSupportProps(kind: SupportKind, input: unknown): SupportProps | undefined {
  if (!input || typeof input !== 'object') return undefined
  const raw = input as Partial<SupportProps>
  const props: SupportProps = {
    mount: raw.mount === 'wall' ? 'wall' : 'floor',
  }
  if (kind === 'power' && POWER_FAMILIES.includes(raw.family as PowerFamily)) {
    props.family = raw.family as PowerFamily
  }
  if (props.mount === 'wall') {
    props.wallHeight = Math.max(0, finite(raw.wallHeight, 1300))
  } else {
    props.baseHeight = Math.max(0, finite(raw.baseHeight, 0))
  }
  if (Number.isFinite(raw.weightKg)) props.weightKg = Math.max(0, raw.weightKg!)
  if (Number.isFinite(raw.powerKw)) props.powerKw = Math.max(0, raw.powerKw!)
  if (Number.isFinite(raw.heatKw)) props.heatKw = Math.max(0, raw.heatKw!)
  if (Number.isFinite(raw.capacityKw)) props.capacityKw = Math.max(0, raw.capacityKw!)
  if (typeof raw.model === 'string' && raw.model.trim()) props.model = raw.model.trim()
  for (const key of [
    'ratedVoltage',
    'ratedCurrentA',
    'circuits',
    'groups',
    'cells',
    'capacityAh',
    'coolingKw',
    'airflowM3h',
    'heightMm',
  ] as const) {
    const value = raw[key]
    if (typeof value === 'number' && Number.isFinite(value)) {
      props[key] = Math.max(0, value)
    }
  }
  if (typeof raw.refrigerant === 'string' && raw.refrigerant.trim()) {
    props.refrigerant = raw.refrigerant.trim()
  }
  if (typeof raw.remark === 'string' && raw.remark.trim()) props.remark = raw.remark.trim()
  if (Array.isArray(raw.servedRowIds)) {
    props.servedRowIds = raw.servedRowIds.filter((id): id is string => typeof id === 'string')
  }
  const terminals = normalizeTerminals(raw.terminals)
  if (terminals) props.terminals = terminals
  if (Number.isFinite(raw.tankLitres)) props.tankLitres = Math.max(0, raw.tankLitres!)
  if (raw.fuelType === 'diesel' || raw.fuelType === 'gas') props.fuelType = raw.fuelType
  if (typeof raw.condensate === 'boolean') props.condensate = raw.condensate
  return props
}

export function normalizeFloorCutouts(input: unknown): FloorCutout[] {
  if (!Array.isArray(input)) return []
  const cutouts: FloorCutout[] = []
  for (const raw of input) {
    if (!raw || typeof raw.id !== 'string') continue
    const point = raw.point
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    cutouts.push({
      id: raw.id,
      kind: FLOOR_CUTOUT_KINDS.includes(raw.kind) ? raw.kind : 'cable',
      point: { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 },
      w: Math.max(50, finite(raw.w, 300)),
      h: Math.max(50, finite(raw.h, 300)),
    })
  }
  return cutouts
}

/** 静电地板：缺省补“全铺 350 / 600×600×35 / 中载 / 5% 损耗”，旧文档自动获得默认地板。 */
export function normalizeFloor(input: unknown): FloorDoc {
  const base = defaultFloor()
  if (!input || typeof input !== 'object') return base
  const raw = input as Partial<FloorDoc>
  const panel: Partial<FloorPanelSpec> = raw.panel ?? {}
  return {
    kind: FLOOR_KINDS.includes(raw.kind as FloorKind) ? (raw.kind as FloorKind) : base.kind,
    mode: raw.mode === 'manual' ? 'manual' : 'full',
    height: Math.max(0, finite(raw.height, DEFAULT_FLOOR_HEIGHT)),
    panel: {
      w: Math.max(100, finite(panel.w, DEFAULT_FLOOR_PANEL.w)),
      d: Math.max(100, finite(panel.d, DEFAULT_FLOOR_PANEL.d)),
      t: Math.max(1, finite(panel.t, DEFAULT_FLOOR_PANEL.t)),
      material: FLOOR_MATERIALS.includes(panel.material as FloorPanelMaterial)
        ? (panel.material as FloorPanelMaterial)
        : DEFAULT_FLOOR_PANEL.material,
      finish: FLOOR_FINISHES.includes(panel.finish as FloorPanelFinish)
        ? (panel.finish as FloorPanelFinish)
        : DEFAULT_FLOOR_PANEL.finish,
    },
    loadClass: FLOOR_LOAD_CLASSES.includes(raw.loadClass as FloorLoadClass)
      ? (raw.loadClass as FloorLoadClass)
      : 'mid',
    lossRate: Math.min(0.5, Math.max(0, finite(raw.lossRate, DEFAULT_LOSS_RATE))),
    ventRatio: Math.min(1, Math.max(0, finite(raw.ventRatio, 0))),
    patches: normalizeFloorPatches(raw.patches),
    areas: normalizeFloorAreas(raw.areas),
    cutouts: normalizeFloorCutouts(raw.cutouts),
  }
}
