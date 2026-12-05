/**
 * 布局编排：从 LayoutDoc 全量、确定性地重算完整场景。
 *
 * 每个阶段都用 guard 包裹；任何异常都变成 issue + 部分结果，不向 UI 抛，
 * 保证「手工改坏了也能继续下一步」。
 */
import type {
  Issue,
  LayoutDoc,
  LayoutScene,
  Level,
  SceneCheck,
  SceneEquipment,
  SceneLevel,
  StageKey,
} from '../model/types'
import type { Point, Rect } from '../types'
import { normalizeDoc } from '../model/doc'
import { activeLevel, levelHoles } from '../model/levels'
import { grossArea, wallGeometry } from '../model/polygons'
import { bboxOfPoints, polygonArea } from '../model/geom'
import { buildRoom, type RoomModel } from './room'
import { buildFloor, type FloorBuild } from './floor'
import { doorKeepoutRects, placeSupport, supportClearanceZones, supportFootprints } from './support'
import { buildAcPipes } from './acpipes'
import { buildRows } from './rows'
import { placeCabinets } from './cabinets'
import { buildTrays, trayTotalLength } from './trays'
import { buildCables } from './cables'
import { runChecks } from './checks'
import type { CheckConfig } from '../model/checkConfig'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function guard<T>(stage: StageKey, issues: Issue[], action: () => T, fallback: T): T {
  try {
    return action()
  } catch (error) {
    issues.push({
      id: `stage-error-${stage}`,
      stage,
      severity: 'error',
      message: `${stage} 阶段计算失败，已保留部分结果：${errorMessage(error)}`,
      elementIds: [],
    })
    return fallback
  }
}

function fallbackRoom(level: Level): RoomModel {
  const holes = levelHoles(level)
  const wall = wallGeometry(level.outline, holes, level.wallThickness)
  const bbox = bboxOfPoints(
    wall.structuralOutline.length >= 3 ? wall.structuralOutline : level.outline,
  )
  return {
    levelId: level.id,
    outline: level.outline,
    outerOutline: wall.structuralOutline,
    holes,
    outerHoles: holes,
    area: grossArea(wall.structuralOutline, holes),
    netArea: grossArea(level.outline, holes),
    bbox,
    columns: [],
    keepouts: [],
    obstacles: [],
    issues: [],
  }
}

/** 楼层 → 场景楼层（含面积/包围盒/墙外皮），供楼层切换与自检读取。 */
export function toSceneLevel(level: Level): SceneLevel {
  const holes = levelHoles(level)
  const wall = wallGeometry(level.outline, holes, level.wallThickness)
  const bbox = bboxOfPoints(
    wall.structuralOutline.length >= 3 ? wall.structuralOutline : level.outline,
  )
  return {
    id: level.id,
    name: level.name,
    elevation: level.elevation,
    height: level.height,
    wallThickness: level.wallThickness,
    outline: level.outline.map((point) => ({ ...point })),
    holes: holes.map((hole) => hole.map((point) => ({ ...point }))),
    wallOutline: wall.structuralOutline.map((point) => ({ ...point })),
    area: grossArea(level.outline, holes),
    netArea: grossArea(level.outline, holes),
    bbox,
  }
}

function dedupeIssues(issues: Issue[]): Issue[] {
  const map = new Map<string, Issue>()
  for (const issue of issues) {
    const existing = map.get(issue.id)
    if (!existing || (existing.severity !== 'error' && issue.severity === 'error')) {
      map.set(issue.id, issue)
    }
  }
  return [...map.values()]
}

function stageForCheck(key: string): StageKey {
  if (key === 'room-area' || key === 'inside' || key === 'overlap') return 'room'
  if (key === 'cabinet-count') return 'cabinets'
  if (
    key === 'row-length' ||
    key === 'row-overlap' ||
    key === 'area-utilization' ||
    key === 'reserve' ||
    key === 'aisle'
  ) {
    return 'rows'
  }
  if (key === 'support-count') return 'support'
  if (key === 'tray-main' || key === 'tray-outside') return 'trays'
  return 'cables'
}

