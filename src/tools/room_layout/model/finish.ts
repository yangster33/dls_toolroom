/**
 * 步骤完成判据（只判「几何是否成立」，不判合规）。
 *
 * blockers：几何不成立，必须处理；
 * warnings：工程上建议处理，可确认后继续。
 *
 * 本轮只实现第 1 步（房间轮廓）；后续步骤按需追加。
 */
import {
  equipmentPolygon,
  orientedRectInsidePolygon,
  pointInPolygon,
  polygonsOverlap,
  polygonSelfIntersects,
  rowRect,
} from './geom'
import { activeLevel, levelArea, levelHoles, nearestWallEdge, openingsOnLevel } from './levels'
import { netArea, ringInsideRing, ringsOverlap, wallGeometry } from './polygons'
import { floorOf } from './floor'
import { targetCabinetCount } from './stage'
import { floorSurfaceOf, trayClearanceOf, traySpecOf } from './traySpec'
import type { EquipmentItem, LayoutDoc, LayoutScene, SupportProps, TrayItem } from './types'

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

/**
 * 第 4 步 · 机柜完成判据。
 *
 * - 无机柜 → warning（可在步骤卡里勾「本机房无机柜」跳过）；
 * - 目标柜数未达 → warning；
 * - 行带越出房间 / 机柜挂的行带已不存在 → blocker；
 * - 列头柜还没绑定服务列 → warning（第 3 步会提示同一事实，各自在自检里显示）；
 * - 机柜之间重叠 → blocker（配套重叠归第 3 步与校核面板）。
 *
 * 只判「这一版能不能往下走」，不是合规结论；合规项仍由校核面板承担。
 */
export function finishCabinetStep(doc: LayoutDoc, scene?: LayoutScene): FinishResult {
  const blockers: FinishIssue[] = []
  const warnings: FinishIssue[] = []

  const sceneCabinets = scene ? scene.equipment.filter((item) => item.kind === 'cabinet') : []
  const docCabinets = doc.items.filter((item): item is EquipmentItem => item.kind === 'cabinet')
  const cabinetCount = scene ? sceneCabinets.length : docCabinets.length
  const target = scene ? scene.metrics.targetCabinets : targetCabinetCount(doc)

  if (cabinetCount === 0) {
    warnings.push({
      id: 'cab-none',
      message: '还没有机柜：放机柜，或在卡片里勾选「本机房无机柜」。',
      elementIds: [],
    })
  } else if (target > cabinetCount) {
    warnings.push({
      id: 'cab-below-target',
      message: `目标 ${target} 台，当前 ${cabinetCount} 台，还差 ${target - cabinetCount} 台。`,
      elementIds: [],
    })
  }

  if (scene) {
    // 行带越界：口径与校核的 inside 一致（带角度的整块行带都要在房间里）
    for (const row of scene.rows) {
      const inside = orientedRectInsidePolygon(rowRect(row), row.angle, scene.outline, {
        x: row.x,
        y: row.y,
      })
      if (inside) continue
      blockers.push({
        id: `cab-row-outside-${row.id}`,
        message: `行带 ${row.label} 越出了房间轮廓，请缩短或移回室内。`,
        elementIds: [row.id],
      })
    }

    // 机柜挂的行带已不存在：只查文档里的手工柜——自动柜由当前行带现场生成，rowId 必然有效
    const rowIds = new Set(scene.rows.map((row) => row.id))
    for (const item of docCabinets) {
      if (!item.rowId || rowIds.has(item.rowId)) continue
      blockers.push({
        id: `cab-row-missing-${item.id}`,
        message: `${item.label} 所属行带已不存在，请拖到现有行带或重新布列。`,
        elementIds: [item.id],
      })
    }

    // 机柜之间重叠（障碍物、配套不参与这一条）
    for (let index = 0; index < sceneCabinets.length; index += 1) {
      for (let other = index + 1; other < sceneCabinets.length; other += 1) {
        const a = sceneCabinets[index]!
        const b = sceneCabinets[other]!
        if (!polygonsOverlap(equipmentPolygon(a), equipmentPolygon(b))) continue
        blockers.push({
          id: `cab-overlap-${a.id}-${b.id}`,
          message: `${a.label} 与 ${b.label} 重叠。`,
          elementIds: [a.id, b.id],
        })
      }
    }
  }

  const columnHeads = doc.items.filter(
    (item): item is EquipmentItem => item.kind === 'power' && item.props?.family === 'column-head',
  )
  const unboundColumnHeads = columnHeads.filter(
    (item) => (item.props?.servedRowIds ?? []).length === 0,
  )
  if (unboundColumnHeads.length > 0) {
    warnings.push({
      id: 'cab-column-head-unbound',
      message: `${unboundColumnHeads
        .map((item) => item.label)
        .join('、')} 还没绑定服务列；第 4 步可按几何自动归属，也可在属性面板指定。`,
      elementIds: unboundColumnHeads.map((item) => item.id),
    })
  }

  return { blockers, warnings }
}

/**
 * 第 5 步 · 走线架完成判据。
 *
 * - 无主干 / 折线越界 / 跨层无竖井 → blocker；
 * - 机柜列没接（且未声明不接线）、竖井层字段缺失、净空不足、强弱电同层 → warning。
 *
 * 只判「这一版能不能往下走」，不判合规；竖井是二维示意，不做洞口/剖面。
 */
