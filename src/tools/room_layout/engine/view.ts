/**
 * 手动生成模式下的“稳定场景 + 当前手工项”合并。
 *
 * generated 是上一次点“生成”时的完整场景；draft 是当前文档算出的场景。
 * 显示时：
 * - 正在编辑的房间轮廓、手工设备/行带/走线架取 draft；
 * - 已生成阶段的自动项取 generated，保持不随编辑自动变化；
 * - 手工项覆盖同位置自动项，避免重复显示；
 * - 校核/指标按合并结果重算。
 */
import type {
  LayoutDoc,
  LayoutScene,
  Metrics,
  SceneEquipment,
  SceneRow,
  SceneTray,
} from '../model/types'
import {
  bboxOfPoints,
  equipmentPolygon,
  overlapsAny,
  rowAABB,
} from '../model/geom'
import { stageIndex, targetCabinetCount } from '../model/stage'
import { buildRoom } from './room'
import { runChecks } from './checks'
import { checksToIssues } from './compute'
import { trayTotalLength } from './trays'

function aabbOf(points: LayoutScene['outline']): { x: number; y: number; w: number; h: number } {
  const box = bboxOfPoints(points)
  return { x: box.minX, y: box.minY, w: box.width, h: box.height }
}

function dedupeIssues(issues: LayoutScene['issues']): LayoutScene['issues'] {
  const map = new Map<string, LayoutScene['issues'][number]>()
  for (const issue of issues) map.set(issue.id, issue)
  return [...map.values()]
}

