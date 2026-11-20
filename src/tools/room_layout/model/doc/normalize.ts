/**
 * 文档级归一化：楼层/门窗/图元/目标/规则/自动策略一次性组装。
 */
import type { LayoutDoc, LayoutItem } from '../types'
import { DEFAULT_OUTLINE, DOC_SCHEMA, createDefaultDoc } from './factory'
import { normalizeItem } from './items'
import {
  normalizeGuides,
  normalizeLevels,
  normalizeNorthAngle,
  normalizeOpenings,
  normalizeStairs,
} from './normalizeLevels'
import { finite, normalizeRules } from './values'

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
    name: typeof draft?.name === 'string' && draft.name.trim() ? draft.name.trim() : '机房平面方案',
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
      distributionCount: Math.max(0, Math.round(finite(goals.distributionCount, 1))),
      batteryCount: Math.max(0, Math.round(finite(goals.batteryCount, 4))),
      acCount: Math.max(0, Math.round(finite(goals.acCount, 4))),
      generatorCount: Math.max(0, Math.round(finite(goals.generatorCount, 0))),
      reservedRatio: Math.min(0.3, Math.max(0, finite(goals.reservedRatio, 0.1))),
    },
    rules: normalizeRules(draft?.rules),
    auto: {
      perRow: Math.max(0, Math.round(finite(auto.perRow, 0))),
      powerSide: auto.powerSide === 'left' || auto.powerSide === 'right' ? auto.powerSide : 'auto',
      batterySide:
        auto.batterySide === 'left' || auto.batterySide === 'right' ? auto.batterySide : 'auto',
      seed: Math.round(finite(auto.seed, 20261113)),
      supportSeed: Math.round(finite(auto.supportSeed, 20261118)),
      autoAddRow: auto.autoAddRow !== false,
    },
    items: Array.isArray(draft?.items)
      ? draft.items
          .map((item) => normalizeItem(item, levelIds, fallbackLevelId))
          .filter((item): item is LayoutItem => item !== null)
      : [],
  }
}
