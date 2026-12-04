/**
 * LayoutDoc 创建、克隆与基础常量。
 *
 * 只处理可序列化数据；schema 版本、默认房间与默认文档都在这里。
 */
import { DEFAULT_RULES } from '../../rules'
import type { Point } from '../../types'
import { DEFAULT_LEVEL_HEIGHT, DEFAULT_WALL_THICKNESS } from '../levels'
import { defaultFloor } from '../floor'
import type { LayoutDoc } from '../types'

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

export const DEFAULT_LEVEL_ID = 'L1'
export const DEFAULT_LEVEL_NAME = '1F'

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
        floor: defaultFloor(),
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
      distributionCount: 1,
      batteryCount: 4,
      acCount: 4,
      generatorCount: 0,
      reservedRatio: 0.1,
    },
    rules: { ...DEFAULT_RULES },
    auto: {
      perRow: 0,
      powerSide: 'auto',
      batterySide: 'auto',
      seed: 20261113,
      supportSeed: 20261118,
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
