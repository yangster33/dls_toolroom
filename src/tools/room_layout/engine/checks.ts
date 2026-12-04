/**
 * 布局校核主入口 + 房间/数量/越界/行带/配套/走线架/利用率/通道/净距规则。
 *
 * 消防/土建与制冷拆在 ./checks/safety.ts、./checks/cooling.ts；共用的输入与
 * 小工具在 ./checks/helpers.ts。阈值与开关来自 CheckConfig，本文件只做比较。
 */
import type {
  ClauseRef,
  IssueCategory,
  SceneCheck,
  SceneEquipment,
  SceneIssue,
  SceneRow,
} from '../model/types'
import { bboxOfPoints, equipmentPolygon, polygonsOverlap, rowPolygon } from '../model/geom'
import { rectInRoom } from './room'
import { activeLevel } from '../model/levels'
import { faceGap, type Face } from '../model/clearance'
import {
  CHECK_CLAUSES,
  DEFAULT_CHECK_CONFIG,
  mergeCheckConfig,
  type CheckConfig,
  type CheckThresholdKey,
} from '../model/checkConfig'
import {
  CLEARANCE_IGNORE,
  mm,
  polylineInsideRoom,
  subjectOf,
  obstacleOf,
  type CheckContext,
  type CheckInput,
} from './checks/helpers'
import { runSafetyChecks } from './checks/safety'
import { runCoolingChecks } from './checks/cooling'
import { runTrayLayerChecks } from './checks/trayLayers'

export { CHECK_THRESHOLDS } from './checks/helpers'
export type { CheckInput } from './checks/helpers'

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
    const clause =
      options.clause ?? (options.clauseKey ? CHECK_CLAUSES[options.clauseKey] : undefined)
    const withClause = clause
      ? issues.map((item) => ({ ...item, clause: item.clause ?? clause }))
      : issues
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

  const ctx: CheckContext = {
    doc,
    room,
    rows,
    equipment,
    trays,
    cabinets,
    obstacles,
    outside,
    level,
    T,
    add,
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
      room.area > 0 ? '房间轮廓有效，括号内为扣除墙厚后的净使用面积。' : '房间轮廓面积为 0。',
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

  runTrayLayerChecks(ctx)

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

  runSafetyChecks(ctx)
  runCoolingChecks(ctx)

  // 关闭的校核项不参与显示与报告
  return checks.filter((check) => !disabled.has(check.key))
}
