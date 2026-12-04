/**
 * 机房内走线架路由：栅格 A* + 多目标接入网络 + 直线简化。
 *
 * 目标：
 * - 自动绕开房间外轮廓、柱、禁布；
 * - 支持任意角度段；
 * - 以馈线窗为根，把每条行带挂点接成一棵走线树。
 */
import type { Point, Rect } from '../types'
import type { Issue, SceneRow, SceneTray } from '../model/types'
import { withTraySpec } from '../model/traySpec'
import {
  bboxOfPoints,
  distancePointToSegment,
  pointInPolygon,
  pointInRect,
  polygonOfRect,
} from '../model/geom'
import type { RoomModel } from './room'

export interface RouteInput {
  doc: {
    rules: {
      trayWidth: number
      branchTrayWidth: number
      trayElevation: number
      trayFillRatio: number
    }
  }
  room: RoomModel
  rows: SceneRow[]
  feeder: Point | null
  manualTrays: SceneTray[]
}

export interface RouteResult {
  trays: SceneTray[]
  issues: Issue[]
}

interface Cell {
  ix: number
  iy: number
}

class MinHeap {
  private items: Array<{ key: string; priority: number }> = []

  push(key: string, priority: number): void {
    this.items.push({ key, priority })
    let index = this.items.length - 1
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (this.items[parent]!.priority <= this.items[index]!.priority) break
      ;[this.items[parent], this.items[index]] = [this.items[index]!, this.items[parent]!]
      index = parent
    }
  }

  pop(): { key: string; priority: number } | null {
    const first = this.items[0]
    if (!first) return null
    const last = this.items.pop()!
    if (this.items.length) {
      this.items[0] = last
      let index = 0
      for (;;) {
        const left = index * 2 + 1
        const right = left + 1
        let smallest = index
        if (
          left < this.items.length &&
          this.items[left]!.priority < this.items[smallest]!.priority
        ) {
          smallest = left
        }
        if (
          right < this.items.length &&
          this.items[right]!.priority < this.items[smallest]!.priority
        ) {
          smallest = right
        }
        if (smallest === index) break
        ;[this.items[smallest], this.items[index]] = [this.items[index]!, this.items[smallest]!]
        index = smallest
      }
    }
    return first
  }

  get size(): number {
    return this.items.length
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function rowDirection(row: SceneRow): { dir: Point; normal: Point } {
  const rad = (row.angle * Math.PI) / 180
  const dir = { x: Math.cos(rad), y: Math.sin(rad) }
  return { dir, normal: { x: Math.sin(rad), y: -Math.cos(rad) } }
}

function rowStart(row: SceneRow): Point {
  return { x: row.x, y: row.y }
}

function rowEnd(row: SceneRow): Point {
  const { dir } = rowDirection(row)
  return { x: row.x + dir.x * row.length, y: row.y + dir.y * row.length }
}

function offsetPoint(point: Point, normal: Point, distance: number): Point {
  return { x: point.x + normal.x * distance, y: point.y + normal.y * distance }
}

function rowBranchPoints(row: SceneRow, room: RoomModel, clearance: number): Point[] {
  const { normal } = rowDirection(row)
  const start = rowStart(row)
  const end = rowEnd(row)
  const offset = Math.max(120, clearance)
  for (const sign of [1, -1, 0]) {
    const candidateStart = offsetPoint(start, normal, sign * offset)
    const candidateEnd = offsetPoint(end, normal, sign * offset)
    if (
      pointInPolygon(candidateStart, room.outline) &&
      pointInPolygon(candidateEnd, room.outline)
    ) {
      return [candidateStart, candidateEnd]
    }
  }
  return [start, end]
}

class GridRouter {
  readonly cell: number
  readonly minX: number
  readonly minY: number
  readonly cols: number
  readonly rows: number
  private readonly walkableCache = new Map<string, boolean>()
  private readonly room: RoomModel
  private readonly clearance: number

  constructor(room: RoomModel, clearance: number) {
    this.room = room
    this.clearance = clearance
    const box = room.bbox
    const minSide = Math.max(1000, Math.min(box.width, box.height))
    this.cell = clamp(Math.round(minSide / 60 / 50) * 50, 200, 500)
    this.minX = box.minX - this.cell
    this.minY = box.minY - this.cell
    this.cols = Math.ceil((box.width + this.cell * 2) / this.cell) + 1
    this.rows = Math.ceil((box.height + this.cell * 2) / this.cell) + 1
  }

  key(ix: number, iy: number): string {
    return `${ix},${iy}`
  }

  center(ix: number, iy: number): Point {
    return {
      x: this.minX + (ix + 0.5) * this.cell,
      y: this.minY + (iy + 0.5) * this.cell,
    }
  }

  cellOf(point: Point): Cell {
    return {
      ix: Math.floor((point.x - this.minX) / this.cell),
      iy: Math.floor((point.y - this.minY) / this.cell),
    }
  }

  inBounds(ix: number, iy: number): boolean {
    return ix >= 0 && iy >= 0 && ix < this.cols && iy < this.rows
  }

  isWalkable(ix: number, iy: number): boolean {
    if (!this.inBounds(ix, iy)) return false
    const key = this.key(ix, iy)
    const cached = this.walkableCache.get(key)
    if (cached !== undefined) return cached
    const point = this.center(ix, iy)
    let walkable = pointInPolygon(point, this.room.outline)
    if (walkable) {
      for (const obstacle of [...this.room.columns, ...this.room.keepouts]) {
        const expanded: Rect = {
          x: obstacle.x - this.clearance,
          y: obstacle.y - this.clearance,
          w: obstacle.w + this.clearance * 2,
          h: obstacle.h + this.clearance * 2,
        }
        if (pointInRect(point, expanded)) {
          walkable = false
          break
        }
      }
    }
    if (walkable) {
      const outline = this.room.outline
      for (let index = 0; index < outline.length; index += 1) {
        const start = outline[index]!
        const end = outline[(index + 1) % outline.length]!
        if (distancePointToSegment(point, start, end) < this.clearance) {
          walkable = false
          break
        }
      }
    }
    this.walkableCache.set(key, walkable)
    return walkable
  }

  nearestWalkable(point: Point): Cell | null {
    const base = this.cellOf(point)
    if (this.isWalkable(base.ix, base.iy)) return base
    const maxRadius = Math.max(8, Math.ceil(2000 / this.cell))
    for (let radius = 1; radius <= maxRadius; radius += 1) {
      let best: Cell | null = null
      let bestDistance = Number.POSITIVE_INFINITY
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dy = -radius; dy <= radius; dy += 1) {
          if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue
          const ix = base.ix + dx
          const iy = base.iy + dy
          if (!this.isWalkable(ix, iy)) continue
          const center = this.center(ix, iy)
          const distance = Math.hypot(center.x - point.x, center.y - point.y)
          if (distance < bestDistance) {
            bestDistance = distance
            best = { ix, iy }
          }
        }
      }
      if (best) return best
    }
    return null
  }

  lineClear(a: Point, b: Point): boolean {
    const distance = Math.hypot(b.x - a.x, b.y - a.y)
    const steps = Math.max(1, Math.ceil(distance / (this.cell * 0.5)))
    for (let index = 0; index <= steps; index += 1) {
      const t = index / steps
      const point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      const cell = this.cellOf(point)
      if (!this.isWalkable(cell.ix, cell.iy)) return false
    }
    return true
  }

  findPath(start: Point, goals: Point[]): Point[] | null {
    if (goals.length === 0) return null
    const startCell = this.nearestWalkable(start)
    if (!startCell) return null
    const goalCells = new Map<string, Point>()
    for (const goal of goals) {
      const cell = this.nearestWalkable(goal)
      if (cell) goalCells.set(this.key(cell.ix, cell.iy), goal)
    }
    if (goalCells.size === 0) return null

    const startKey = this.key(startCell.ix, startCell.iy)
    const open = new MinHeap()
    const gScore = new Map<string, number>([[startKey, 0]])
    const cameFrom = new Map<string, string>()
    const heuristic = (cell: Cell) => {
      let best = Number.POSITIVE_INFINITY
      for (const goal of goalCells.values()) {
        const center = this.center(cell.ix, cell.iy)
        best = Math.min(best, Math.hypot(goal.x - center.x, goal.y - center.y))
      }
      return best
    }
    open.push(startKey, heuristic(startCell))
    let reached: string | null = null

    while (open.size) {
      const current = open.pop()!
      if (goalCells.has(current.key)) {
        reached = current.key
        break
      }
      const [ix, iy] = current.key.split(',').map(Number) as [number, number]
      const currentG = gScore.get(current.key) ?? Number.POSITIVE_INFINITY
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          if (dx === 0 && dy === 0) continue
          const nx = ix + dx
          const ny = iy + dy
          if (!this.isWalkable(nx, ny)) continue
          if (dx !== 0 && dy !== 0) {
            if (!this.isWalkable(ix + dx, iy) || !this.isWalkable(ix, iy + dy)) continue
          }
          const key = this.key(nx, ny)
          const step = this.cell * (dx !== 0 && dy !== 0 ? Math.SQRT2 : 1)
          const tentative = currentG + step
          if (tentative >= (gScore.get(key) ?? Number.POSITIVE_INFINITY)) continue
          gScore.set(key, tentative)
          cameFrom.set(key, current.key)
          open.push(key, tentative + heuristic({ ix: nx, iy: ny }))
        }
      }
    }

    if (!reached) return null
    const cells: Point[] = []
    let cursor: string | undefined = reached
    while (cursor) {
      const [ix, iy] = cursor.split(',').map(Number) as [number, number]
      cells.push(this.center(ix, iy))
      cursor = cameFrom.get(cursor)
    }
    cells.reverse()
    const goalPoint = goalCells.get(reached)!
    const path = this.simplify([start, ...cells])
    if (
      path.length &&
      Math.hypot(path[path.length - 1]!.x - goalPoint.x, path[path.length - 1]!.y - goalPoint.y) > 1
    ) {
      path.push(goalPoint)
    }
    return path
  }

  private simplify(points: Point[]): Point[] {
    if (points.length <= 2) return points
    const result: Point[] = [points[0]!]
    let index = 0
    while (index < points.length - 1) {
      let next = points.length - 1
      while (next > index + 1 && !this.lineClear(points[index]!, points[next]!)) {
        next -= 1
      }
      result.push(points[next]!)
      index = next
    }
    return result
  }
}

