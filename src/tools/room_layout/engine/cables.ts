/**
 * 线缆束：机柜中心 → 分支走线架 → 主干 → 馈线窗，曼哈顿长度估算。
 */
import type { CableKind } from '../types'
import type { Issue, SceneCable, SceneEquipment, SceneTray } from '../model/types'
import { manhattan, rectCenter } from '../model/geom'
import type { RoomModel } from './room'

const CABLE_KINDS: CableKind[] = ['ac', 'dc', 'fiber', 'signal']

export interface CableBuild {
  cables: SceneCable[]
  issues: Issue[]
}

export function buildCables(
  room: RoomModel,
  cabinets: SceneEquipment[],
  support: SceneEquipment[],
  trays: SceneTray[],
): CableBuild {
  const cables: SceneCable[] = []
  const issues: Issue[] = []
  const main = trays.find((tray) => tray.role === 'main')
  const feeder = support.find((item) => item.kind === 'feeder')
  const feederPoint = feeder
    ? rectCenter(feeder.rect)
    : { x: room.bbox.maxX - 400, y: main ? main.points[0]!.y : room.bbox.minY + 600 }

  if (!main) {
    issues.push({
      id: 'cable-no-main',
      stage: 'cables',
      severity: 'warning',
      message: '没有主干走线架，线缆长度按机柜到馈线窗的直线估算。',
      elementIds: [],
    })
  }
  if (!feeder) {
    issues.push({
      id: 'cable-no-feeder',
      stage: 'cables',
      severity: 'warning',
      message: '没有馈线窗，线缆按右上方默认落点估算。',
      elementIds: [],
    })
  }

  let index = 0
  for (const cabinet of cabinets) {
    if (cabinet.kind !== 'cabinet') continue
    const branch = trays.find(
      (tray) => tray.role === 'branch' && tray.rowId === cabinet.rowId,
    )
    const branchY = branch?.points[0]?.y ?? main?.points[0]?.y ?? cabinet.rect.y
    const mainY = main?.points[0]?.y ?? branchY
    const center = rectCenter(cabinet.rect)
    const points = [
      center,
      { x: center.x, y: branchY },
      { x: feederPoint.x, y: branchY },
      { x: feederPoint.x, y: mainY },
      feederPoint,
    ]
    let length = 0
    for (let pointIndex = 1; pointIndex < points.length; pointIndex += 1) {
      length += manhattan(points[pointIndex - 1]!, points[pointIndex]!)
    }
    cables.push({
      id: `cable-${index}`,
      cabinetId: cabinet.id,
      kind: CABLE_KINDS[index % CABLE_KINDS.length]!,
      points,
      length,
    })
    index += 1
  }

  return { cables, issues }
}
