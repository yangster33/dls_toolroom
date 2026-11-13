/**
 * LayoutDoc 的创建、归一化与小型查询工具。
 *
 * 只处理可序列化数据；不依赖 Vue，便于单测和持久化。
 */
import { DEFAULT_RULES } from '../rules'
import type { LayoutRules, Point } from '../types'
import { bboxOfPoints, polygonArea, snapPoint } from './geom'
import type {
  BBox,
  EquipmentItem,
  LayoutDoc,
  LayoutItem,
  RowItem,
  StageKey,
  SupportKind,
  TrayItem,
} from './types'

export const DOC_SCHEMA = 2 as const
export const STORAGE_KEY = 'dls.room_layout.doc.v2'

export const DEFAULT_OUTLINE: Point[] = [
  { x: 0, y: 0 },
  { x: 12000, y: 0 },
  { x: 12000, y: 8000 },
  { x: 0, y: 8000 },
]

export function createDefaultDoc(): LayoutDoc {
  return {
    schema: DOC_SCHEMA,
    name: '机房平面方案',
    updatedAt: new Date().toISOString(),
    room: { outline: DEFAULT_OUTLINE.map((point) => ({ ...point })) },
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

function normalizeItem(item: LayoutItem): LayoutItem | null {
  if (!item || typeof item.id !== 'string') return null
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
  const goals = input.goals ?? createDefaultDoc().goals
  const auto = input.auto ?? createDefaultDoc().auto
  const outline = normalizeOutline(input.room?.outline)
  return {
    schema: DOC_SCHEMA,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : '机房平面方案',
    updatedAt: new Date().toISOString(),
    room: { outline },
    goals: {
      cabinetCount: Math.max(0, Math.round(finite(goals.cabinetCount, 24))),
      powerCount: Math.max(0, Math.round(finite(goals.powerCount, 4))),
      batteryCount: Math.max(0, Math.round(finite(goals.batteryCount, 4))),
      acCount: Math.max(0, Math.round(finite(goals.acCount, 4))),
      reservedRatio: Math.min(0.3, Math.max(0, finite(goals.reservedRatio, 0.1))),
    },
    rules: normalizeRules(input.rules),
    auto: {
      perRow: Math.max(0, Math.round(finite(auto.perRow, 0))),
      powerSide:
        auto.powerSide === 'left' || auto.powerSide === 'right' ? auto.powerSide : 'auto',
      batterySide:
        auto.batterySide === 'left' || auto.batterySide === 'right' ? auto.batterySide : 'auto',
      seed: Math.round(finite(auto.seed, 20261113)),
      autoAddRow: auto.autoAddRow !== false,
    },
    items: Array.isArray(input.items)
      ? input.items.map(normalizeItem).filter((item): item is LayoutItem => item !== null)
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
