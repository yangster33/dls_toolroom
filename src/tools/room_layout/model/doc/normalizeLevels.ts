/**
 * 楼层 / 楼梯 / 门窗 / 辅助线的归一化。
 */
import type { Point } from '../../types'
import {
  DEFAULT_LEVEL_HEIGHT,
  DEFAULT_STAIR_WIDTH,
  DEFAULT_WALL_THICKNESS,
  OPENING_LABELS,
  normalizeOpeningKind,
} from '../levels'
import { defaultFloor } from '../floor'
import type {
  GuideItem,
  Level,
  OpeningItem,
  OpeningKind,
  StairDirection,
  StairItem,
} from '../types'
import { DEFAULT_LEVEL_ID, DEFAULT_LEVEL_NAME, DEFAULT_OUTLINE } from './factory'
import {
  finite,
  normalizeFloor,
  normalizeLevelOutline,
  normalizeOutline,
  normalizeVoids,
} from './values'

export function normalizeLevels(input: Level[] | undefined, fallbackOutline: Point[]): Level[] {
  const source = Array.isArray(input) ? input : []
  const levels: Level[] = []
  const used = new Set<string>()
  let previousElevation = 0
  source.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object') return
    const baseId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `L${index + 1}`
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
      floor: normalizeFloor(raw.floor),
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
        floor: defaultFloor(),
      },
    ]
  }
  return levels
}

const STAIR_DIRECTIONS: StairDirection[] = ['up', 'down', 'both']

export function normalizeStairs(
  input: StairItem[] | undefined,
  levelIds: Set<string>,
  fallbackLevelId: string,
): StairItem[] {
  if (!Array.isArray(input)) return []
  const stairs: StairItem[] = []
  for (const raw of input) {
    if (!raw || typeof raw.id !== 'string') continue
    const levelId =
      typeof raw.levelId === 'string' && levelIds.has(raw.levelId) ? raw.levelId : fallbackLevelId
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
        typeof raw.fromLevelId === 'string' && raw.fromLevelId ? raw.fromLevelId : levelId,
      toLevelId: typeof raw.toLevelId === 'string' && raw.toLevelId ? raw.toLevelId : levelId,
      direction: STAIR_DIRECTIONS.includes(raw.direction) ? raw.direction : 'up',
      width: Math.max(100, finite(raw.width, DEFAULT_STAIR_WIDTH)),
      label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : '楼梯',
      locked: true,
    })
  }
  return stairs
}

export function normalizeOpenings(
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
export function normalizeNorthAngle(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return (((Math.round(value * 10) / 10) % 360) + 360) % 360
}

export function normalizeGuides(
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
