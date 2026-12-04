/**
 * 第 2 步 · 静电地板：场景构建。
 *
 * 地板是「派生图层」：不进 STAGE_ORDER，只依赖房间轮廓 / 洞 / 柱 / 禁布 / 门窗。
 * 任何异常都不向 UI 抛，按空结果 + issue 处理。
 */
import type { Issue, LayoutDoc, Level, SceneFloor } from '../model/types'
import { activeLevel, openingsOnLevel } from '../model/levels'
import {
  computeBom,
  floorLabel,
  floorOf,
  pavingGeometry,
  type PavingGeometry,
} from '../model/floor'
import { bboxOfPoints } from '../model/geom'
import type { RoomModel } from './room'

export interface FloorBuild {
  floor: SceneFloor
  issues: Issue[]
}

function emptyFloor(level: Level): SceneFloor {
  return {
    levelId: level.id,
    kind: 'none',
    height: 0,
    elevation: level.elevation,
    rings: [],
    cutRings: [],
    bom: {
      areaMm2: 0,
      fullPanels: 0,
      cutPanels: 0,
      buyPanels: 0,
      stands: 0,
      beamLengthMm: 0,
      edgeTrimMm: 0,
      ventPanels: 0,
      lossRate: 0,
      panelAreaMm2: 0,
    },
    bbox: bboxOfPoints(level.outline),
  }
}

/** 门类开口总宽（踢脚扣减用）。 */
function doorWidthOn(levelId: string, doc: LayoutDoc): number {
  return openingsOnLevel(doc, levelId)
    .filter((opening) => opening.openingKind.startsWith('door'))
    .reduce((sum, opening) => sum + opening.width, 0)
}

export function buildFloor(doc: LayoutDoc, room: RoomModel): FloorBuild {
  const level = activeLevel(doc, room.levelId)
  const floor = floorOf(level)
  const issues: Issue[] = []

  let geometry: PavingGeometry
  try {
    geometry = pavingGeometry(level, [...room.obstacles, ...room.columns, ...room.keepouts])
  } catch {
    return { floor: emptyFloor(level), issues }
  }

  const bom = computeBom(level, geometry, { doorWidthMm: doorWidthOn(level.id, doc) })
  const skip = floor.kind === 'none'

  if (!skip && floor.height === 0) {
    issues.push({
      id: `floor-height-zero-${level.id}`,
      stage: 'room',
      severity: 'error',
      message: `${level.name} 选了架空活动地板但高度是 0，请填高度或直接跳过本步。`,
      elementIds: [],
    })
  }
  if (!skip && floor.ventRatio > 0 && floor.height < 500) {
    issues.push({
      id: `floor-vent-height-${level.id}`,
      stage: 'room',
      severity: 'error',
      message: `${level.name} 兼作空调静压箱时高度不应小于 500 mm（GB 50174-2017 6.4.4），当前 ${floor.height} mm。`,
      elementIds: [],
    })
  }
  if (!skip && floor.ventRatio === 0 && floor.height > 0 && floor.height < 250) {
    issues.push({
      id: `floor-height-low-${level.id}`,
      stage: 'room',
      severity: 'warning',
      message: `${level.name} 板下走线高度 ${floor.height} mm 小于 250 mm，布线与检修空间可能不足。`,
      elementIds: [],
    })
  }
  if (!skip && floor.mode === 'manual' && floor.patches.length === 0) {
    issues.push({
      id: `floor-manual-empty-${level.id}`,
      stage: 'room',
      severity: 'warning',
      message: `${level.name} 选了“手工铺板区”但还没画区域，先用「画铺板区」画一片。`,
      elementIds: [],
    })
  }
  if (!skip && bom.buyPanels === 0 && !(floor.mode === 'manual' && floor.patches.length === 0)) {
    issues.push({
      id: `floor-empty-${level.id}`,
      stage: 'room',
      severity: 'warning',
      message: `${level.name} 的铺装面积为 0（${floorLabel(level)}），检查房间轮廓或不铺区。`,
      elementIds: [],
    })
  }

  const sceneFloor: SceneFloor = {
    levelId: level.id,
    kind: floor.kind,
    height: floor.height,
    elevation: level.elevation + (skip ? 0 : floor.height),
    rings: geometry.rings,
    cutRings: geometry.cutRings,
    bom,
    bbox: geometry.rings.length ? geometry.bbox : bboxOfPoints(level.outline),
  }

  return { floor: sceneFloor, issues }
}