export function finishTrayStep(
  doc: LayoutDoc,
  scene?: LayoutScene,
  skipRowIds: ReadonlySet<string> = new Set(),
): FinishResult {
  const blockers: FinishIssue[] = []
  const warnings: FinishIssue[] = []

  const trays = scene?.trays ?? []
  const hasMain = trays.some((tray) => tray.role === 'main')
  if (!hasMain) {
    blockers.push({
      id: 'tray-no-main',
      message: '还没有主干走线架：点「自动布线」或手工画一条主干。',
      elementIds: [],
    })
  }

  if (scene) {
    // 折线越界：与校核的 tray-outside 同口径
    for (const tray of trays) {
      if (tray.points.every((point) => pointInPolygon(point, scene.outline))) continue
      blockers.push({
        id: `tray-outside-${tray.id}`,
        message: `走线架有段落在房间外，请调整路径。`,
        elementIds: [tray.id],
      })
    }

    // 机柜列没接分支：未声明不接线才算问题
    const coveredRows = new Set(
      trays
        .filter((tray) => tray.role === 'branch' && tray.rowId)
        .map((tray) => tray.rowId as string),
    )
    for (const row of scene.rows) {
      if (coveredRows.has(row.id) || skipRowIds.has(row.id)) continue
      warnings.push({
        id: `tray-row-unconnected-${row.id}`,
        message: `行带 ${row.label} 没有分支接到走线架；如确实不接线，请在卡片里勾选。`,
        elementIds: [row.id],
      })
    }

    // 梁下净空不足：按当前层算，用 height 而不是 width（规范对齐补丁）
    const currentLevel =
      doc.levels.find((level) => level.id === doc.activeLevelId) ?? doc.levels[0]!
    for (const tray of trays) {
      const clearance = trayClearanceOf(currentLevel, tray)
      if (clearance >= doc.rules.trayClearanceMin) continue
      warnings.push({
        id: `tray-clearance-${tray.id}`,
        message: `走线架梁下净空 ${clearance} mm，小于建议 ${doc.rules.trayClearanceMin} mm。`,
        elementIds: [tray.id],
      })
    }

    // 分层与介质：口径与 engine/checks.ts 一致（floorSurface + elevation + tier × gap）
    const floorSurface = floorSurfaceOf(currentLevel)
    const entries = trays.map((tray) => ({
      tray,
      spec: traySpecOf(tray, {
        elevation: doc.rules.trayElevation,
        fillRatio: doc.rules.trayFillRatio,
      }),
      absolute:
        floorSurface +
        (tray.elevation ?? doc.rules.trayElevation) +
        (tray.tier ?? 0) * doc.rules.trayTierGap,
    }))
    const byTier = new Map<number, typeof entries>()
    for (const entry of entries) {
      const list = byTier.get(entry.spec.tier) ?? []
      list.push(entry)
      byTier.set(entry.spec.tier, list)
    }
    // 相邻 tier 高差不足
    const tiers = [...byTier.keys()].sort((a, b) => a - b)
    for (let index = 1; index < tiers.length; index += 1) {
      const prev = tiers[index - 1]!
      const cur = tiers[index]!
      const prevMin = Math.min(...byTier.get(prev)!.map((entry) => entry.absolute))
      const curMin = Math.min(...byTier.get(cur)!.map((entry) => entry.absolute))
      if (curMin - prevMin >= doc.rules.trayTierGap) continue
      warnings.push({
        id: `tray-tier-gap-${prev}-${cur}`,
        message: `第 ${prev} 层与第 ${cur} 层走线架高差 ${Math.round(curMin - prevMin)}mm，小于建议 ${doc.rules.trayTierGap}mm。`,
        elementIds: byTier.get(cur)!.map((entry) => entry.tray.id),
      })
    }
    // 强弱电垂直间距不足
    const power = entries.filter((entry) => entry.spec.medium === 'power')
    const signal = entries.filter((entry) => entry.spec.medium === 'signal')
    if (power.length && signal.length) {
      const gap = Math.abs(
        Math.max(...power.map((entry) => entry.absolute)) -
          Math.min(...signal.map((entry) => entry.absolute)),
      )
      if (gap < doc.rules.trayTierGap) {
        warnings.push({
          id: 'tray-power-signal-gap',
          message: `强电与弱电走线架垂直间距 ${Math.round(gap)}mm，小于建议 ${doc.rules.trayTierGap}mm。`,
          elementIds: [...power, ...signal].map((entry) => entry.tray.id),
        })
      }
    }
    // 光纤与铜缆同 tier（应分槽）
    for (const [tier, list] of byTier) {
      const fiber = list.filter((entry) => entry.spec.medium === 'fiber')
      const copper = list.some(
        (entry) => entry.spec.medium === 'power' || entry.spec.medium === 'signal',
      )
      if (!fiber.length || !copper) continue
      warnings.push({
        id: `tray-fiber-shared-${tier}`,
        message: `第 ${tier} 层光纤与强/弱电同层，宜走专用光纤槽道分槽敷设。`,
        elementIds: fiber.map((entry) => entry.tray.id),
      })
    }
  }

  // 跨层须有竖井
  if (doc.levels.length > 1) {
    const docTrays = doc.items.filter((item): item is TrayItem => item.kind === 'tray')
    const risers = docTrays.filter((item) => traySpecOf(item).kind === 'riser')
    if (risers.length === 0) {
      blockers.push({
        id: 'tray-riser-missing',
        message: `有 ${doc.levels.length} 层但没有竖井走线架（二维示意，填起止层）。`,
        elementIds: [],
      })
    }
    for (const riser of risers) {
      const spec = traySpecOf(riser)
      const ids = new Set(doc.levels.map((level) => level.id))
      if (
        !spec.fromLevelId ||
        !spec.toLevelId ||
        !ids.has(spec.fromLevelId) ||
        !ids.has(spec.toLevelId)
      ) {
        warnings.push({
          id: `tray-riser-invalid-${riser.id}`,
          message: '竖井的起止层没填或指向不存在的楼层。',
          elementIds: [riser.id],
        })
      }
    }
  }

  return { blockers, warnings }
}