export function checksToIssues(checks: SceneCheck[]): Issue[] {
  return checks
    .filter((check) => !check.pass && check.severity !== 'info')
    .map((check) => ({
      id: `check-${check.key}`,
      stage: stageForCheck(check.key),
      severity: check.severity === 'error' ? 'error' : 'warning',
      message: check.message,
      elementIds: check.elementIds,
    }))
}

export interface ComputeOptions {
  /** 校核配置（阈值 + 开关）；缺省用默认值 */
  checks?: CheckConfig
}

export function compute(input: LayoutDoc, options: ComputeOptions = {}): LayoutScene {
  const doc = normalizeDoc(input)
  const issues: Issue[] = []
  const level = activeLevel(doc)

  const room = guard('room', issues, () => buildRoom(doc, level.id), fallbackRoom(level))
  const floorBuild = guard<FloorBuild | null>('room', issues, () => buildFloor(doc, room), null)
  // 顺序倒置（第 3 步）：配套先放，行带/机柜反过来避让配套。
  const supportBuild = guard(
    'support',
    issues,
    () =>
      placeSupport(
        doc,
        room,
        floorBuild?.floor?.rings ?? [],
        Boolean(floorBuild?.floor && floorBuild.floor.kind !== 'none'),
      ),
    { equipment: [], issues: [] },
  )
  // 机柜/行带要同时避开：配套本体、配套维护面、门口通道
  const roomCenter = {
    x: room.bbox.minX + room.bbox.width / 2,
    y: room.bbox.minY + room.bbox.height / 2,
  }
  const supportObstacles = [
    ...supportFootprints(supportBuild.equipment),
    ...supportClearanceZones(doc, supportBuild.equipment, room.outline),
    ...doorKeepoutRects(doc, room.levelId, roomCenter),
  ]
  const rowBuild = guard('rows', issues, () => buildRows(doc, room, supportObstacles), {
    rows: [],
    issues: [],
  })
  const cabinetBuild = guard(
    'cabinets',
    issues,
    () => placeCabinets(doc, room, rowBuild.rows, supportObstacles),
    {
      rows: [],
      equipment: [],
      target: 0,
      issues: [],
    },
  )
  const pipeBuild = guard(
    'support',
    issues,
    () => buildAcPipes(doc, room.outline, supportBuild.equipment),
    { pipes: [], issues: [] },
  )
  const trayBuild = guard(
    'trays',
    issues,
    () => buildTrays(doc, room, cabinetBuild.rows, supportBuild.equipment),
    {
      trays: [],
      issues: [],
    },
  )
  const equipment: SceneEquipment[] = [...cabinetBuild.equipment, ...supportBuild.equipment]
  const cableBuild = guard(
    'cables',
    issues,
    () => buildCables(room, cabinetBuild.equipment, supportBuild.equipment, trayBuild.trays),
    { cables: [], issues: [] },
  )

  const checks = guard(
    'cables',
    issues,
    () =>
      runChecks(
        {
          doc,
          room,
          rows: cabinetBuild.rows,
          equipment,
          trays: trayBuild.trays,
          targetCabinets: cabinetBuild.target,
        },
        options.checks,
      ),
    [],
  )

  issues.push(
    ...room.issues,
    ...(floorBuild?.issues ?? []),
    ...rowBuild.issues,
    ...cabinetBuild.issues,
    ...supportBuild.issues,
    ...pipeBuild.issues,
    ...trayBuild.issues,
    ...cableBuild.issues,
    ...checksToIssues(checks),
  )

  const cabinets = equipment.filter((item) => item.kind === 'cabinet')
  const utilization =
    room.area > 0 ? (cabinets.length * doc.rules.cabinetW * doc.rules.cabinetD) / room.area : 0
  const cableLength = cableBuild.cables.reduce((sum, cable) => sum + cable.length, 0)
  const trayLength = trayTotalLength(trayBuild.trays)
  const score = cableLength / 1000 + (trayLength / 1000) * 0.5 - utilization * 20
  const supportCounts = {
    power: equipment.filter((item) => item.kind === 'power').length,
    battery: equipment.filter((item) => item.kind === 'battery').length,
    ac: equipment.filter((item) => item.kind === 'ac').length,
    'ac-outdoor': equipment.filter((item) => item.kind === 'ac-outdoor').length,
    generator: equipment.filter((item) => item.kind === 'generator').length,
    'ground-bar': equipment.filter((item) => item.kind === 'ground-bar').length,
  }
  const acPipeLength = pipeBuild.pipes.reduce((sum, pipe) => sum + pipe.length, 0)

  return {
    outline: room.outline,
    holes: room.holes,
    wallOutline: room.outerOutline,
    area: room.netArea,
    grossArea: room.area,
    netArea: room.netArea,
    bbox: room.bbox,
    levels: doc.levels.map(toSceneLevel),
    activeLevelId: room.levelId,
    stairs: doc.stairs.map((stair) => ({
      ...stair,
      rect: { ...stair.rect },
      origin: 'manual' as const,
    })),
    openings: doc.openings.map((opening) => ({
      ...opening,
      point: { ...opening.point },
      origin: 'manual' as const,
    })),
    guides: (doc.guides ?? []).map((guide) => ({
      ...guide,
      points: [{ ...guide.points[0] }, { ...guide.points[1] }] as [Point, Point],
      origin: 'manual' as const,
    })),
    floor: floorBuild?.floor ?? null,
    acPipes: pipeBuild.pipes,
    rows: cabinetBuild.rows,
    equipment,
    trays: trayBuild.trays,
    cables: cableBuild.cables,
    checks,
    issues: dedupeIssues(issues),
    metrics: {
      cabinetCount: cabinets.length,
      targetCabinets: cabinetBuild.target,
      rowCount: cabinetBuild.rows.length,
      areaUtilization: utilization,
      cableLengthM: cableLength / 1000,
      trayLengthM: trayLength / 1000,
      coldAisle: cabinetBuild.rows.length > 1 ? doc.rules.coldAisle : 0,
      hotAisle: cabinetBuild.rows.length > 2 ? doc.rules.hotAisle : 0,
      handlingAisle: doc.rules.handlingAisle,
      score,
      supportCounts,
      floorArea: (floorBuild?.floor?.bom.areaMm2 ?? 0) / 1e6,
      floorPanelCount: floorBuild?.floor?.bom.buyPanels ?? 0,
      acPipeLengthM: acPipeLength / 1000,
    },
  }
}

