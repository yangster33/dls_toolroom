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
  SceneCheck,
  SceneEquipment,
  StageKey,
} from '../model/types'
import type { Point, Rect } from '../types'
import { normalizeDoc } from '../model/doc'
import { bboxOfPoints, polygonArea } from '../model/geom'
import { buildRoom, type RoomModel } from './room'
import { buildRows } from './rows'
import { placeCabinets } from './cabinets'
import { placeSupport } from './support'
import { buildTrays, trayTotalLength } from './trays'
import { buildCables } from './cables'
import { runChecks } from './checks'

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

function fallbackRoom(doc: LayoutDoc): RoomModel {
  const outline = doc.room.outline
  const bbox = bboxOfPoints(outline)
  return {
    outline,
    area: polygonArea(outline),
    bbox,
    columns: [],
    keepouts: [],
    obstacles: [],
    issues: [],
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

export function compute(input: LayoutDoc): LayoutScene {
  const doc = normalizeDoc(input)
  const issues: Issue[] = []

  const room = guard('room', issues, () => buildRoom(doc), fallbackRoom(doc))
  const rowBuild = guard('rows', issues, () => buildRows(doc, room), { rows: [], issues: [] })
  const cabinetBuild = guard('cabinets', issues, () => placeCabinets(doc, room, rowBuild.rows), {
    rows: [],
    equipment: [],
    target: 0,
    issues: [],
  })
  const supportBuild = guard(
    'support',
    issues,
    () => placeSupport(doc, room, cabinetBuild.equipment, cabinetBuild.rows),
    {
      equipment: [],
      issues: [],
    },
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
      runChecks({
        doc,
        room,
        rows: cabinetBuild.rows,
        equipment,
        trays: trayBuild.trays,
        targetCabinets: cabinetBuild.target,
      }),
    [],
  )

  issues.push(
    ...room.issues,
    ...rowBuild.issues,
    ...cabinetBuild.issues,
    ...supportBuild.issues,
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
    feeder: equipment.filter((item) => item.kind === 'feeder').length,
  }

  return {
    outline: room.outline,
    area: room.area,
    bbox: room.bbox,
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
    },
  }
}

export function emptyScene(points: Point[] = []): LayoutScene {
  const outline = points.length >= 3 ? points : []
  const bbox = bboxOfPoints(outline)
  return {
    outline,
    area: polygonArea(outline),
    bbox,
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
      supportCounts: { power: 0, battery: 0, ac: 0, feeder: 0 },
    },
  }
}

export function sceneRect(sceneItem: { rect?: Rect; x?: number; y?: number; length?: number; depth?: number }): Rect {
  if (sceneItem.rect) return sceneItem.rect
  return {
    x: sceneItem.x ?? 0,
    y: sceneItem.y ?? 0,
    w: sceneItem.length ?? 0,
    h: sceneItem.depth ?? 0,
  }
}
