/**
 * 配套设备（第 3 步）：电源（整流/配电/列头）、电池、空调、油机、接地排。
 *
 * 布放依据（2026-11-18 检索 + 工程惯例）：
 * - GB 50174-2017 §5.1：搬运通道净宽 ≥1.5 m；机柜侧/后维修距 ≥1.0 m；通道 ≥1 m；
 * - 通信电源规范（QB-J-017）：立放电池组之间走道 ≥800；侧面与墙 ≥600（单列沿墙可 100）；
 *   电池组一端靠近出入口时主通道 ≥1500；电池正面与配电屏/ICT 正面 ≥1200；
 * - 精密空调安装要求：不可置于凹处/窄房间末端；两台不要紧靠（气流交叉）；室内机前方 ≥850；
 * - 工程惯例：直流柜靠近蓄电池室，配电柜靠近进线/馈线窗，负荷中心就近；门口 1.5 m 内不布设备。
 *
 * 因此本文件的自动布置是「按组选墙 + 贴角连续 + 组间通道 + 门口/维护面禁布」，
 * 不再是「所有设备挤最长一面墙」。
 */
import type {
  Issue,
  LayoutDoc,
  PowerFamily,
  SceneEquipment,
  SupportKind,
  SupportProps,
} from '../model/types'
import type { Point, Rect } from '../types'
import {
  bboxOfPoints,
  distancePointToSegment,
  equipmentPolygon,
  orientedRectInsidePolygon,
  overlapsAny,
  pointInPolygon,
  polygonOfRect,
  rectCenter,
  rectInsidePolygon,
} from '../model/geom'
import { activeLevel, openingsOnLevel } from '../model/levels'
import { floorElevation, pointInRings } from '../model/floor'
import { isFloorMounted, nextSupportLabel, propsOf, supportDefault } from '../model/support'
import { createRng } from '../rng'
import type { RoomModel } from './room'

export interface SupportBuild {
  equipment: SceneEquipment[]
  issues: Issue[]
}

/** 挂墙设备判定贴墙的容差（mm） */
const WALL_TOLERANCE = 80
/** 门口禁布深度（mm）：GB 50174 搬运通道 1.5 m */
const DOOR_DEPTH = 1500
/** 门口禁布沿墙加宽（mm） */
const DOOR_SIDE = 300

export interface SupportPlan {
  seed: number
  /** 电源组靠哪面短墙 */
  powerSide: 'left' | 'right'
  /** 电池组（电源对侧） */
  batterySide: 'left' | 'right'
  /** 空调贴哪面长墙 */
  acWall: 'top' | 'bottom'
  /** 贴角起始内缩 */
  inset: number
  /** 同组柜间净距 */
  gap: number
  /** 空调之间净距 */
  acGap: number
}

/**
 * 由种子推出一套布放方案：同种子必得同一套（可复现），换种子就是新设计。
 * 手工指定了 powerSide/batterySide 时以手工为准。
 */
export function supportPlanOf(doc: LayoutDoc): SupportPlan {
  const seed = doc.auto.supportSeed ?? 20261118
  const rng = createRng(seed)
  const randomSide: 'left' | 'right' = rng.next() < 0.5 ? 'left' : 'right'
  const powerSide =
    doc.auto.powerSide === 'left' || doc.auto.powerSide === 'right'
      ? doc.auto.powerSide
      : randomSide
  const batterySide =
    doc.auto.batterySide === 'left' || doc.auto.batterySide === 'right'
      ? doc.auto.batterySide
      : powerSide === 'left'
        ? 'right'
        : 'left'
  return {
    seed,
    powerSide,
    batterySide,
    acWall: rng.next() < 0.5 ? 'bottom' : 'top',
    inset: rng.pick([100, 200, 400, 600]),
    gap: rng.pick([150, 200, 300]),
    acGap: rng.pick([800, 1000, 1500]),
  }
}

function addIssue(
  issues: Issue[],
  id: string,
  severity: Issue['severity'],
  message: string,
  elementIds: string[] = [],
): void {
  issues.push({ id, stage: 'support', severity, message, elementIds })
}

function mountElevation(doc: LayoutDoc, props: SupportProps): number {
  const level = activeLevel(doc)
  const base = floorElevation(level)
  return props.mount === 'wall' ? base + (props.wallHeight ?? 1300) : base + (props.baseHeight ?? 0)
}

