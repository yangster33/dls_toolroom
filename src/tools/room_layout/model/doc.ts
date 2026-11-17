/**
 * LayoutDoc 的创建、归一化与小型查询工具。
 *
 * 只处理可序列化数据；不依赖 Vue，便于单测和持久化。
 *
 * schema 3（2026-11-14）：
 * - `levels` 是唯一真相，`room.outline` 是 `levels[0].outline` 的别名；
 * - 旧 schema 2 文档由 `room.outline` 自动生成 `L1`；
 * - 楼梯/门窗放在 `stairs` / `openings`，不进 `items`。
 */
import { DEFAULT_RULES } from '../rules'
import type { LayoutRules, Point } from '../types'
import { bboxOfPoints, polygonArea, snapPoint } from './geom'
import {
  DEFAULT_LEVEL_HEIGHT,
  DEFAULT_STAIR_WIDTH,
  DEFAULT_WALL_THICKNESS,
  OPENING_LABELS,
  normalizeOpeningKind,
} from './levels'
import type {
  BBox,
  EquipmentItem,
  GuideItem,
  LayoutDoc,
  LayoutItem,
  Level,
  OpeningItem,
  OpeningKind,
  RowItem,
  StageKey,
  StairDirection,
  StairItem,
  SupportKind,
  TrayItem,
} from './types'

export const DOC_SCHEMA = 3 as const
export const STORAGE_KEY = 'dls.room_layout.doc.v3'
/** 旧存储键：只读回退，迁移后写回 STORAGE_KEY。 */
export const LEGACY_STORAGE_KEYS = ['dls.room_layout.doc.v2'] as const

export const DEFAULT_OUTLINE: Point[] = [
  { x: 0, y: 0 },
  { x: 12000, y: 0 },
  { x: 12000, y: 8000 },
  { x: 0, y: 8000 },
]

const DEFAULT_LEVEL_ID = 'L1'
const DEFAULT_LEVEL_NAME = '1F'

export function createDefaultDoc(): LayoutDoc {
  const outline = DEFAULT_OUTLINE.map((point) => ({ ...point }))
  return {
    schema: DOC_SCHEMA,
    name: '机房平面方案',
    updatedAt: new Date().toISOString(),
    levels: [
      {
        id: DEFAULT_LEVEL_ID,
        name: DEFAULT_LEVEL_NAME,
        elevation: 0,
        height: DEFAULT_LEVEL_HEIGHT,
        outline,
        wallThickness: DEFAULT_WALL_THICKNESS,
        voids: [],
      },
    ],
    activeLevelId: DEFAULT_LEVEL_ID,
    stairs: [],
    openings: [],
    guides: [],
    northAngle: 0,
    room: { outline: outline.map((point) => ({ ...point })) },
    goals: {
      cabinetCount: 24,
      powerCount: 4,
      batteryCount: 4,
      acCount: 4,
      reservedRatio: 0.1,
    },
    rules: { ...DEFAULT_RULES },
    auto: {
      perRow: 0,
      powerSide: 'auto',
      batterySide: 'auto',
      seed: 20261113,
      autoAddRow: true,
    },
    items: [],
  }
}

export function cloneDoc(doc: LayoutDoc): LayoutDoc {
  return JSON.parse(JSON.stringify(doc)) as LayoutDoc
}

