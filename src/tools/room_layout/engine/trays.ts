/**
 * 走线架阶段：手工 tray 保留，自动 tray 由 engine/router 在房间内重新布线。
 */
import type { LayoutDoc, Issue, SceneEquipment, SceneRow, SceneTray } from '../model/types'
import { rectCenter } from '../model/geom'
import type { RoomModel } from './room'
import { routeTrays } from './router'

export interface TrayBuild {
  trays: SceneTray[]
  issues: Issue[]
}

export function buildTrays(
  doc: LayoutDoc,
  room: RoomModel,
  rows: SceneRow[],
  support: SceneEquipment[],
): TrayBuild {
  const manualTrays: SceneTray[] = doc.items
    .filter((item) => item.kind === 'tray')
    .map((item) => ({
      id: item.id,
      points: item.points.map((point) => ({ ...point })),
      width: item.width,
      role: item.role,
      rowId: item.rowId,
      origin: 'manual',
      locked: true,
    }))

  const feeder = support.find((item) => item.kind === 'feeder')
  return routeTrays({
    doc,
    room,
    rows,
    feeder: feeder ? rectCenter(feeder.rect) : null,
    manualTrays,
  })
}

export function trayTotalLength(trays: SceneTray[]): number {
  let total = 0
  for (const tray of trays) {
    for (let index = 1; index < tray.points.length; index += 1) {
      total += Math.hypot(
        tray.points[index]!.x - tray.points[index - 1]!.x,
        tray.points[index]!.y - tray.points[index - 1]!.y,
      )
    }
  }
  return total
}