function distanceToOutline(point: Point, outline: Point[]): number {
  let best = Number.POSITIVE_INFINITY
  for (let index = 0; index < outline.length; index += 1) {
    const start = outline[index]!
    const end = outline[(index + 1) % outline.length]!
    best = Math.min(best, distancePointToSegment(point, start, end))
  }
  return best
}

interface WallSegment {
  start: Point
  end: Point
  length: number
  /** 指向房间内侧的法线 */
  normal: Point
  axis: 'h' | 'v' | 'other'
  /** 该墙靠近哪个角（起点侧） */
  side: string
}

/** 沿净空外环拆墙段；内法线用「墙中点 → 房间中心」近似。 */
function wallSegments(outline: Point[], center: Point): WallSegment[] {
  const segments: WallSegment[] = []
  for (let index = 0; index < outline.length; index += 1) {
    const start = outline[index]!
    const end = outline[(index + 1) % outline.length]!
    const length = Math.hypot(end.x - start.x, end.y - start.y)
    if (length < 400) continue
    const horizontal = Math.abs(end.y - start.y) < 1
    const vertical = Math.abs(end.x - start.x) < 1
    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
    const toCenter = { x: center.x - mid.x, y: center.y - mid.y }
    const norm = Math.hypot(toCenter.x, toCenter.y) || 1
    segments.push({
      start,
      end,
      length,
      normal: { x: toCenter.x / norm, y: toCenter.y / norm },
      axis: horizontal ? 'h' : vertical ? 'v' : 'other',
      side: `${Math.round(start.x)},${Math.round(start.y)}`,
    })
  }
  return segments.sort((a, b) => b.length - a.length)
}

function rectOnSegment(
  segment: WallSegment,
  offset: number,
  alongSize: number,
  depth: number,
  mount: SupportProps['mount'],
): Rect | null {
  const gap = mount === 'wall' ? 0 : 100
  if (segment.axis === 'h') {
    const direction = segment.end.x >= segment.start.x ? 1 : -1
    const y = segment.normal.y >= 0 ? segment.start.y + gap : segment.start.y - gap - depth
    const x = direction > 0 ? segment.start.x + offset : segment.start.x - offset - alongSize
    return { x, y, w: alongSize, h: depth }
  }
  if (segment.axis === 'v') {
    const direction = segment.end.y >= segment.start.y ? 1 : -1
    const x = segment.normal.x >= 0 ? segment.start.x + gap : segment.start.x - gap - depth
    const y = direction > 0 ? segment.start.y + offset : segment.start.y - offset - alongSize
    return { x, y, w: depth, h: alongSize }
  }
  return null
}

/**
 * 门口禁布：门洞前 1.5 m 通道，沿墙方向按门宽加宽 300。
 * `angle` 是「沿墙方向」：0° → 墙是水平的（门朝 ±y 开）；90° → 墙是竖直的（门朝 ±x 开）。
 * 朝房间内侧的方向用「门点 → 房间中心」判定。
 */
export function doorKeepoutRects(doc: LayoutDoc, levelId: string, center: Point): Rect[] {
  const zones: Rect[] = []
  for (const opening of openingsOnLevel(doc, levelId)) {
    if (!opening.openingKind.startsWith('door')) continue
    const wallIsVertical = Math.abs(Math.cos((opening.angle * Math.PI) / 180)) < 0.5
    const along = opening.width + DOOR_SIDE * 2
    if (wallIsVertical) {
      const dir = Math.sign(center.x - opening.point.x) || 1
      const x = dir > 0 ? opening.point.x : opening.point.x - DOOR_DEPTH
      zones.push({ x, y: opening.point.y - along / 2, w: DOOR_DEPTH, h: along })
    } else {
      const dir = Math.sign(center.y - opening.point.y) || 1
      const y = dir > 0 ? opening.point.y : opening.point.y - DOOR_DEPTH
      zones.push({ x: opening.point.x - along / 2, y, w: along, h: DOOR_DEPTH })
    }
  }
  return zones
}

