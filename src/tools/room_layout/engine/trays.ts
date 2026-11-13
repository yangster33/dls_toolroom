/**
 * 走线架：手工主干/分支保留，自动主干在所有行带上方，自动分支每行一条。
 */
import type { LayoutDoc, Issue, SceneRow, SceneTray, TrayItem } from '../model/types'
import { manhattan } from '../model/geom'
import type { RoomModel } from './room'

export interface TrayBuild {
  trays: SceneTray[]
  issues: Issue[]
}

function trayLength(tray: SceneTray): number {
  let length = 0
  for (let index = 1; index < tray.points.length; index += 1) {
    length += manhattan(tray.points[index - 1]!, tray.points[index]!)
  }
  return length
}

export function buildTrays(doc: LayoutDoc, room: RoomModel, rows: SceneRow[]): TrayBuild {
  const trays: SceneTray[] = []
  const issues: Issue[] = []
  const manualMain = doc.items.some((item) => item.kind === 'tray' && item.role === 'main')
  const manualBranchRows = new Set(
    doc.items
      .filter(
        (item): item is TrayItem =>
          item.kind === 'tray' && item.role === 'branch' && Boolean(item.rowId),
      )
      .map((item) => item.rowId)
      .filter((rowId): rowId is string => Boolean(rowId)),
  )

  for (const item of doc.items) {
    if (item.kind !== 'tray') continue
    trays.push({
      id: item.id,
      points: item.points.map((point) => ({ ...point })),
      width: item.width,
      role: item.role,
      rowId: item.rowId,
      origin: 'manual',
      locked: true,
    })
  }

  if (rows.length === 0) {
    if (trays.length === 0) {
      issues.push({
        id: 'tray-no-rows',
        stage: 'trays',
        severity: 'warning',
        message: '没有行带，无法生成走线架。',
        elementIds: [],
      })
    }
    return { trays, issues }
  }

  const { bbox } = room
  const minRowY = Math.min(...rows.map((row) => row.y))
  const manualMainTray = trays.find((tray) => tray.role === 'main' && tray.origin === 'manual')
  const mainY = manualMainTray
    ? manualMainTray.points[0]!.y
    : Math.max(bbox.minY + 100, minRowY - 300)
  const mainX1 = Math.max(bbox.minX + 100, Math.min(...rows.map((row) => row.x)))
  const mainX2 = Math.min(
    bbox.maxX - 100,
    Math.max(...rows.map((row) => row.x + row.length)),
  )

  const hasMain = manualMain || trays.some((tray) => tray.role === 'main')
  const mainTray = trays.find((tray) => tray.role === 'main')
  const mainXs = mainTray?.points.map((point) => point.x) ?? []
  const mainMinX = mainXs.length ? Math.min(...mainXs) : mainX1
  const mainMaxX = mainXs.length ? Math.max(...mainXs) : mainX2
  if (!manualMain) {
    trays.push({
      id: 'auto-tray-main',
      points: [
        { x: mainX1, y: mainY },
        { x: Math.max(mainX1 + 1, mainX2), y: mainY },
      ],
      width: doc.rules.trayWidth,
      role: 'main',
      origin: 'auto',
      locked: false,
    })
  }

  for (const row of rows) {
    if (manualBranchRows.has(row.id)) continue
    const branchY = Math.max(bbox.minY + 80, row.y - 150)
    const rowEndX = row.x + row.length
    const linkX = Math.min(Math.max(rowEndX, mainMinX), mainMaxX)
    const points = [
      { x: row.x, y: branchY },
      { x: rowEndX, y: branchY },
    ]
    if (hasMain) {
      if (Math.abs(linkX - rowEndX) > 1) points.push({ x: linkX, y: branchY })
      points.push({ x: linkX, y: mainY })
    }
    trays.push({
      id: `auto-tray-${row.id}`,
      points,
      width: doc.rules.branchTrayWidth,
      role: 'branch',
      rowId: row.id,
      origin: 'auto',
      locked: false,
    })
  }

  return { trays, issues }
}

export function trayTotalLength(trays: SceneTray[]): number {
  return trays.reduce((sum, tray) => sum + trayLength(tray), 0)
}