export function mergeScenes(
  doc: LayoutDoc,
  generated: LayoutScene,
  draft: LayoutScene,
  through: number,
): LayoutScene {
  // through 语义：X 阶段已生成 ⇔ through > stageIndex(X)。顺序以 model/stage.ts 为准。
  const supportGenerated = through > stageIndex('support')
  const rowsGenerated = through > stageIndex('rows')
  const cabinetsGenerated = through > stageIndex('cabinets')
  const traysGenerated = through > stageIndex('trays')
  const cablesGenerated = through > stageIndex('cables')

  const manualRows = draft.rows.filter((row) => row.origin === 'manual')
  const manualRowRects = manualRows.map((row) => rowAABB(row))
  const manualRowLabels = new Set(manualRows.map((row) => row.label))
  const autoRowsSource = rowsGenerated
    ? generated.rows.filter((row) => row.origin === 'auto')
    : []
  const droppedRows = autoRowsSource.filter(
    (row) =>
      manualRowLabels.has(row.label) ||
      manualRowRects.some((rect) => overlapsAny(rowAABB(row), [rect])),
  )
  const droppedRowIds = new Set(droppedRows.map((row) => row.id))
  const autoRows = autoRowsSource.filter((row) => !droppedRowIds.has(row.id))
  const rows: SceneRow[] = [...autoRows, ...manualRows]

  const manualEquipment = draft.equipment.filter((item) => item.origin === 'manual')
  const manualRects = manualEquipment.map((item) => aabbOf(equipmentPolygon(item)))
  const autoEquipmentSource = generated.equipment.filter((item) => {
    if (item.origin !== 'auto') return false
    if (item.kind === 'cabinet') return cabinetsGenerated
    return supportGenerated
  })
  const autoEquipment: SceneEquipment[] = autoEquipmentSource.filter((item) => {
    const itemBox = aabbOf(equipmentPolygon(item))
    return (
      !manualRects.some((rect) => overlapsAny(itemBox, [rect])) &&
      !(item.rowId ? droppedRowIds.has(item.rowId) : false)
    )
  })
  const equipment: SceneEquipment[] = [...autoEquipment, ...manualEquipment]

  const manualTrays = draft.trays.filter((tray) => tray.origin === 'manual')
  const manualMain = manualTrays.some((tray) => tray.role === 'main')
  const manualBranchRows = new Set(
    manualTrays
      .filter((tray) => tray.role === 'branch' && tray.rowId)
      .map((tray) => tray.rowId),
  )
  const autoTraysSource = traysGenerated
    ? generated.trays.filter((tray) => tray.origin === 'auto')
    : []
  const autoTrays: SceneTray[] = autoTraysSource.filter(
    (tray) =>
      !(tray.role === 'main' && manualMain) &&
      !(tray.role === 'branch' && tray.rowId ? manualBranchRows.has(tray.rowId) : false) &&
      !(tray.rowId ? droppedRowIds.has(tray.rowId) : false),
  )
  const trays: SceneTray[] = [...autoTrays, ...manualTrays]

  const equipmentIds = new Set(equipment.map((item) => item.id))
  const cables = cablesGenerated
    ? generated.cables.filter((cable) => equipmentIds.has(cable.cabinetId))
    : []

  const outline = draft.outline
  const bbox = bboxOfPoints(outline)
  const room = buildRoom(doc)
  const target = targetCabinetCount(doc)
  const checks = runChecks({
    doc,
    room,
    rows,
    equipment,
    trays,
    targetCabinets: target,
  }).filter((check) => {
    if (!rowsGenerated && ['row-length', 'row-overlap', 'aisle'].includes(check.key)) {
      return false
    }
    if (!cabinetsGenerated && check.key === 'cabinet-count') return false
    if (!supportGenerated && check.key === 'support-count') return false
    if (!traysGenerated && (check.key === 'tray-main' || check.key === 'tray-outside')) return false
    return true
  })
  const issues = dedupeIssues([...room.issues, ...checksToIssues(checks)])

  const cabinets = equipment.filter((item) => item.kind === 'cabinet')
  // 与 compute 同口径：利用率分母用建筑口径面积（含墙厚），不是净使用面积；
  // 否则同一份文档在手动/自动模式下会给出两个利用率与评分。
  const utilization =
    draft.grossArea > 0
      ? (cabinets.length * doc.rules.cabinetW * doc.rules.cabinetD) / draft.grossArea
      : 0
  const cableLength = cables.reduce((sum, cable) => sum + cable.length, 0)
  const trayLength = trayTotalLength(trays)
  const supportCounts = {
    power: equipment.filter((item) => item.kind === 'power').length,
    battery: equipment.filter((item) => item.kind === 'battery').length,
    ac: equipment.filter((item) => item.kind === 'ac').length,
    'ac-outdoor': equipment.filter((item) => item.kind === 'ac-outdoor').length,
    generator: equipment.filter((item) => item.kind === 'generator').length,
    'ground-bar': equipment.filter((item) => item.kind === 'ground-bar').length,
  }
  const metrics: Metrics = {
    cabinetCount: cabinets.length,
    targetCabinets: target,
    rowCount: rows.length,
    areaUtilization: utilization,
    cableLengthM: cableLength / 1000,
    trayLengthM: trayLength / 1000,
    coldAisle: rows.length > 1 ? doc.rules.coldAisle : 0,
    hotAisle: rows.length > 2 ? doc.rules.hotAisle : 0,
    handlingAisle: doc.rules.handlingAisle,
    score: cableLength / 1000 + (trayLength / 1000) * 0.5 - utilization * 20,
    supportCounts,
    floorArea: (draft.floor?.bom.areaMm2 ?? 0) / 1e6,
    floorPanelCount: draft.floor?.bom.buyPanels ?? 0,
    acPipeLengthM: (draft.acPipes ?? []).reduce((sum, pipe) => sum + pipe.length, 0) / 1000,
  }

  return {
    outline,
    holes: draft.holes,
    wallOutline: draft.wallOutline,
    area: draft.area,
    grossArea: draft.grossArea,
    netArea: draft.netArea,
    bbox,
    levels: draft.levels,
    activeLevelId: draft.activeLevelId,
    stairs: draft.stairs,
    openings: draft.openings,
    guides: draft.guides,
    floor: draft.floor ?? null,
    acPipes: draft.acPipes ?? [],
    rows,
    equipment,
    trays,
    cables,
    checks,
    issues,
    metrics,
  }
}