/** 维护面：设备正面（朝房间中心）预留的净距，用来阻止其它设备/机柜贴近。 */
function maintenanceRect(rect: Rect, frontMm: number, roomCenter: Point): Rect {
  const center = rectCenter(rect)
  const dx = roomCenter.x - center.x
  const dy = roomCenter.y - center.y
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { x: rect.x + rect.w, y: rect.y, w: frontMm, h: rect.h }
      : { x: rect.x - frontMm, y: rect.y, w: frontMm, h: rect.h }
  }
  return dy >= 0
    ? { x: rect.x, y: rect.y + rect.h, w: rect.w, h: frontMm }
    : { x: rect.x, y: rect.y - frontMm, w: rect.w, h: frontMm }
}

function frontDistanceOf(kind: string, family: PowerFamily | undefined, doc: LayoutDoc): number {
  if (kind === 'power') return doc.rules.powerFront
  if (kind === 'battery') return doc.rules.batteryAisle
  if (kind === 'ac') return Math.max(850, doc.rules.acFront)
  if (kind === 'generator') return 1500
  return 600
}

/** 落地配套的维护面净距盒子（给机柜/行带避让，也用于 3/4 步校核）。 */
export function supportClearanceZones(
  doc: LayoutDoc,
  equipment: SceneEquipment[],
  outline: Point[],
): Rect[] {
  const center = bboxCenter(outline)
  return equipment
    .filter((item) => isFloorMounted(item.props) && item.kind !== 'ac-outdoor')
    .map((item) =>
      maintenanceRect(item.rect, frontDistanceOf(item.kind, item.props?.family, doc), center),
    )
}

function bboxCenter(points: Point[]): Point {
  const box = bboxOfPoints(points)
  return { x: box.minX + box.width / 2, y: box.minY + box.height / 2 }
}

