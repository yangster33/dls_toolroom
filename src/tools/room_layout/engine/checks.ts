/**
 * 布局校核：越界、重叠、数量、行带长度、配套数量、走线架、预留、利用率
 * + 工程净距（柜前/柜后/柜侧、空调检修面）、疏散（门宽/出口数）、净高、功率密度、冷量配比。
 *
 * 阈值与开关来自 {@link CheckConfig}（默认值见 `model/checkConfig.ts`）：本文件只做比较，
 * 不把规范解读写进判断；每条问题带 `clause`（标准号 + 主题），面板与报告统一标注
 * 「阈值为经验参考值，不构成规范符合性结论」。
 * 逐条问题放在 `SceneCheck.issues`（一条 = 一个可定位问题），汇总仍由 `SceneCheck` 承担。
 */
import type {
  ClauseRef,
  IssueCategory,
  LayoutDoc,
  SceneCheck,
  SceneEquipment,
  SceneIssue,
  SceneRow,
  SceneTray,
} from '../model/types'
import {
  bboxOfPoints,
  equipmentPolygon,
  pointInPolygon,
  polygonArea,
  polygonsOverlap,
  rowPolygon,
} from '../model/geom'
import type { RoomModel } from './room'
import { rectInRoom } from './room'
import { activeLevel } from '../model/levels'
import { faceGap, type Face, type FaceObstacle } from '../model/clearance'
import {
  CHECK_CLAUSES,
  DEFAULT_CHECK_CONFIG,
  mergeCheckConfig,
  type CheckConfig,
  type CheckThresholdKey,
} from '../model/checkConfig'

/** 默认阈值（保留导出：报告与旧调用可直接引用）。 */
export const CHECK_THRESHOLDS: CheckConfig['thresholds'] = DEFAULT_CHECK_CONFIG.thresholds

/** 不参与净距遮挡的类型：室外机在室外、接地铜排贴地不挡通道。 */
const CLEARANCE_IGNORE = ['ac-outdoor', 'ground-bar'] as const

/* ------------------------------------------------------------------ *
 * 输入
 * ------------------------------------------------------------------ */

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

function mm(value: number): string {
  return `${Math.round(value)}mm`
}

function isDoor(kind: string): boolean {
  return kind.startsWith('door-')
}

/** 机柜/设备 → 净距计算用主体。 */
function subjectOf(item: SceneEquipment): { id: string; rect: SceneEquipment['rect']; rotation: number } {
  return { id: item.id, rect: item.rect, rotation: item.rotation ?? 0 }
}

function obstacleOf(item: SceneEquipment): FaceObstacle {
  return { ...subjectOf(item), type: item.kind }
}

/* ------------------------------------------------------------------ *
 * 主入口
 * ------------------------------------------------------------------ */