export function makeId(prefix: string): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}-${cryptoApi.randomUUID()}`
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function normalizeRules(input: Partial<LayoutRules> | undefined): LayoutRules {
  const merged: LayoutRules = { ...DEFAULT_RULES, ...input }
  const keys = Object.keys(DEFAULT_RULES) as Array<keyof LayoutRules>
  for (const key of keys) {
    const value = finite(merged[key], DEFAULT_RULES[key])
    merged[key] = value > 0 ? value : DEFAULT_RULES[key]
  }
  return merged
}

function normalizeOutline(points: Point[] | undefined): Point[] {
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
function normalizeLevelOutline(points: Point[] | undefined): Point[] {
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

function cleanRing(input: unknown): Point[] {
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

function normalizeVoids(input: unknown): Point[][] {
  if (!Array.isArray(input)) return []
  const voids: Point[][] = []
  for (const hole of input) {
    const cleaned = cleanRing(hole)
    if (cleaned.length >= 3) voids.push(cleaned)
  }
  return voids
}

function normalizeLevels(input: Level[] | undefined, fallbackOutline: Point[]): Level[] {
  const source = Array.isArray(input) ? input : []
  const levels: Level[] = []
  const used = new Set<string>()
  let previousElevation = 0
  source.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object') return
    const baseId =
      typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `L${index + 1}`
    let id = baseId
    let suffix = 2
    while (used.has(id)) {
      id = `${baseId}-${suffix}`
      suffix += 1
    }
    used.add(id)
    const height = Math.max(1000, finite(raw.height, DEFAULT_LEVEL_HEIGHT))
    const fallbackElevation = index === 0 ? 0 : previousElevation
    const elevation = finite(raw.elevation, fallbackElevation)
    previousElevation = elevation + height
    levels.push({
      id,
      name:
        typeof raw.name === 'string' && raw.name.trim()
          ? raw.name.trim()
          : index === 0
            ? DEFAULT_LEVEL_NAME
            : `${index + 1}F`,
      elevation,
      height,
      outline: normalizeLevelOutline(raw.outline),
      wallThickness: Math.max(100, finite(raw.wallThickness, DEFAULT_WALL_THICKNESS)),
      voids: normalizeVoids(raw.voids),
    })
  })
  if (levels.length === 0) {
    return [
      {
        id: DEFAULT_LEVEL_ID,
        name: DEFAULT_LEVEL_NAME,
        elevation: 0,
        height: DEFAULT_LEVEL_HEIGHT,
        outline: normalizeOutline(fallbackOutline),
        wallThickness: DEFAULT_WALL_THICKNESS,
        voids: [],
      },
    ]
  }
  return levels
}

const STAIR_DIRECTIONS: StairDirection[] = ['up', 'down', 'both']

function normalizeStairs(
  input: StairItem[] | undefined,
  levelIds: Set<string>,
  fallbackLevelId: string,
): StairItem[] {
  if (!Array.isArray(input)) return []
  const stairs: StairItem[] = []
  for (const raw of input) {
    if (!raw || typeof raw.id !== 'string') continue
    const levelId =
      typeof raw.levelId === 'string' && levelIds.has(raw.levelId)
        ? raw.levelId
        : fallbackLevelId
    stairs.push({
      id: raw.id,
      kind: 'stair',
      levelId,
      rect: {
        x: finite(raw.rect?.x, 0),
        y: finite(raw.rect?.y, 0),
        w: Math.max(100, finite(raw.rect?.w, 2400)),
        h: Math.max(100, finite(raw.rect?.h, 2400)),
      },
      fromLevelId:
        typeof raw.fromLevelId === 'string' && raw.fromLevelId
          ? raw.fromLevelId
          : levelId,
      toLevelId: typeof raw.toLevelId === 'string' && raw.toLevelId ? raw.toLevelId : levelId,
      direction: STAIR_DIRECTIONS.includes(raw.direction) ? raw.direction : 'up',
      width: Math.max(100, finite(raw.width, DEFAULT_STAIR_WIDTH)),
      label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : '楼梯',
      locked: true,
    })
  }
  return stairs
}

function normalizeOpenings(
  input: OpeningItem[] | undefined,
  levelIds: Set<string>,
  fallbackLevelId: string,
): OpeningItem[] {
  if (!Array.isArray(input)) return []
  const openings: OpeningItem[] = []
  for (const raw of input) {
    if (!raw || typeof raw.id !== 'string') continue
    const openingKind: OpeningKind = normalizeOpeningKind(raw.openingKind)
    const wallEdgeIndex =
      typeof raw.wallEdgeIndex === 'number' && Number.isFinite(raw.wallEdgeIndex)
        ? Math.max(0, Math.round(raw.wallEdgeIndex))
        : undefined
    openings.push({
      id: raw.id,
      kind: 'opening',
      levelId:
        typeof raw.levelId === 'string' && levelIds.has(raw.levelId)
          ? raw.levelId
          : fallbackLevelId,
      openingKind,
      point: { x: finite(raw.point?.x, 0), y: finite(raw.point?.y, 0) },
      angle: finite(raw.angle, 0),
      width: Math.max(100, finite(raw.width, 900)),
      ...(wallEdgeIndex === undefined ? {} : { wallEdgeIndex }),
      swing: raw.swing === 'right' ? 'right' : 'left',
      side: raw.side === 'out' ? 'out' : 'in',
      label:
        typeof raw.label === 'string' && raw.label.trim()
          ? raw.label.trim()
          : OPENING_LABELS[openingKind],
      locked: true,
    })
  }
  return openings
}

/** 指北针角度：0–360°，非法值回落 0 */
function normalizeNorthAngle(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return ((Math.round(value * 10) / 10) % 360 + 360) % 360
}

function normalizeGuides(
  input: GuideItem[] | undefined,
  levelIds: Set<string>,
  fallbackLevelId: string,
): GuideItem[] {
  if (!Array.isArray(input)) return []
  const guides: GuideItem[] = []
  for (const raw of input) {
    if (!raw || typeof raw.id !== 'string') continue
    const points = Array.isArray(raw.points) ? raw.points : []
    if (points.length < 2) continue
    const start = points[0]
    const end = points[1]
    if (
      !start ||
      !end ||
      !Number.isFinite(start.x) ||
      !Number.isFinite(start.y) ||
      !Number.isFinite(end.x) ||
      !Number.isFinite(end.y)
    ) {
      continue
    }
    if (Math.hypot(end.x - start.x, end.y - start.y) < 1) continue
    guides.push({
      id: raw.id,
      kind: 'guide',
      levelId:
        typeof raw.levelId === 'string' && levelIds.has(raw.levelId)
          ? raw.levelId
          : fallbackLevelId,
      points: [
        { x: start.x, y: start.y },
        { x: end.x, y: end.y },
      ],
      label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : '辅助线',
      locked: true,
    })
  }
  return guides
}

function normalizeItem(
  item: LayoutItem,
  levelIds: Set<string>,
  fallbackLevelId: string,
): LayoutItem | null {
  if (!item || typeof item.id !== 'string') return null
  const levelId =
    typeof item.levelId === 'string' && levelIds.has(item.levelId)
      ? item.levelId
      : fallbackLevelId
  switch (item.kind) {
    case 'row': {
      const row: RowItem = {
        id: item.id,
        kind: 'row',
        axis: item.axis === 'y' ? 'y' : 'x',
        x: finite(item.x, 0),
        y: finite(item.y, 0),
        length: Math.max(100, finite(item.length, 1800)),
        label: item.label || 'A',
        angle: finite(item.angle, 0),
        levelId,
        locked: true,
      }
      return row
    }
    case 'cabinet':
    case 'power':
    case 'battery':
    case 'ac':
    case 'feeder': {
      const equipment: EquipmentItem = {
        id: item.id,
        kind: item.kind,
        rect: {
          x: finite(item.rect?.x, 0),
          y: finite(item.rect?.y, 0),
          w: Math.max(100, finite(item.rect?.w, 600)),
          h: Math.max(100, finite(item.rect?.h, 1200)),
        },
        label: item.label || '设备',
        rotation: finite(item.rotation, 0),
        levelId,
        locked: item.locked !== false,
        ...(item.rowId ? { rowId: item.rowId } : {}),
      }
      return equipment
    }
    case 'column':
    case 'keepout': {
      return {
        id: item.id,
        kind: item.kind,
        rect: {
          x: finite(item.rect?.x, 0),
          y: finite(item.rect?.y, 0),
          w: Math.max(100, finite(item.rect?.w, 400)),
          h: Math.max(100, finite(item.rect?.h, 400)),
        },
        label: item.label || (item.kind === 'column' ? '柱' : '禁布'),
        levelId,
        locked: true,
      }
    }
    case 'tray': {
      const points = Array.isArray(item.points)
        ? item.points
            .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
            .map((point) => ({ x: point.x, y: point.y }))
        : []
      if (points.length < 2) return null
      const tray: TrayItem = {
        id: item.id,
        kind: 'tray',
        points,
        width: Math.max(50, finite(item.width, 300)),
        role: item.role === 'branch' ? 'branch' : 'main',
        levelId,
        locked: true,
        ...(item.rowId ? { rowId: item.rowId } : {}),
      }
      return tray
    }
    default:
      return null
  }
}

export function normalizeDoc(input: LayoutDoc): LayoutDoc {
  const draft = input as Partial<LayoutDoc> | undefined
  const goals = draft?.goals ?? createDefaultDoc().goals
  const auto = draft?.auto ?? createDefaultDoc().auto
  const levels = normalizeLevels(draft?.levels, draft?.room?.outline ?? DEFAULT_OUTLINE)
  const levelIds = new Set(levels.map((level) => level.id))
  const fallbackLevelId = levels[0]!.id
  const activeLevelId =
    typeof draft?.activeLevelId === 'string' && levelIds.has(draft.activeLevelId)
      ? draft.activeLevelId
      : fallbackLevelId
  return {
    schema: DOC_SCHEMA,
    name:
      typeof draft?.name === 'string' && draft.name.trim()
        ? draft.name.trim()
        : '机房平面方案',
    updatedAt: new Date().toISOString(),
    levels,
    activeLevelId,
    stairs: normalizeStairs(draft?.stairs, levelIds, fallbackLevelId),
    openings: normalizeOpenings(draft?.openings, levelIds, fallbackLevelId),
    guides: normalizeGuides(draft?.guides, levelIds, fallbackLevelId),
    northAngle: normalizeNorthAngle(draft?.northAngle),
    ...(draft?.axisGrid
      ? {
          axisGrid: {
            spacingX: Math.max(100, finite(draft.axisGrid.spacingX, 6000)),
            spacingY: Math.max(100, finite(draft.axisGrid.spacingY, 6000)),
            ...(draft.axisGrid.origin
              ? {
                  origin: {
                    x: finite(draft.axisGrid.origin.x, 0),
                    y: finite(draft.axisGrid.origin.y, 0),
                  },
                }
              : {}),
          },
        }
      : {}),
    room: { outline: levels[0]!.outline.map((point) => ({ ...point })) },
    goals: {
      cabinetCount: Math.max(0, Math.round(finite(goals.cabinetCount, 24))),
      powerCount: Math.max(0, Math.round(finite(goals.powerCount, 4))),
      batteryCount: Math.max(0, Math.round(finite(goals.batteryCount, 4))),
      acCount: Math.max(0, Math.round(finite(goals.acCount, 4))),
      reservedRatio: Math.min(0.3, Math.max(0, finite(goals.reservedRatio, 0.1))),
    },
    rules: normalizeRules(draft?.rules),
    auto: {
      perRow: Math.max(0, Math.round(finite(auto.perRow, 0))),
      powerSide:
        auto.powerSide === 'left' || auto.powerSide === 'right' ? auto.powerSide : 'auto',
      batterySide:
        auto.batterySide === 'left' || auto.batterySide === 'right' ? auto.batterySide : 'auto',
      seed: Math.round(finite(auto.seed, 20261113)),
      autoAddRow: auto.autoAddRow !== false,
    },
    items: Array.isArray(draft?.items)
      ? draft.items
          .map((item) => normalizeItem(item, levelIds, fallbackLevelId))
          .filter((item): item is LayoutItem => item !== null)
      : [],
  }
}

export function rowItemFromScene(row: {
  id: string
  axis: 'x' | 'y'
  x: number
  y: number
  length: number
  label: string
  angle?: number
  levelId?: string
}): RowItem {
  return {
    id: row.id,
    kind: 'row',
    axis: row.axis,
    x: row.x,
    y: row.y,
    length: row.length,
    label: row.label,
    angle: row.angle ?? 0,
    levelId: row.levelId,
    locked: true,
  }
}

export function docBBox(doc: LayoutDoc): BBox {
  return bboxOfPoints(doc.room.outline)
}

export function docArea(doc: LayoutDoc): number {
  return polygonArea(doc.room.outline)
}

export function nextRowLabel(existing: string[]): string {
  const used = new Set(existing)
  for (let index = 0; index < 52; index += 1) {
    const letter =
      index < 26
        ? String.fromCharCode(65 + index)
        : `A${String.fromCharCode(65 + (index - 26))}`
    if (!used.has(letter)) return letter
  }
  return `R${existing.length + 1}`
}

export function nextManualLabel(prefix: string, existing: string[]): string {
  const used = new Set(existing)
  for (let index = 1; index < 10000; index += 1) {
    const label = `${prefix}${index}`
    if (!used.has(label)) return label
  }
  return `${prefix}${existing.length + 1}`
}

export function stageOfItem(item: LayoutItem): StageKey {
  if (item.kind === 'row') return 'rows'
  if (item.kind === 'cabinet') return 'cabinets'
  if (item.kind === 'tray') return 'trays'
  if (item.kind === 'column' || item.kind === 'keepout') return 'room'
  return 'support'
}

export function manualItemsOfStage(doc: LayoutDoc, stage: StageKey): LayoutItem[] {
  return doc.items.filter((item) => stageOfItem(item) === stage)
}

export function countManualSupport(doc: LayoutDoc, kind: SupportKind): number {
  return doc.items.filter((item) => item.kind === kind).length
}

export function findManualItem(doc: LayoutDoc, id: string): LayoutItem | undefined {
  return doc.items.find((item) => item.id === id)
}

export function snapOutlinePoint(point: Point): Point {
  return snapPoint(point, 100)
}