export function placeSupport(
  doc: LayoutDoc,
  room: RoomModel,
  pavedRings: Point[][] = [],
  floorActive = false,
): SupportBuild {
  const equipment: SceneEquipment[] = []
  const issues: Issue[] = []
  const usedLabels = new Set<string>()
  const manualByKey = new Map<string, number>()
  const roomCenter = bboxCenter(room.outline)
  const segments = wallSegments(room.outline, roomCenter)
  const doorZones = doorKeepoutRects(doc, room.levelId, roomCenter)
  const plan = supportPlanOf(doc)
  const level = activeLevel(doc)

  // 1) 手工项
  for (const item of doc.items) {
    if (
      item.kind === 'row' ||
      item.kind === 'tray' ||
      item.kind === 'column' ||
      item.kind === 'keepout' ||
      item.kind === 'ac-pipe' ||
      item.kind === 'cabinet'
    ) {
      continue
    }
    const props = propsOf(item.kind as SupportKind, item.props, doc)
    const key = item.kind === 'power' ? `power:${props.family}` : item.kind
    manualByKey.set(key, (manualByKey.get(key) ?? 0) + 1)
    usedLabels.add(item.label)
    equipment.push({
      id: item.id,
      kind: item.kind,
      rect: { ...item.rect },
      label: item.label,
      rotation: item.rotation ?? 0,
      origin: 'manual',
      locked: true,
      props,
      elevation: mountElevation(doc, props),
    })

    const outdoor = item.kind === 'ac-outdoor'
    if (!outdoor && !orientedRectInsidePolygon(item.rect, item.rotation ?? 0, room.outline)) {
      addIssue(
        issues,
        `support-out-${item.id}`,
        'error',
        `${item.label} 不在房间轮廓内；已保留，请移回室内。`,
        [item.id],
      )
    }
    if (!outdoor && doorZones.some((zone) => overlapsAny(item.rect, [zone]))) {
      addIssue(
        issues,
        `support-door-${item.id}`,
        'warning',
        `${item.label} 压在门口通道（门洞前 1.5 m 内不布设备），请挪开。`,
        [item.id],
      )
    }
    if (outdoor) {
      // 室外机允许在房间外，不做门口/不铺区/越界判定
    } else if (props.mount === 'wall') {
      const distance = distanceToOutline(rectCenter(item.rect), room.outline)
      if (distance > WALL_TOLERANCE) {
        addIssue(
          issues,
          `support-wall-${item.id}`,
          'warning',
          `${item.label} 是挂墙设备，但离墙 ${Math.round(distance)} mm，请贴墙放置。`,
          [item.id],
        )
      }
    } else if (floorActive && !pointInRings(rectCenter(item.rect), pavedRings)) {
      addIssue(
        issues,
        `support-floor-${item.id}`,
        'warning',
        `${item.label} 是落地设备，但落在了不铺区（无地板）上；请移进铺装范围或改为挂墙。`,
        [item.id],
      )
    }
  }

  // 2) 自动项：按组选墙
  const goals: Array<{ kind: SupportKind; family?: PowerFamily; count: number; key: string }> = [
    {
      kind: 'power',
      family: 'distribution',
      count: doc.goals.distributionCount,
      key: 'power:distribution',
    },
    { kind: 'power', family: 'rectifier', count: doc.goals.powerCount, key: 'power:rectifier' },
    { kind: 'battery', count: doc.goals.batteryCount, key: 'battery' },
    { kind: 'ac', count: doc.goals.acCount, key: 'ac' },
    { kind: 'generator', count: doc.goals.generatorCount, key: 'generator' },
  ]

  const obstacles: Rect[] = [...room.obstacles, ...room.columns, ...room.keepouts, ...doorZones]
  const addFootprint = (item: SceneEquipment) => {
    const box = bboxOfPoints(equipmentPolygon(item))
    obstacles.push({ x: box.minX, y: box.minY, w: box.width, h: box.height })
    if (isFloorMounted(item.props) && item.kind !== 'ac-outdoor') {
      obstacles.push(
        maintenanceRect(
          { x: box.minX, y: box.minY, w: box.width, h: box.height },
          frontDistanceOf(item.kind, item.props?.family, doc),
          roomCenter,
        ),
      )
    }
  }
  equipment.forEach(addFootprint)

  const fits = (rect: Rect, mount: SupportProps['mount']): boolean => {
    if (!rectInsidePolygon(rect, room.outline)) return false
    if (overlapsAny(rect, obstacles, 0)) return false
    if (mount === 'floor' && floorActive) {
      const corners = [
        { x: rect.x, y: rect.y },
        { x: rect.x + rect.w, y: rect.y },
        { x: rect.x + rect.w, y: rect.y + rect.h },
        { x: rect.x, y: rect.y + rect.h },
      ]
      if (corners.some((corner) => !pointInRings(corner, pavedRings))) return false
    }
    return true
  }

  const midOf = (segment: WallSegment) => ({
    x: (segment.start.x + segment.end.x) / 2,
    y: (segment.start.y + segment.end.y) / 2,
  })
  // 按几何位置排序：左→右、上→下，方案里的“左/右、上/下”才真的对得上
  const verticalWalls = segments
    .filter((segment) => segment.axis === 'v')
    .sort((a, b) => midOf(a).x - midOf(b).x)
  const horizontalWalls = segments
    .filter((segment) => segment.axis === 'h')
    .sort((a, b) => midOf(a).y - midOf(b).y)

  /**
   * 按设备类型挑墙（工程习惯）：
   * - 电源（配电/整流）：左右短墙，靠一侧连续摆（近进线侧）；
   * - 电池：和电源相反的那面墙（缩短直流电缆、集中承重）；
   * - 空调：底部/顶部最长墙，且避开门口；
   * - 油机：另一面长墙，远离空调。
   */
  function wallsFor(kind: SupportKind): WallSegment[] {
    if (kind === 'power') {
      const ordered = plan.powerSide === 'right' ? [...verticalWalls].reverse() : verticalWalls
      return ordered.length ? ordered : segments
    }
    if (kind === 'battery') {
      const ordered =
        plan.batterySide === 'left' ? [...verticalWalls] : [...verticalWalls].reverse()
      return ordered.length ? ordered : segments
    }
    if (kind === 'ac') {
      // 行带生成时给空调预留了 acZone（默认底部），方案里也可能选顶部
      const ordered = plan.acWall === 'bottom' ? [...horizontalWalls].reverse() : horizontalWalls
      return ordered.length ? ordered : segments
    }
    if (kind === 'generator') {
      const ordered = plan.acWall === 'bottom' ? horizontalWalls : [...horizontalWalls].reverse()
      return ordered.length ? ordered : segments
    }
    return segments
  }

  for (const goal of goals) {
    const defined = manualByKey.get(goal.key) ?? 0
    let remaining = Math.max(0, goal.count - defined)
    if (remaining === 0) continue
    const preset = supportDefault(goal.kind, goal.family, doc)
    const props = propsOf(
      goal.kind,
      { family: goal.family, mount: preset.mount } as SupportProps,
      doc,
    )
    const alongSize = preset.w
    const depth = preset.d
    // 空调要拉开间距（气流交叉），其它设备按 200 紧排成组
    const gap = goal.kind === 'ac' ? plan.acGap : plan.gap
    const step = alongSize + gap

    for (const segment of wallsFor(goal.kind)) {
      if (remaining === 0) break
      if (segment.length < alongSize + 2 * 200) continue
      // 贴角起排：从墙段两端往中间，设备天然成组、靠角
      const insets = [...new Set([plan.inset, 100, 200, 400, 600, 1200])]
      for (const inset of insets) {
        if (remaining === 0) break
        let placedHere = false
        for (let offset = inset; offset + alongSize <= segment.length - inset; offset += step) {
          if (remaining === 0) break
          const rect = rectOnSegment(segment, offset, alongSize, depth, props.mount)
          if (!rect) continue
          if (!fits(rect, props.mount)) continue
          const label = nextSupportLabel(goal.kind, goal.family, usedLabels, rect)
          usedLabels.add(label)
          const item: SceneEquipment = {
            id: `auto-${goal.kind}-${label}`,
            kind: goal.kind,
            rect,
            label,
            rotation: 0,
            origin: 'auto',
            locked: false,
            props,
            elevation: mountElevation(doc, props),
          }
          equipment.push(item)
          addFootprint(item)
          remaining -= 1
          placedHere = true
        }
        if (placedHere) break
      }
    }

    if (remaining > 0) {
      addIssue(
        issues,
        `support-short-${goal.key.replace(':', '-')}`,
        'warning',
        `${goal.key === 'power:rectifier' ? '整流柜' : goal.key === 'power:distribution' ? '配电柜' : goal.kind} 仅放置 ${goal.count - remaining}/${goal.count} 台；墙面空间不足，请手工补。`,
      )
    }
  }

  // 3) 重叠检查
  for (let first = 0; first < equipment.length; first += 1) {
    for (let second = first + 1; second < equipment.length; second += 1) {
      const a = equipment[first]!
      const b = equipment[second]!
      if (!overlapsAny(a.rect, [b.rect])) continue
      addIssue(
        issues,
        `support-overlap-${a.id}-${b.id}`,
        'error',
        `${a.label} 与 ${b.label} 重叠，请调整位置。`,
        [a.id, b.id],
      )
    }
  }

  // 4) 承重提示
  const totalWeight = equipment
    .filter((item) => isFloorMounted(item.props) && item.kind !== 'ac-outdoor')
    .reduce((sum, item) => sum + (item.props?.weightKg ?? 0), 0)
  if (totalWeight > 0) {
    const loadClass = level.floor?.loadClass ?? 'mid'
    const allowPerM2 = loadClass === 'low' ? 600 : loadClass === 'high' ? 1000 : 800
    const perM2 = room.netArea > 0 ? totalWeight / (room.netArea / 1e6) : 0
    if (perM2 > allowPerM2) {
      addIssue(
        issues,
        'support-floor-load',
        'warning',
        `落地配套总重约 ${Math.round(totalWeight)} kg，折合 ${perM2.toFixed(0)} kg/m²，超过当前地板承载档（${allowPerM2} kg/m²）；请复核或提高承载等级。`,
      )
    }
  }

  // 5) 列头柜服务列提示
  for (const item of equipment) {
    if (item.kind !== 'power' || item.props?.family !== 'column-head') continue
    if ((item.props?.servedRowIds ?? []).length === 0) {
      addIssue(
        issues,
        `support-served-rows-${item.id}`,
        'warning',
        `${item.label} 还没指定服务的机柜列（第 4 步会自动补）。`,
        [item.id],
      )
    }
  }

  return { equipment, issues }
}

/** 配套占地矩形（给机柜/行带当障碍）。 */
export function supportFootprints(equipment: SceneEquipment[]): Rect[] {
  return equipment.map((item) => {
    const polygon = polygonOfRect(item.rect, item.rotation ?? 0)
    const box = bboxOfPoints(polygon)
    return { x: box.minX, y: box.minY, w: box.width, h: box.height }
  })
}

/** 点是否在某个配套里（用于属性面板命中判断）。 */
export function supportAt(equipment: SceneEquipment[], point: Point): SceneEquipment | null {
  for (const item of equipment) {
    const polygon = polygonOfRect(item.rect, item.rotation ?? 0)
    if (pointInPolygon(point, polygon)) return item
  }
  return null
}
