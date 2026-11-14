/**
 * 布局校核：越界、重叠、数量、行带长度、配套数量、走线架、预留、利用率。
 */
import type { LayoutDoc, SceneCheck, SceneEquipment, SceneRow, SceneTray } from '../model/types'
import {
  equipmentPolygon,
  pointInPolygon,
  polygonArea,
  polygonsOverlap,
  rowPolygon,
} from '../model/geom'
import type { RoomModel } from './room'
import { rectInRoom } from './room'
import { activeLevel } from '../model/levels'

export interface CheckInput {
  doc: LayoutDoc
  room: RoomModel
  rows: SceneRow[]
  equipment: SceneEquipment[]
  trays: SceneTray[]
  targetCabinets: number
}

function polylineInsideRoom(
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

export function runChecks(input: CheckInput): SceneCheck[] {
  const { doc, room, rows, equipment, trays, targetCabinets } = input
  const checks: SceneCheck[] = []
  const cabinets = equipment.filter((item) => item.kind === 'cabinet')
  const outside = equipment.filter(
    (item) => item.kind !== 'column' && !rectInRoom(item.rect, item.rotation, room),
  )
  const outsideIds = outside.map((item) => item.id)

  checks.push({
    key: 'room-area',
    label: '房间面积',
    required: '> 0',
    actual: `${(room.area / 1e6).toFixed(1)} m²（净 ${(room.netArea / 1e6).toFixed(1)} m²）`,
    pass: room.area > 0,
    severity: 'error',
    message:
      room.area > 0
        ? '房间轮廓有效，括号内为扣除墙厚后的净使用面积。'
        : '房间轮廓面积为 0。',
    elementIds: [],
  })

  checks.push({
    key: 'cabinet-count',
    label: '机柜数量',
    required: `≥ ${targetCabinets} 台`,
    actual: `${cabinets.length} 台`,
    pass: cabinets.length >= targetCabinets,
    severity: 'warning',
    message:
      cabinets.length >= targetCabinets
        ? `已布置 ${cabinets.length} 台，达到目标。`
        : `还差 ${targetCabinets - cabinets.length} 台，可扩大房间或增加行带。`,
    elementIds: cabinets.map((item) => item.id),
  })

  checks.push({
    key: 'inside',
    label: '设备越界',
    required: '全部在房间轮廓内',
    actual: outside.length === 0 ? '全部在内' : `${outside.length} 台越界`,
    pass: outside.length === 0,
    severity: 'error',
    message:
      outside.length === 0
        ? '设备均在房间内。'
        : `有 ${outside.length} 台设备越界，已在画布标红。`,
    elementIds: outsideIds,
  })

  const overlapPairs: Array<[SceneEquipment, SceneEquipment]> = []
  for (let index = 0; index < equipment.length; index += 1) {
    for (let other = index + 1; other < equipment.length; other += 1) {
      const a = equipment[index]!
      const b = equipment[other]!
      if (a.kind === 'column' && b.kind === 'feeder') continue
      if (b.kind === 'column' && a.kind === 'feeder') continue
      if (polygonsOverlap(equipmentPolygon(a), equipmentPolygon(b))) {
        overlapPairs.push([a, b])
      }
    }
  }
  checks.push({
    key: 'overlap',
    label: '设备重叠',
    required: '互不重叠',
    actual: overlapPairs.length === 0 ? '无重叠' : `${overlapPairs.length} 对重叠`,
    pass: overlapPairs.length === 0,
    severity: 'error',
    message:
      overlapPairs.length === 0
        ? '设备无重叠。'
        : `有 ${overlapPairs.length} 对设备重叠，请移开。`,
    elementIds: [...new Set(overlapPairs.flatMap(([a, b]) => [a.id, b.id]))],
  })

  const rowOverlaps: Array<[SceneRow, SceneRow]> = []
  for (let index = 0; index < rows.length; index += 1) {
    for (let other = index + 1; other < rows.length; other += 1) {
      const a = rows[index]!
      const b = rows[other]!
      if (polygonsOverlap(rowPolygon(a), rowPolygon(b))) rowOverlaps.push([a, b])
    }
  }
  checks.push({
    key: 'row-overlap',
    label: '行带重叠',
    required: '互不重叠',
    actual: rowOverlaps.length === 0 ? '无重叠' : `${rowOverlaps.length} 对重叠`,
    pass: rowOverlaps.length === 0,
    severity: 'warning',
    message:
      rowOverlaps.length === 0
        ? '行带无重叠。'
        : '手工行带之间有重叠，请移开或缩短。',
    elementIds: [...new Set(rowOverlaps.flatMap(([a, b]) => [a.id, b.id]))],
  })

  const longRows = rows.filter((row) => row.length > 6000)
  checks.push({
    key: 'row-length',
    label: '行带长度',
    required: '≤ 6000 mm',
    actual: longRows.length ? `${longRows.length} 列超长` : '均 ≤ 6000 mm',
    pass: longRows.length === 0,
    severity: 'warning',
    message:
      longRows.length === 0
        ? '行带长度均不超过 6 m。'
        : `${longRows.map((row) => row.label).join('、')} 超过 6 m，建议两端设出口。`,
    elementIds: longRows.map((row) => row.id),
  })

  const supportCounts = {
    power: equipment.filter((item) => item.kind === 'power').length,
    battery: equipment.filter((item) => item.kind === 'battery').length,
    ac: equipment.filter((item) => item.kind === 'ac').length,
  }
  const supportOk =
    supportCounts.power >= doc.goals.powerCount &&
    supportCounts.battery >= doc.goals.batteryCount &&
    supportCounts.ac >= doc.goals.acCount
  checks.push({
    key: 'support-count',
    label: '配套数量',
    required: `电源 ${doc.goals.powerCount} / 电池 ${doc.goals.batteryCount} / 空调 ${doc.goals.acCount}`,
    actual: `电源 ${supportCounts.power} / 电池 ${supportCounts.battery} / 空调 ${supportCounts.ac}`,
    pass: supportOk,
    severity: 'warning',
    message: supportOk ? '配套设备数量达标。' : '部分配套设备没有找到空位，请手工放置。',
    elementIds: equipment
      .filter((item) => item.kind === 'power' || item.kind === 'battery' || item.kind === 'ac')
      .map((item) => item.id),
  })

  const hasMain = trays.some((tray) => tray.role === 'main')
  checks.push({
    key: 'tray-main',
    label: '主干走线架',
    required: rows.length > 0 ? '存在' : '无行带时可选',
    actual: hasMain ? '存在' : '缺失',
    pass: rows.length === 0 || hasMain,
    severity: 'warning',
    message: hasMain ? '主干走线架已生成。' : '缺少主干走线架，线缆长度按直线估算。',
    elementIds: trays.filter((tray) => tray.role === 'main').map((tray) => tray.id),
  })

  const outsideTrays = trays.filter((tray) => !polylineInsideRoom(tray.points, room.outline))
  checks.push({
    key: 'tray-outside',
    label: '走线架越界',
    required: '全部在房间轮廓内',
    actual: outsideTrays.length === 0 ? '全部在内' : `${outsideTrays.length} 段越界`,
    pass: outsideTrays.length === 0,
    severity: 'error',
    message:
      outsideTrays.length === 0
        ? '走线架均在房间内。'
        : `有 ${outsideTrays.length} 段走线架越界，已在画布标红。`,
    elementIds: outsideTrays.map((tray) => tray.id),
  })

  const utilization = room.area > 0 ? (cabinets.length * doc.rules.cabinetW * doc.rules.cabinetD) / room.area : 0
  checks.push({
    key: 'area-utilization',
    label: '面积利用率',
    required: '参考值',
    actual: `${(utilization * 100).toFixed(1)}%`,
    pass: true,
    severity: 'info',
    message: '面积利用率为机柜面积 / 房间面积，仅供方案比较。',
    elementIds: [],
  })

  checks.push({
    key: 'reserve',
    label: '预留扩容',
    required: '0–30%',
    actual: `${Math.round(doc.goals.reservedRatio * 100)}%`,
    pass: doc.goals.reservedRatio >= 0 && doc.goals.reservedRatio <= 0.3,
    severity: 'info',
    message: '预留比例只影响目标机柜数，不额外占用几何。',
    elementIds: [],
  })

  checks.push({
    key: 'aisle',
    label: '通道',
    required: `冷 ${doc.rules.coldAisle} / 热 ${doc.rules.hotAisle} / 搬运 ${doc.rules.handlingAisle} mm`,
    actual: rows.length > 1 ? `冷 ${doc.rules.coldAisle} / 热 ${doc.rules.hotAisle} mm` : '单列',
    pass: true,
    severity: 'info',
    message: '通道宽度来自默认工程规则，可在右侧规则面板调整。',
    elementIds: rows.map((row) => row.id),
  })

  return checks
}

export function checkArea(doc: LayoutDoc): number {
  return polygonArea(activeLevel(doc).outline)
}
