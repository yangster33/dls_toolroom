/**
 * 走线架阶段：手工 tray 保留，自动 tray 由 engine/router 在房间内重新布线。
 */
import type { LayoutDoc, Issue, SceneEquipment, SceneRow, SceneTray } from '../model/types'
import { withTraySpec } from '../model/traySpec'
import type { Point } from '../types'
import type { RoomModel } from './room'
import { routeTrays } from './router'

/**
 * 当前层的馈线窗点位（第 5 步 P1）。
 *
 * 第 3 步删了 feeder 设备类型，馈线窗并入 `doc.openings` 的 `feeder-window`；
 * 但 `buildTrays` 一直传 `feeder: null`，主干总按房间右上角兜底。这里把它接回来。
 * 取当前层第一个馈线窗；没有就返回 null，router 保留原兜底与 warning。
 */
export function feederPointOf(doc: LayoutDoc): Point | null {
  const opening = (doc.openings ?? []).find(
    (item) => item.openingKind === 'feeder-window' && item.levelId === doc.activeLevelId,
  )
  return opening ? { ...opening.point } : null
}

export interface TrayBuild {
  trays: SceneTray[]
  issues: Issue[]
}

export function buildTrays(
  doc: LayoutDoc,
  room: RoomModel,
  rows: SceneRow[],
  _support: SceneEquipment[],
): TrayBuild {
  const manualTrays: SceneTray[] = doc.items
    .filter((item) => item.kind === 'tray')
    .map((item) =>
      withTraySpec(
        {
          id: item.id,
          points: item.points.map((point) => ({ ...point })),
          width: item.width,
          role: item.role,
          rowId: item.rowId,
          origin: 'manual' as const,
          locked: true,
        },
        item,
        { elevation: doc.rules.trayElevation, fillRatio: doc.rules.trayFillRatio },
      ),
    )

  return routeTrays({
    doc,
    room,
    rows,
    feeder: feederPointOf(doc),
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