function pathLength(points: Point[]): number {
  let length = 0
  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(
      points[index]!.x - points[index - 1]!.x,
      points[index]!.y - points[index - 1]!.y,
    )
  }
  return length
}

function trayFromPath(
  id: string,
  points: Point[],
  width: number,
  role: 'main' | 'branch',
  defaults: { elevation: number; fillRatio: number },
  rowId?: string,
): SceneTray {
  return withTraySpec(
    {
      id,
      points: points.map((point) => ({ x: point.x, y: point.y })),
      width,
      role,
      ...(rowId ? { rowId } : {}),
      origin: 'auto' as const,
      locked: false,
    },
    { role },
    defaults,
  )
}

export function routeTrays(input: RouteInput): RouteResult {
  const { room, rows, manualTrays, feeder } = input
  const trays: SceneTray[] = manualTrays.map((tray) => ({
    ...tray,
    points: tray.points.map((point) => ({ ...point })),
  }))
  const issues: Issue[] = []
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

  const clearance = input.doc.rules.trayWidth / 2 + 120
  const manualMain = trays.filter((tray) => tray.role === 'main')

  let root = feeder
  if (!root) {
    const box = room.bbox
    root = { x: box.maxX - 400, y: box.minY + 600 }
    issues.push({
      id: 'tray-feeder-fallback',
      stage: 'trays',
      severity: 'warning',
      message: '没有馈线窗，主干按右上方默认落点布线。',
      elementIds: [],
    })
  }

  const router = new GridRouter(room, clearance)
  const network: Point[] = [root]
  for (const tray of manualMain) {
    for (const point of tray.points) network.push({ ...point })
  }

  const terminals = rows.map((row) => {
    const manualBranch = trays.find((tray) => tray.role === 'branch' && tray.rowId === row.id)
    const branchPoints = manualBranch
      ? manualBranch.points.map((point) => ({ ...point }))
      : rowBranchPoints(row, room, clearance)
    const attach = branchPoints[branchPoints.length - 1]!
    return { row, branchPoints, attach, hasManualBranch: Boolean(manualBranch) }
  })

  terminals.sort((a, b) => {
    const da = Math.hypot(a.attach.x - root!.x, a.attach.y - root!.y)
    const db = Math.hypot(b.attach.x - root!.x, b.attach.y - root!.y)
    return da - db
  })

  for (const terminal of terminals) {
    const { row, branchPoints, attach } = terminal
    if (!terminal.hasManualBranch) {
      trays.push(
        trayFromPath(
          `auto-tray-${row.id}`,
          branchPoints,
          input.doc.rules.branchTrayWidth,
          'branch',
          { elevation: input.doc.rules.trayElevation, fillRatio: input.doc.rules.trayFillRatio },
          row.id,
        ),
      )
    }

    const path = router.findPath(attach, network)
    if (!path) {
      issues.push({
        id: `tray-route-${row.id}`,
        stage: 'trays',
        severity: 'warning',
        message: `${row.label} 列到馈线窗没有可走路径；请检查柱/禁布或手工画主干。`,
        elementIds: [row.id],
      })
      continue
    }
    if (pathLength(path) > 1) {
      trays.push(
        trayFromPath(`auto-tray-main-${row.id}`, path, input.doc.rules.trayWidth, 'main', {
          elevation: input.doc.rules.trayElevation,
          fillRatio: input.doc.rules.trayFillRatio,
        }),
      )
      for (const point of path) network.push({ ...point })
    }
  }

  const hasMain = trays.some((tray) => tray.role === 'main')
  if (!hasMain) {
    issues.push({
      id: 'tray-main-missing',
      stage: 'trays',
      severity: 'warning',
      message: '没有生成主干走线架；请检查房间/行带或手工画主干。',
      elementIds: [],
    })
  }

  return { trays, issues }
}

export function trayPointsInsideRoom(tray: SceneTray, room: RoomModel): boolean {
  return tray.points.every((point) => pointInPolygon(point, room.outline))
}

export function aabbOfRow(row: SceneRow): Rect {
  const box = bboxOfPoints(
    polygonOfRect({ x: row.x, y: row.y, w: row.length, h: row.depth }, row.angle, {
      x: row.x,
      y: row.y,
    }),
  )
  return { x: box.minX, y: box.minY, w: box.width, h: box.height }
}
