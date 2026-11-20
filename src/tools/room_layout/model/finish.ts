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
import { floorOf } from './floor'
import type { EquipmentItem, LayoutDoc, LayoutScene, SupportProps } from './types'

type SupportPropsLike = Partial<SupportProps>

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

/**
 * 第 3 步 · 配套设备完成判据。
 *
 * - 没有任何电源类（整流柜 / 配电柜）→ warning；
 * - 挂墙设备没填安装高度 → warning；
 * - 列头柜没指定服务列 → warning（第 4 步会补）；
 * - 有空调但一条冷媒铜管都没画 → warning（铜管是投资大头，别漏量）。
 */
export function finishSupportStep(doc: LayoutDoc, scene?: LayoutScene): FinishResult {
  const blockers: FinishIssue[] = []
  const warnings: FinishIssue[] = []
  const sceneSupports = scene ? scene.equipment.filter((item) => item.kind !== 'cabinet') : []
  const supports = sceneSupports.length
    ? []
    : doc.items.filter(
    (item): item is EquipmentItem =>
      item.kind === 'power' ||
      item.kind === 'battery' ||
      item.kind === 'ac' ||
      item.kind === 'generator' ||
      item.kind === 'ground-bar',
    )
  const power = sceneSupports.length
    ? sceneSupports.filter((item) => item.kind === 'power')
    : supports.filter((item) => item.kind === 'power')
  if (power.length === 0) {
    warnings.push({
      id: 'support-no-power',
      message: '还没有整流柜或配电柜，电源系统不成立。',
      elementIds: [],
    })
  }
  const iterable = sceneSupports.length ? sceneSupports : supports
  for (const item of iterable as Array<{
    id: string
    kind: string
    label: string
    props?: SupportPropsLike
  }>) {
    if (item.props?.mount === 'wall' && !(item.props.wallHeight && item.props.wallHeight > 0)) {
      warnings.push({
        id: `support-wall-height-${item.id}`,
        message: `${item.label} 是挂墙设备，但没填安装高度。`,
        elementIds: [item.id],
      })
    }
    if (item.kind === 'power' && item.props?.family === 'column-head') {
      const served = item.props?.servedRowIds ?? []
      if (served.length === 0) {
        warnings.push({
          id: `support-served-${item.id}`,
          message: `${item.label} 还没指定服务哪些机柜列（第 4 步会自动补）。`,
          elementIds: [item.id],
        })
      }
    }
  }
  const acCount = (sceneSupports.length ? sceneSupports : supports).filter(
    (item) => item.kind === 'ac',
  ).length
  const pipes = scene ? scene.acPipes : doc.items.filter((item) => item.kind === 'ac-pipe')
  if (acCount > 0 && pipes.length === 0) {
    warnings.push({
      id: 'support-ac-pipe-missing',
      message: `有 ${acCount} 台空调但还没有冷媒铜管路由，铜管与冷媒追加量没进材料表。`,
      elementIds: [],
    })
  }
  return { blockers, warnings }
}

/**
 * 第 2 步 · 静电地板完成判据。
 *
 * - 跳过本步（kind='none'）直接算完成，不出任何项；
 * - raised 但高度 0、兼静压箱却 < 500 mm → blocker；
 * - 只走线却 < 250 mm、不铺区越界、铺装面积为 0、2F 未铺而 1F 已铺 → warning。
 */
export function finishFloorStep(doc: LayoutDoc): FinishResult {
  const blockers: FinishIssue[] = []
  const warnings: FinishIssue[] = []
  const paved = doc.levels.filter((level) => floorOf(level).kind !== 'none')

  for (const level of doc.levels) {
    const floor = floorOf(level)
    if (floor.kind === 'none') continue

    if (floor.height === 0) {
      blockers.push({
        id: `floor-height-zero-${level.id}`,
        message: `${level.name} 选了架空活动地板但高度是 0，请填高度或直接跳过本步。`,
        elementIds: [],
      })
    }
    if (floor.ventRatio > 0 && floor.height < 500) {
      blockers.push({
        id: `floor-vent-height-${level.id}`,
        message: `${level.name} 兼作空调静压箱时高度不应小于 500 mm（GB 50174-2017 6.4.4），当前 ${floor.height} mm。`,
        elementIds: [],
      })
    }
    if (floor.ventRatio === 0 && floor.height > 0 && floor.height < 250) {
      warnings.push({
        id: `floor-height-low-${level.id}`,
        message: `${level.name} 板下走线高度 ${floor.height} mm 小于 250 mm，布线与检修空间可能不足。`,
        elementIds: [],
      })
    }
    for (const area of floor.areas) {
      if (area.ring.length < 3) {
        warnings.push({
          id: `floor-cut-invalid-${area.id}`,
          message: `${area.label} 的轮廓不足 3 点，已忽略。`,
          elementIds: [area.id],
        })
      }
    }
    if (floor.mode === 'manual' && floor.patches.length === 0) {
      warnings.push({
        id: `floor-manual-empty-${level.id}`,
        message: `${level.name} 选了“手工铺板区”但还没画区域，先用「画铺板区」画一片。`,
        elementIds: [],
      })
    }
    if (
      floor.mode === 'full' &&
      level.outline.length >= 3 &&
      netArea(level.outline, levelHoles(level)) < 1_000_000
    ) {
      warnings.push({
        id: `floor-empty-${level.id}`,
        message: `${level.name} 的铺装面积不足 1 m²（全是洞/不铺区），检查房间轮廓。`,
        elementIds: [],
      })
    }
  }

  if (paved.length > 0 && doc.levels.length > 1) {
    const skipped = doc.levels.filter((level) => floorOf(level).kind === 'none')
    if (skipped.length > 0) {
      warnings.push({
        id: 'floor-partial-levels',
        message: `只有 ${paved.map((level) => level.name).join('、')} 铺了地板；${skipped
          .map((level) => level.name)
          .join('、')} 未铺，出图时请确认这是有意为之。`,
        elementIds: [],
      })
    }
  }

  return { blockers, warnings }
}
