/**
 * 线缆束：机柜 → 分支走线架 → 主干走线架图 → 馈线窗。
 * 走线架可能是斜段/折线，所以用图最短路而不是固定“分支 y / 主干 y”。
 */
import type { CableKind } from '../types'
import type { Issue, SceneCable, SceneEquipment, SceneTray } from '../model/types'
import { rectCenter } from '../model/geom'
import type { RoomModel } from './room'

const CABLE_KINDS: CableKind[] = ['ac', 'dc', 'fiber', 'signal']

export interface CableBuild {
  cables: SceneCable[]
  issues: Issue[]
}

interface GraphNode {
  key: string
  point: { x: number; y: number }
  edges: Array<{ to: string; weight: number }>
}

function keyOf(point: { x: number; y: number }): string {
  return `${Math.round(point.x)},${Math.round(point.y)}`
}

function buildGraph(trays: SceneTray[]): Map<string, GraphNode> {
  const nodes = new Map<string, GraphNode>()
  const ensure = (point: { x: number; y: number }): GraphNode => {
    const key = keyOf(point)
    let node = nodes.get(key)
    if (!node) {
      node = { key, point: { x: point.x, y: point.y }, edges: [] }
      nodes.set(key, node)
    }
    return node
  }
  for (const tray of trays) {
    for (let index = 1; index < tray.points.length; index += 1) {
      const start = ensure(tray.points[index - 1]!)
      const end = ensure(tray.points[index]!)
      const weight = Math.hypot(end.point.x - start.point.x, end.point.y - start.point.y)
      if (weight > 1e-6) {
        start.edges.push({ to: end.key, weight })
        end.edges.push({ to: start.key, weight })
      }
    }
  }
  return nodes
}

function shortestPaths(
  nodes: Map<string, GraphNode>,
  fromKey: string,
): { dist: Map<string, number>; prev: Map<string, string> } {
  const dist = new Map<string, number>()
  const prev = new Map<string, string>()
  const visited = new Set<string>()
  for (const key of nodes.keys()) dist.set(key, Number.POSITIVE_INFINITY)
  dist.set(fromKey, 0)
  while (visited.size < nodes.size) {
    let current: string | null = null
    let best = Number.POSITIVE_INFINITY
    for (const [key, value] of dist) {
      if (!visited.has(key) && value < best) {
        best = value
        current = key
      }
    }
    if (!current || !Number.isFinite(best)) break
    visited.add(current)
    const node = nodes.get(current)
    if (!node) continue
    for (const edge of node.edges) {
      const next = dist.get(edge.to) ?? Number.POSITIVE_INFINITY
      if (best + edge.weight < next) {
        dist.set(edge.to, best + edge.weight)
        prev.set(edge.to, current)
      }
    }
  }
  return { dist, prev }
}

function pathTo(
  nodes: Map<string, GraphNode>,
  prev: Map<string, string>,
  targetKey: string,
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = []
  let cursor: string | undefined = targetKey
  while (cursor) {
    const node = nodes.get(cursor)
    if (node) points.push({ ...node.point })
    cursor = prev.get(cursor)
  }
  return points.reverse()
}

function nearestNode(
  nodes: Map<string, GraphNode>,
  point: { x: number; y: number },
): GraphNode | null {
  let best: GraphNode | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const node of nodes.values()) {
    const distance = Math.hypot(node.point.x - point.x, node.point.y - point.y)
    if (distance < bestDistance) {
      bestDistance = distance
      best = node
    }
  }
  return best
}

function projectOnSegment(
  point: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
): { point: { x: number; y: number }; t: number; distance: number } {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  const t =
    lengthSquared < 1e-6
      ? 0
      : Math.min(
          1,
          Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
        )
  const projected = { x: start.x + t * dx, y: start.y + t * dy }
  return { point: projected, t, distance: Math.hypot(point.x - projected.x, point.y - projected.y) }
}

function nearestOnPolyline(
  point: { x: number; y: number },
  polyline: Array<{ x: number; y: number }>,
): { point: { x: number; y: number }; index: number; t: number; distance: number } | null {
  let best: { point: { x: number; y: number }; index: number; t: number; distance: number } | null =
    null
  for (let index = 0; index < polyline.length - 1; index += 1) {
    const projected = projectOnSegment(point, polyline[index]!, polyline[index + 1]!)
    if (!best || projected.distance < best.distance) {
      best = { point: projected.point, index, t: projected.t, distance: projected.distance }
    }
  }
  return best
}

function branchTail(branch: SceneTray, index: number, t: number): Array<{ x: number; y: number }> {
  const points = branch.points
  const result: Array<{ x: number; y: number }> = []
  const start = points[index]!
  const end = points[index + 1]!
  result.push({
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
  })
  for (let next = index + 1; next < points.length; next += 1) {
    result.push({ ...points[next]! })
  }
  return result
}

function cableLength(points: Array<{ x: number; y: number }>): number {
  let length = 0
  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(
      points[index]!.x - points[index - 1]!.x,
      points[index]!.y - points[index - 1]!.y,
    )
  }
  return length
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
  // 馈线窗已并入第 1 步外墙洞：这里没有洞口信息时按房间右上角兜底
  const feeder = null as SceneEquipment | null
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

  const graph = buildGraph(trays)
  const feederPoint = feeder
    ? rectCenter(feeder.rect)
    : { x: room.bbox.maxX - 400, y: room.bbox.minY + 600 }
  const feederNode = nearestNode(graph, feederPoint)
  const paths = feederNode ? shortestPaths(graph, feederNode.key) : null

  let index = 0
  for (const cabinet of cabinets) {
    if (cabinet.kind !== 'cabinet') continue
    const center = rectCenter(cabinet.rect)
    const branch = trays.find((tray) => tray.role === 'branch' && tray.rowId === cabinet.rowId)
    let points: Array<{ x: number; y: number }> = [center]
    let routed = false
    if (branch && paths) {
      const nearest = nearestOnPolyline(center, branch.points)
      if (nearest) {
        const tail = branchTail(branch, nearest.index, nearest.t)
        const attach = tail[tail.length - 1]!
        const attachNode = nearestNode(graph, attach)
        if (attachNode) {
          const mainPath = pathTo(graph, paths.prev, attachNode.key)
          if (mainPath.length) {
            points = [center, nearest.point, ...tail, ...mainPath]
            routed = true
          }
        }
      }
    }
    if (!routed && paths) {
      const nearest = nearestNode(graph, center)
      if (nearest && Number.isFinite(paths.dist.get(nearest.key) ?? Number.POSITIVE_INFINITY)) {
        points = [center, ...pathTo(graph, paths.prev, nearest.key)]
        routed = true
      }
    }
    if (!routed) {
      const straight = [center, feederPoint]
      points = straight
    }
    cables.push({
      id: `cable-${index}`,
      cabinetId: cabinet.id,
      kind: CABLE_KINDS[index % CABLE_KINDS.length]!,
      points,
      length: cableLength(points),
    })
    index += 1
  }

  return { cables, issues }
}