export function emptyScene(points: Point[] = []): LayoutScene {
  const outline = points.length >= 3 ? points : []
  const bbox = bboxOfPoints(outline)
  return {
    outline,
    holes: [],
    wallOutline: outline,
    area: polygonArea(outline),
    grossArea: polygonArea(outline),
    netArea: polygonArea(outline),
    bbox,
    levels: [],
    activeLevelId: '',
    stairs: [],
    openings: [],
    guides: [],
    floor: null,
    acPipes: [],
    rows: [],
    equipment: [],
    trays: [],
    cables: [],
    checks: [],
    issues: [],
    metrics: {
      cabinetCount: 0,
      targetCabinets: 0,
      rowCount: 0,
      areaUtilization: 0,
      cableLengthM: 0,
      trayLengthM: 0,
      coldAisle: 0,
      hotAisle: 0,
      handlingAisle: 0,
      score: 0,
      supportCounts: {
        power: 0,
        battery: 0,
        ac: 0,
        'ac-outdoor': 0,
        generator: 0,
        'ground-bar': 0,
      },
      floorArea: 0,
      floorPanelCount: 0,
      acPipeLengthM: 0,
    },
  }
}

export function sceneRect(sceneItem: {
  rect?: Rect
  x?: number
  y?: number
  length?: number
  depth?: number
}): Rect {
  if (sceneItem.rect) return sceneItem.rect
  return {
    x: sceneItem.x ?? 0,
    y: sceneItem.y ?? 0,
    w: sceneItem.length ?? 0,
    h: sceneItem.depth ?? 0,
  }
}