export function runChecks(
  input: CheckInput,
  config: CheckConfig = DEFAULT_CHECK_CONFIG,
): SceneCheck[] {
  const { doc, room, rows, equipment, trays, targetCabinets } = input
  const cfg = mergeCheckConfig(config)
  const T = cfg.thresholds
  const disabled = new Set<string>(cfg.disabled)
  const checks: SceneCheck[] = []
  const level = activeLevel(doc)
  const cabinets = equipment.filter((item) => item.kind === 'cabinet')
  const obstacles = equipment.map(obstacleOf)
  const outside = equipment.filter(
    (item) =>
      item.kind !== 'column' &&
      item.kind !== 'ac-outdoor' &&
      !rectInRoom(item.rect, item.rotation, room),
  )
  const outsideIds = outside.map((item) => item.id)

  /** 汇总 + 逐条。pass 由 issues 里 error/warning 决定（info 不影响通过）。 */
  function add(
    key: string,
    label: string,
    category: IssueCategory,
    required: string,
    issues: SceneIssue[],
    options: {
      severity?: 'error' | 'warning' | 'info'
      okMessage?: string
      empty?: string
      /** 阈值来源（写到每条 issue 与汇总项上） */
      clauseKey?: CheckThresholdKey
      /** 直接给出出处（无对应阈值的规则，如通道宽度） */
      clause?: ClauseRef
    } = {},
  ): void {
    const severity = options.severity ?? 'warning'
    const clause = options.clause ?? (options.clauseKey ? CHECK_CLAUSES[options.clauseKey] : undefined)
    const withClause = clause ? issues.map((item) => ({ ...item, clause: item.clause ?? clause })) : issues
    // 汇总项的级别取"最严重的那条问题"：无门只是提醒，就不该把整项标成 error
    const worst: 'error' | 'warning' | 'info' = withClause.some((item) => item.level === 'error')
      ? 'error'
      : withClause.some((item) => item.level === 'warning')
        ? 'warning'
        : severity
    const blocking = withClause.filter((item) => item.level !== 'info')
    checks.push({
      key,
      label,
      category,
      required,
      actual: withClause.length ? `${withClause.length} 处` : (options.empty ?? '无问题'),
      pass: blocking.length === 0,
      severity: worst,
      message: blocking.length
        ? `${blocking.length} 处${label}需要处理${withClause.length > blocking.length ? `（另有 ${withClause.length - blocking.length} 条提示）` : ''}。`
        : (options.okMessage ?? `${label}符合当前阈值。`),
      elementIds: [...new Set(withClause.flatMap((item) => item.elementIds))],
      issues: withClause,
      ...(clause ? { clause } : {}),
    })
  }

  /* ---------- 房间与数量 ---------- */
  checks.push({
    key: 'room-area',
    label: '房间面积',
    category: '布局',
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
    category: '布局',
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

  /* ---------- 越界 / 重叠 ---------- */
  add(
    'inside',
    '设备越界',
    '布局',
    '全部在房间轮廓内',
    outside.map((item) => ({
      level: 'error' as const,
      key: 'inside',
      category: '布局' as const,
      message: `${item.label} 越出房间轮廓，请移入或扩大房间。`,
      actual: '越界',
      expect: '位于房间内',
      elementIds: [item.id],
      x: item.rect.x + item.rect.w / 2,
      y: item.rect.y + item.rect.h / 2,
    })),
    { severity: 'error', empty: '全部在内' },
  )

  const overlapPairs: Array<[SceneEquipment, SceneEquipment]> = []
  for (let index = 0; index < equipment.length; index += 1) {
    for (let other = index + 1; other < equipment.length; other += 1) {
      const a = equipment[index]!
      const b = equipment[other]!
      if (polygonsOverlap(equipmentPolygon(a), equipmentPolygon(b))) overlapPairs.push([a, b])
    }
  }
  add(
    'overlap',
    '设备重叠',
    '布局',
    '互不重叠',
    overlapPairs.map(([a, b]) => ({
      level: 'error' as const,
      key: 'overlap',
      category: '布局' as const,
      message: `${a.label} 与 ${b.label} 重叠，占用同一位置。`,
      actual: '重叠',
      expect: '无重叠',
      elementIds: [a.id, b.id],
      x: (a.rect.x + a.rect.w / 2 + b.rect.x + b.rect.w / 2) / 2,
      y: (a.rect.y + a.rect.h / 2 + b.rect.y + b.rect.h / 2) / 2,
    })),
    { severity: 'error', empty: '无重叠' },
  )

  const rowOverlaps: Array<[SceneRow, SceneRow]> = []
  for (let index = 0; index < rows.length; index += 1) {
    for (let other = index + 1; other < rows.length; other += 1) {
      const a = rows[index]!
      const b = rows[other]!
      if (polygonsOverlap(rowPolygon(a), rowPolygon(b))) rowOverlaps.push([a, b])
    }
  }
  add(
    'row-overlap',
    '行带重叠',
    '布局',
    '互不重叠',
    rowOverlaps.map(([a, b]) => ({
      level: 'warning' as const,
      key: 'row-overlap',
      category: '布局' as const,
      message: `${a.label} 与 ${b.label} 行带重叠，请移开或缩短。`,
      actual: '重叠',
      expect: '无重叠',
      elementIds: [a.id, b.id],
      x: a.x,
      y: a.y,
    })),
    { empty: '无重叠' },
  )

  /* ---------- 行带长度 ---------- */
  const longRows = rows.filter((row) => row.length > T.rowLengthMax)
  add(
    'row-length',
    '行带长度',
    '布局',
    `≤ ${T.rowLengthMax} mm`,
    longRows.map((row) => ({
      level: 'warning' as const,
      key: 'row-length',
      category: '布局' as const,
      message: `${row.label} 长 ${mm(row.length)}，超过 ${T.rowLengthMax}mm，建议两端设出口。`,
      actual: mm(row.length),
      expect: `≤ ${T.rowLengthMax}mm`,
      elementIds: [row.id],
      x: row.x,
      y: row.y,
    })),
    { empty: `均 ≤ ${T.rowLengthMax}mm`, clauseKey: 'rowLengthMax' },
  )

  /* ---------- 配套数量 ---------- */
  const familyOf = (item: { kind: string; props?: { family?: string } }) =>
    item.kind === 'power' ? (item.props?.family ?? 'rectifier') : item.kind
  const supportCounts = {
    rectifier: equipment.filter((item) => familyOf(item) === 'rectifier').length,
    distribution: equipment.filter((item) => familyOf(item) === 'distribution').length,
    battery: equipment.filter((item) => item.kind === 'battery').length,
    ac: equipment.filter((item) => item.kind === 'ac').length,
    generator: equipment.filter((item) => item.kind === 'generator').length,
  }
  const supportOk =
    supportCounts.rectifier >= doc.goals.powerCount &&
    supportCounts.distribution >= doc.goals.distributionCount &&
    supportCounts.battery >= doc.goals.batteryCount &&
    supportCounts.ac >= doc.goals.acCount &&
    supportCounts.generator >= doc.goals.generatorCount
  checks.push({
    key: 'support-count',
    label: '配套数量',
    category: '布局',
    required: `整流 ${doc.goals.powerCount} / 配电 ${doc.goals.distributionCount} / 电池 ${doc.goals.batteryCount} / 空调 ${doc.goals.acCount} / 油机 ${doc.goals.generatorCount}`,
    actual: `整流 ${supportCounts.rectifier} / 配电 ${supportCounts.distribution} / 电池 ${supportCounts.battery} / 空调 ${supportCounts.ac} / 油机 ${supportCounts.generator}`,
    pass: supportOk,
    severity: 'warning',
    message: supportOk ? '配套设备数量达标。' : '部分配套设备没有找到空位，请手工放置。',
    elementIds: equipment
      .filter(
        (item) =>
          item.kind === 'power' ||
          item.kind === 'battery' ||
          item.kind === 'ac' ||
          item.kind === 'generator',
      )
      .map((item) => item.id),
  })

  /* ---------- 走线架 ---------- */
  const hasMain = trays.some((tray) => tray.role === 'main')
  checks.push({
    key: 'tray-main',
    label: '主干走线架',
    category: '布局',
    required: rows.length > 0 ? '存在' : '无行带时可选',
    actual: hasMain ? '存在' : '缺失',
    pass: rows.length === 0 || hasMain,
    severity: 'warning',
    message: hasMain ? '主干走线架已生成。' : '缺少主干走线架，线缆长度按直线估算。',
    elementIds: trays.filter((tray) => tray.role === 'main').map((tray) => tray.id),
  })

  const outsideTrays = trays.filter((tray) => !polylineInsideRoom(tray.points, room.outline))
  add(
    'tray-outside',
    '走线架越界',
    '布局',
    '全部在房间轮廓内',
    outsideTrays.map((tray) => ({
      level: 'error' as const,
      key: 'tray-outside',
      category: '布局' as const,
      message: `走线架有段落在房间外，请调整路径。`,
      actual: '越界',
      expect: '位于房间内',
      elementIds: [tray.id],
      x: tray.points[0]?.x,
      y: tray.points[0]?.y,
    })),
    { severity: 'error', empty: '全部在内' },
  )

  /* ---------- 面积利用率 / 预留 ---------- */
  const utilization =
    room.area > 0 ? (cabinets.length * doc.rules.cabinetW * doc.rules.cabinetD) / room.area : 0
  checks.push({
    key: 'area-utilization',
    label: '面积利用率',
    category: '布局',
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
    category: '布局',
    required: `0–${Math.round(T.reservedMax * 100)}%`,
    actual: `${Math.round(doc.goals.reservedRatio * 100)}%`,
    pass: doc.goals.reservedRatio >= 0 && doc.goals.reservedRatio <= T.reservedMax,
    severity: 'info',
    message: '预留比例只影响目标机柜数，不额外占用几何。',
    elementIds: [],
  })

  /* ---------- 通道间距（由行带反推） ---------- */
  const aisleMin = Math.min(doc.rules.coldAisle, doc.rules.hotAisle)
  const aisleIssues: SceneIssue[] = []
  const rowBoxes = rows.map((row) => bboxOfPoints(rowPolygon(row)))
  for (let index = 0; index < rows.length; index += 1) {
    for (let other = index + 1; other < rows.length; other += 1) {
      const a = rows[index]!
      const b = rows[other]!
      const ba = rowBoxes[index]!
      const bb = rowBoxes[other]!
      // 侧向有重叠（同一通道两侧的两排）→ 另一向的间距就是通道净宽
      const perpendicular = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY)
      const parallel = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX)
      const gapY =
        bb.minY >= ba.maxY ? bb.minY - ba.maxY : ba.minY >= bb.maxY ? ba.minY - bb.maxY : 0
      const gapX =
        bb.minX >= ba.maxX ? bb.minX - ba.maxX : ba.minX >= bb.maxX ? ba.minX - bb.maxX : 0
      const gap = gapY > 0 && parallel > 0 ? gapY : gapX > 0 && perpendicular > 0 ? gapX : 0
      if (!gap || gap >= aisleMin) continue
      aisleIssues.push({
        level: 'warning',
        key: 'aisle',
        category: '净距',
        message: `${a.label} 与 ${b.label} 之间净距 ${mm(gap)}，小于建议通道 ${aisleMin}mm（按冷 ${doc.rules.coldAisle} / 热 ${doc.rules.hotAisle} 取小）。`,
        actual: mm(gap),
        expect: `≥ ${aisleMin}mm`,
        elementIds: [a.id, b.id],
        x: (ba.minX + ba.maxX) / 2,
        y: (ba.minY + ba.maxY) / 2,
      })
    }
  }
  add(
    'aisle',
    '通道间距',
    '净距',
    `≥ ${aisleMin} mm（冷 ${doc.rules.coldAisle} / 热 ${doc.rules.hotAisle}）`,
    aisleIssues,
    {
      empty: '行带间距满足通道要求',
      clause: { code: 'GB 50174-2017', title: '数据中心设计规范', note: '冷/热通道宽度' },
    },
  )

  /* ---------- 净距：柜前 / 柜后 / 柜侧 / 空调检修面 ---------- */
  const clearanceIssues = (face: Face, threshold: number, list: SceneEquipment[]): SceneIssue[] => {
    const issues: SceneIssue[] = []
    for (const item of list) {
      const result = faceGap(subjectOf(item), obstacles, room, face, {
        ignoreTypes: CLEARANCE_IGNORE,
      })
      if (!result || result.gap >= threshold) continue
      const where = result.id ? equipment.find((other) => other.id === result.id)?.label : '墙'
      issues.push({
        level: 'warning',
        key: face === 'front' ? 'cab-front' : face === 'back' ? 'cab-rear' : 'cab-side',
        category: '净距',
        message: `${item.label} ${face === 'front' ? '正面' : face === 'back' ? '背面' : '侧面'}距${where ?? '墙'} ${mm(result.gap)}，建议 ≥${mm(threshold)}。`,
        actual: mm(result.gap),
        expect: `≥ ${mm(threshold)}`,
        elementIds: result.id ? [item.id, result.id] : [item.id],
        x: item.rect.x + item.rect.w / 2,
        y: item.rect.y + item.rect.h / 2,
      })
    }
    return issues
  }

  add(
    'cab-front',
    '柜前净距',
    '净距',
    `≥ ${mm(T.cabFront)}`,
    clearanceIssues('front', T.cabFront, cabinets),
    { empty: `柜前净距均 ≥ ${mm(T.cabFront)}`, clauseKey: 'cabFront' },
  )
  add(
    'cab-rear',
    '柜后净距',
    '净距',
    `≥ ${mm(T.cabRear)}`,
    clearanceIssues('back', T.cabRear, cabinets),
    { empty: `柜后净距均 ≥ ${mm(T.cabRear)}`, clauseKey: 'cabRear' },
  )
  {
    const sides: SceneIssue[] = []
    for (const item of cabinets) {
      const left = faceGap(subjectOf(item), obstacles, room, 'left', {
        ignoreTypes: CLEARANCE_IGNORE,
      })
      const right = faceGap(subjectOf(item), obstacles, room, 'right', {
        ignoreTypes: CLEARANCE_IGNORE,
      })
      const pick = [left, right].filter((item2): item2 is NonNullable<typeof left> => !!item2)
      if (!pick.length) continue
      const worst = pick.reduce((a, b) => (a.gap <= b.gap ? a : b))
      if (worst.gap >= T.cabSideWall) continue
      sides.push({
        level: 'warning',
        key: 'cab-side-wall',
        category: '净距',
        message: `${item.label} 侧面距${worst.id ? (equipment.find((o) => o.id === worst.id)?.label ?? '邻柜') : '墙'} ${mm(worst.gap)}，建议 ≥${mm(T.cabSideWall)}。`,
        actual: mm(worst.gap),
        expect: `≥ ${mm(T.cabSideWall)}`,
        elementIds: worst.id ? [item.id, worst.id] : [item.id],
        x: item.rect.x + item.rect.w / 2,
        y: item.rect.y + item.rect.h / 2,
      })
    }
    add('cab-side-wall', '柜侧与墙', '净距', `≥ ${mm(T.cabSideWall)}`, sides, {
      empty: `柜侧净距均 ≥ ${mm(T.cabSideWall)}`,
      clauseKey: 'cabSideWall',
    })
  }
  add(
    'ac-front',
    '空调检修面',
    '净距',
    `≥ ${mm(T.acService)}`,
    clearanceIssues(
      'front',
      T.acService,
      equipment.filter((item) => item.kind === 'ac'),
    ),
    { empty: `空调检修面均 ≥ ${mm(T.acService)}` },
  )

  /* ---------- 消防：门宽 / 出口 ---------- */
  const doors = doc.openings.filter(
    (opening) => opening.levelId === level.id && isDoor(opening.openingKind),
  )
  const doorIssues: SceneIssue[] = doors
    .filter((door) => door.width < T.doorMinWidth || door.side === 'in')
    .map((door) => {
      const problems: string[] = []
      if (door.width < T.doorMinWidth) problems.push(`净宽 ${mm(door.width)} < ${mm(T.doorMinWidth)}`)
      if (door.side === 'in') problems.push('向房内开启（疏散门宜向外开）')
      return {
        level: 'warning' as const,
        key: 'door-width',
        category: '消防' as const,
        message: `${door.label}：${problems.join('；')}。`,
        actual: `${mm(door.width)}${door.side === 'in' ? ' 朝内' : ''}`,
        expect: `≥ ${mm(T.doorMinWidth)} 且向外`,
        elementIds: [door.id],
        x: door.point.x,
        y: door.point.y,
      }
    })
  add('door-width', '疏散门', '消防', `≥ ${mm(T.doorMinWidth)} 且向外开`, doorIssues, {
    empty: '疏散门均满足宽度与开启方向',
    clauseKey: 'doorMinWidth',
  })

  const areaM2 = room.area / 1e6
  const exitIssues: SceneIssue[] = []
  if (!doors.length) {
    // 模板态很少有门：按"提醒"处理，不把新画的房间直接标成 error
    exitIssues.push({
      level: 'warning',
      key: 'exits',
      category: '消防',
      message: `房间约 ${areaM2.toFixed(1)}m²，尚未放置机房门（无安全出口）。`,
      actual: '0 个',
      expect: '≥1 个',
      elementIds: [],
    })
  } else if (areaM2 > T.twoExitArea && doors.length < 2) {
    exitIssues.push({
      level: 'error',
      key: 'exits',
      category: '消防',
      message: `房间约 ${areaM2.toFixed(1)}m² > ${T.twoExitArea}m²，安全出口应不少于 2 个（当前 ${doors.length} 个）。`,
      actual: `${doors.length} 个`,
      expect: '≥2 个',
      elementIds: doors.map((door) => door.id),
      x: doors[0]!.point.x,
      y: doors[0]!.point.y,
    })
  }
  add('exits', '安全出口', '消防', `面积 >${T.twoExitArea}m² 时 ≥2 个`, exitIssues, {
    severity: 'error',
    empty: '安全出口数量满足要求',
    clauseKey: 'twoExitArea',
  })

  /* ---------- 土建：净高 ---------- */
  const floorHeight = level.floor?.height ?? 0
  const clearHeight = level.height - floorHeight
  const heightIssues: SceneIssue[] = []
  if (level.height > 0 && clearHeight > 0 && clearHeight < T.clearHeightMin) {
    heightIssues.push({
      level: 'warning',
      key: 'clear-height',
      category: '土建',
      message: `${level.name} 层高 ${mm(level.height)} − 架空地板 ${mm(floorHeight)} = 净高 ${mm(clearHeight)}，建议 ≥${mm(T.clearHeightMin)}。`,
      actual: mm(clearHeight),
      expect: `≥ ${mm(T.clearHeightMin)}`,
      elementIds: [],
    })
  }
  add('clear-height', '净高', '土建', `≥ ${mm(T.clearHeightMin)}`, heightIssues, {
    empty: `净高 ${mm(clearHeight)} 满足要求`,
    clauseKey: 'clearHeightMin',
  })

  /* ---------- 制冷：冷量配比 / 功率密度 ---------- */
  const cabPower = cabinets.reduce((sum, item) => sum + (item.props?.powerKw ?? 0), 0)
  const cabHeat = cabinets.reduce(
    (sum, item) => sum + (item.props?.heatKw ?? item.props?.powerKw ?? 0),
    0,
  )
  const coolTotal = equipment
    .filter((item) => item.kind === 'ac')
    .reduce((sum, item) => sum + (item.props?.coolingKw ?? 0), 0)

  const coolIssues: SceneIssue[] = []
  if (cabHeat > 0 && coolTotal > 0) {
    const ratio = coolTotal / cabHeat
    if (ratio < T.coolMinRatio) {
      coolIssues.push({
        level: 'warning',
        key: 'cooling-ratio',
        category: '制冷',
        message: `制冷量合计 ${coolTotal.toFixed(1)}kW < 机柜发热 ${cabHeat.toFixed(1)}kW × ${T.coolMinRatio}，配比 ${ratio.toFixed(2)}。`,
        actual: `配比 ${ratio.toFixed(2)}`,
        expect: `≥ ${T.coolMinRatio}`,
        elementIds: equipment.filter((item) => item.kind === 'ac').map((item) => item.id),
      })
    }
  }
  add(
    'cooling-ratio',
    '冷量配比',
    '制冷',
    `≥ ${T.coolMinRatio}`,
    coolIssues,
    {
      empty: cabHeat > 0 ? '冷量配比满足阈值' : '机柜未填发热/功率，未参与配比',
      clauseKey: 'coolMinRatio',
    },
  )

  const densityIssues: SceneIssue[] = []
  if (cabinets.length && cabPower > 0) {
    const perCab = cabPower / cabinets.length
    if (perCab > T.densityKW) {
      densityIssues.push({
        level: 'info',
        key: 'power-density',
        category: '制冷',
        message: `平均功率密度 ${perCab.toFixed(1)}kW/柜 超过 ${T.densityKW}kW/柜 提示线，请确认制冷与通道封闭方案。`,
        actual: `${perCab.toFixed(1)} kW/柜`,
        expect: `≤ ${T.densityKW} kW/柜`,
        elementIds: cabinets.map((item) => item.id),
      })
    }
    if (room.area > 0) {
      const perArea = cabPower / (room.area / 1e6)
      if (perArea > T.densityArea) {
        densityIssues.push({
          level: 'info',
          key: 'power-density',
          category: '制冷',
          message: `面积功率密度 ${perArea.toFixed(1)}kW/m² 超过 ${T.densityArea}kW/m² 提示线。`,
          actual: `${perArea.toFixed(1)} kW/m²`,
          expect: `≤ ${T.densityArea} kW/m²`,
          elementIds: [],
        })
      }
    }
  }
  add(
    'power-density',
    '功率密度',
    '制冷',
    `≤ ${T.densityKW}kW/柜、${T.densityArea}kW/m²`,
    densityIssues,
    {
      severity: 'info',
      empty: cabPower > 0 ? '功率密度在提示线内' : '机柜未填功率，未参与密度评估',
      clauseKey: 'densityKW',
    },
  )

  // 关闭的校核项不参与显示与报告
  return checks.filter((check) => !disabled.has(check.key))
}

export function checkArea(doc: LayoutDoc): number {
  return polygonArea(activeLevel(doc).outline)
}
