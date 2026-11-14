/**
 * 步骤完成判据（只判「几何是否成立」，不判合规）。
 *
 * blockers：几何不成立，必须处理；
 * warnings：工程上建议处理，可确认后继续。
 *
 * 本轮只实现第 1 步（房间轮廓）；后续步骤按需追加。
 */
import { polygonSelfIntersects } from './geom'
import { activeLevel, levelArea, levelHoles, nearestWallEdge, openingsOnLevel } from './levels'
import { netArea, ringInsideRing, ringsOverlap, wallGeometry } from './polygons'
import type { LayoutDoc } from './types'

export interface FinishIssue {
  id: string
  message: string
  elementIds: string[]
}

export interface FinishResult {
  blockers: FinishIssue[]
  warnings: FinishIssue[]
}

/** 门窗离墙超过该距离（mm）视为没贴在墙上。 */
const OPENING_WALL_TOLERANCE = 300
/** 小于 1 m² 的楼层疑似没画完。 */
const MIN_LEVEL_AREA = 1_000_000

export function finishRoomStep(doc: LayoutDoc): FinishResult {
  const blockers: FinishIssue[] = []
  const warnings: FinishIssue[] = []

  for (const level of doc.levels) {
    if (level.outline.length < 3) {
      blockers.push({
        id: `level-outline-${level.id}`,
        message: `${level.name} 轮廓少于 3 个点，无法形成房间。`,
        elementIds: [],
      })
      continue
    }
    if (polygonSelfIntersects(level.outline)) {
      blockers.push({
        id: `level-self-intersect-${level.id}`,
        message: `${level.name} 轮廓自交，请调整顶点顺序。`,
        elementIds: [],
      })
    }
    if (levelArea(level) < MIN_LEVEL_AREA) {
      warnings.push({
        id: `level-small-${level.id}`,
        message: `${level.name} 面积小于 1 m²，可能还没画完。`,
        elementIds: [],
      })
    }
    const holes = levelHoles(level)
    holes.forEach((hole, index) => {
      if (hole.length < 3 || polygonSelfIntersects(hole)) {
        blockers.push({
          id: `level-hole-invalid-${level.id}-${index}`,
          message: `${level.name} 第 ${index + 1} 个洞无效（不足 3 点或自交）。`,
          elementIds: [],
        })
        return
      }
      if (!ringInsideRing(hole, level.outline)) {
        blockers.push({
          id: `level-hole-outside-${level.id}-${index}`,
          message: `${level.name} 第 ${index + 1} 个洞不在房间内或碰到了外墙。`,
          elementIds: [],
        })
      }
    })
    for (let first = 0; first < holes.length; first += 1) {
      for (let second = first + 1; second < holes.length; second += 1) {
        if (ringsOverlap(holes[first]!, holes[second]!)) {
          blockers.push({
            id: `level-hole-overlap-${level.id}-${first}-${second}`,
            message: `${level.name} 第 ${first + 1}、${second + 1} 个洞相交。`,
            elementIds: [],
          })
        }
      }
    }
    if (netArea(level.outline, holes) < 1) {
      warnings.push({
        id: `level-empty-${level.id}`,
        message: `${level.name} 净使用面积为 0，请检查轮廓与洞。`,
        elementIds: [],
      })
    }
    if (level.wallThickness > 0) {
      const wall = wallGeometry(level.outline, holes, level.wallThickness)
      if (!wall.ok) {
        warnings.push({
          id: `level-wall-offset-${level.id}`,
          message: `${level.name} 墙厚 ${level.wallThickness} mm 向外偏移失败，已按单线显示。`,
          elementIds: [],
        })
      }
    }
  }

  const levelIds = new Set(doc.levels.map((level) => level.id))
  for (const stair of doc.stairs) {
    if (!levelIds.has(stair.fromLevelId) || !levelIds.has(stair.toLevelId)) {
      blockers.push({
        id: `stair-level-missing-${stair.id}`,
        message: `楼梯 ${stair.label} 的起止楼层不存在，请重新指定。`,
        elementIds: [stair.id],
      })
      continue
    }
    if (stair.fromLevelId === stair.toLevelId) {
      warnings.push({
        id: `stair-same-level-${stair.id}`,
        message: `楼梯 ${stair.label} 的起止楼层相同，不会形成层间连通。`,
        elementIds: [stair.id],
      })
    }
  }
  if (doc.stairs.length > 0 && doc.levels.length < 2) {
    warnings.push({
      id: 'stair-single-level',
      message: '单层房间里的楼梯只是符号，不会连接楼层。',
      elementIds: doc.stairs.map((stair) => stair.id),
    })
  }

  const level = activeLevel(doc)
  const openings = openingsOnLevel(doc, level.id)
  if (openings.length === 0) {
    warnings.push({
      id: `level-no-opening-${level.id}`,
      message: `${level.name} 还没有门/窗/外墙洞，出图时建议补上。`,
      elementIds: [],
    })
  }
  for (const opening of openings) {
    const edge = nearestWallEdge(level.outline, opening.point)
    if (!edge || edge.distance > OPENING_WALL_TOLERANCE) {
      warnings.push({
        id: `opening-off-wall-${opening.id}`,
        message: `${opening.label} 不在墙上，请重新贴墙放置。`,
        elementIds: [opening.id],
      })
    }
  }

  return { blockers, warnings }
}
