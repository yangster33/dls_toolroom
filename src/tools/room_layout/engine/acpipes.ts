/**
 * 空调冷媒铜管（第 3 步）：折线路由 + 长度/冷媒追加量。
 *
 * 口径（2026-11-18）：
 * - 长度 = 折线各段之和 + 两端垂直段 × 2；
 *   垂直段 = 接管高度（地板面 + 200）↔ 路由高度（地板面 + elevation）；
 * - 液管、气管各按同一路由长度计量（成对敷设）；
 * - 冷媒追加量 = 液管米数 × 系数（默认 0.06 kg/m）；
 * - 允许自由端（无室外机），只提示「至室外机」。
 * 冷凝水管本期不做。
 */
import type { AcPipeItem, Issue, LayoutDoc, SceneAcPipe, SceneEquipment } from '../model/types'
import type { Point } from '../types'
import { pointInPolygon } from '../model/geom'

export interface AcPipeBuild {
  pipes: SceneAcPipe[]
  issues: Issue[]
}

const TAKEOFF_HEIGHT = 200
const MAX_LENGTH = 30_000
const MAX_LEVEL_DIFF = 15_000

function polylineLength(points: Point[]): number {
  let total = 0
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]!
    const current = points[index]!
    total += Math.hypot(current.x - previous.x, current.y - previous.y)
  }
  return total
}

export function buildAcPipes(
  doc: LayoutDoc,
  outline: Point[],
  equipment: SceneEquipment[],
): AcPipeBuild {
  const pipes: SceneAcPipe[] = []
  const issues: Issue[] = []
  const acIds = new Set(equipment.filter((item) => item.kind === 'ac').map((item) => item.id))

  for (const item of doc.items) {
    if (item.kind !== 'ac-pipe') continue
    const pipe = item as AcPipeItem
    if (pipe.points.length < 2) continue
    const route = polylineLength(pipe.points)
    const vertical = Math.abs(pipe.elevation - TAKEOFF_HEIGHT)
    const length = route + vertical * 2
    const refrigerantKg = Math.round((length / 1000) * doc.rules.acPipeChargePerM * 100) / 100

    pipes.push({
      ...pipe,
      points: pipe.points.map((point) => ({ ...point })),
      length,
      refrigerantKg,
      origin: 'manual',
    })

    if (length > MAX_LENGTH || vertical > MAX_LEVEL_DIFF) {
      issues.push({
        id: `ac-pipe-length-${pipe.id}`,
        stage: 'support',
        severity: 'warning',
        message: `${pipe.label} 路由长 ${(length / 1000).toFixed(1)} m（高差 ${(vertical / 1000).toFixed(1)} m），超过常用限值 30 m / 15 m，铜管投资会明显上升。`,
        elementIds: [pipe.id],
      })
    }
    if (pipe.fromEquipmentId && !acIds.has(pipe.fromEquipmentId)) {
      issues.push({
        id: `ac-pipe-start-${pipe.id}`,
        stage: 'support',
        severity: 'warning',
        message: `${pipe.label} 的起点室内机不存在，已按折线端点计量。`,
        elementIds: [pipe.id],
      })
    }
    if (!pipe.toOpeningId && !pipe.toEquipmentId) {
      issues.push({
        id: `ac-pipe-freeend-${pipe.id}`,
        stage: 'support',
        severity: 'info',
        message: `${pipe.label} 末端为自由端（至室外机），出图时请补室外机位置。`,
        elementIds: [pipe.id],
      })
    }
    const outside = pipe.points.some((point) => !pointInPolygon(point, outline))
    if (outside && !pipe.toOpeningId && !pipe.toEquipmentId) {
      issues.push({
        id: `ac-pipe-outside-${pipe.id}`,
        stage: 'support',
        severity: 'warning',
        message: `${pipe.label} 有折点落在房间外，但没有指定外墙洞；请补外墙洞或收回墙内。`,
        elementIds: [pipe.id],
      })
    }
  }

  return { pipes, issues }
}
