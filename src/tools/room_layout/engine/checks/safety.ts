/**
 * 消防与土建：疏散门宽/开向、安全出口数量、净高。
 */
import type { SceneIssue } from '../../model/types'
import { isDoor, mm, type CheckContext } from './helpers'

export function runSafetyChecks(ctx: CheckContext): void {
  const { doc, room, level, T, add } = ctx
  /* ---------- 消防：门宽 / 出口 ---------- */
  const doors = doc.openings.filter(
    (opening) => opening.levelId === level.id && isDoor(opening.openingKind),
  )
  const doorIssues: SceneIssue[] = doors
    .filter((door) => door.width < T.doorMinWidth || door.side === 'in')
    .map((door) => {
      const problems: string[] = []
      if (door.width < T.doorMinWidth)
        problems.push(`净宽 ${mm(door.width)} < ${mm(T.doorMinWidth)}`)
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
}
