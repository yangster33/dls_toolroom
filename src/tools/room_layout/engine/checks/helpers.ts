/**
 * 校核子模块共用的输入、上下文与小工具。
 *
 * `runChecks` 负责组装 one-shot 上下文；具体规则按类别放到 room/layout/clearance/safety/cooling。
 */
import type {
  ClauseRef,
  IssueCategory,
  LayoutDoc,
  Level,
  SceneEquipment,
  SceneIssue,
  SceneRow,
  SceneTray,
} from '../../model/types'
import { pointInPolygon } from '../../model/geom'
import type { FaceObstacle } from '../../model/clearance'
import { DEFAULT_CHECK_CONFIG, type CheckConfig } from '../../model/checkConfig'
import type { RoomModel } from '../room'

/** 默认阈值（保留导出：报告与旧调用可直接引用）。 */
export const CHECK_THRESHOLDS: CheckConfig['thresholds'] = DEFAULT_CHECK_CONFIG.thresholds

/** 不参与净距遮挡的类型：室外机在室外、接地铜排贴地不挡通道。 */
export const CLEARANCE_IGNORE = ['ac-outdoor', 'ground-bar'] as const

export interface CheckInput {
  doc: LayoutDoc
  room: RoomModel
  rows: SceneRow[]
  equipment: SceneEquipment[]
  trays: SceneTray[]
  targetCabinets: number
}

export type AddCheck = (
  key: string,
  label: string,
  category: IssueCategory,
  required: string,
  issues: SceneIssue[],
  options?: {
    severity?: 'error' | 'warning' | 'info'
    okMessage?: string
    empty?: string
    clauseKey?: keyof CheckConfig['thresholds']
    clause?: ClauseRef
  },
) => void

/** 校核过程中共享的只读输入 + 汇总回调。 */
export interface CheckContext {
  doc: LayoutDoc
  room: RoomModel
  rows: SceneRow[]
  equipment: SceneEquipment[]
  trays: SceneTray[]
  cabinets: SceneEquipment[]
  obstacles: FaceObstacle[]
  outside: SceneEquipment[]
  level: Level
  T: CheckConfig['thresholds']
  add: AddCheck
}

export function polylineInsideRoom(
  points: Array<{ x: number; y: number }>,
  outline: Array<{ x: number; y: number }>,
): boolean {
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1]!
    const end = points[index]!
    const length = Math.hypot(end.x - start.x, end.y - start.y)
    const steps = Math.max(1, Math.ceil(length / 300))
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps
      const point = { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t }
      if (!pointInPolygon(point, outline)) return false
    }
  }
  return true
}

export function mm(value: number): string {
  return `${Math.round(value)}mm`
}

export function isDoor(kind: string): boolean {
  return kind.startsWith('door-')
}

/** 机柜/设备 → 净距计算用主体。 */
export function subjectOf(item: SceneEquipment): {
  id: string
  rect: SceneEquipment['rect']
  rotation: number
} {
  return { id: item.id, rect: item.rect, rotation: item.rotation ?? 0 }
}

export function obstacleOf(item: SceneEquipment): FaceObstacle {
  return { ...subjectOf(item), type: item.kind }
}
