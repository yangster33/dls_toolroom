/**
 * 走线架分层校核（规范对齐补丁）。
 *
 * 宽度 ≠ 高度、强弱电/光纤分槽、相邻 tier 间距——从 runChecks 主文件拆出，
 * 沿用 safety / cooling 的子模块模式，避免单文件越过 500 行护栏。
 */
import type { SceneIssue } from '../../model/types'
import { floorSurfaceOf, traySpecOf } from '../../model/traySpec'
import type { CheckContext } from './helpers'

export function runTrayLayerChecks(ctx: CheckContext): void {
  const { doc, level, trays, add } = ctx
  const floorSurface = floorSurfaceOf(level)
  const traySpecs = trays.map((tray) => ({
    tray,
    spec: traySpecOf(tray, {
      elevation: doc.rules.trayElevation,
      fillRatio: doc.rules.trayFillRatio,
    }),
    // 绝对底标高：用户可覆盖的 elevation 优先，否则按 tier × gap 物理分层
    absolute:
      floorSurface +
      (tray.elevation ?? doc.rules.trayElevation) +
      (tray.tier ?? 0) * doc.rules.trayTierGap,
  }))
  const byTier = new Map<number, typeof traySpecs>()
  for (const entry of traySpecs) {
    const list = byTier.get(entry.spec.tier) ?? []
    list.push(entry)
    byTier.set(entry.spec.tier, list)
  }

  // 相邻 tier 高差 < gap → 提醒（槽盒口径 300）
  const sortedTiers = [...byTier.entries()].sort(([a], [b]) => a - b)
  const tierGapIssues: SceneIssue[] = []
  for (let index = 1; index < sortedTiers.length; index += 1) {
    const [prevTier, prevList] = sortedTiers[index - 1]!
    const [tier, list] = sortedTiers[index]!
    const prevMin = Math.min(...prevList.map((entry) => entry.absolute))
    const curMin = Math.min(...list.map((entry) => entry.absolute))
    if (curMin - prevMin >= doc.rules.trayTierGap) continue
    tierGapIssues.push({
      level: 'warning',
      key: 'tray-tier-gap',
      category: '布局',
      message: `第 ${prevTier} 层与第 ${tier} 层走线架高差 ${Math.round(curMin - prevMin)}mm，小于建议 ${doc.rules.trayTierGap}mm。`,
      actual: `${Math.round(curMin - prevMin)}mm`,
      expect: `≥ ${doc.rules.trayTierGap}mm`,
      elementIds: list.map((entry) => entry.tray.id),
    })
  }
  add('tray-tier-gap', '走线架层间距', '布局', `≥ ${doc.rules.trayTierGap}mm`, tierGapIssues, {
    empty: '层间距满足建议',
  })

  // 强电与弱电垂直高差不足 → 提醒（无同平面水平字段，按垂直口径）
  const power = traySpecs.filter((entry) => entry.spec.medium === 'power')
  const signal = traySpecs.filter((entry) => entry.spec.medium === 'signal')
  const powerSignalIssues: SceneIssue[] = []
  if (power.length && signal.length) {
    const gap = Math.abs(
      Math.max(...power.map((entry) => entry.absolute)) -
        Math.min(...signal.map((entry) => entry.absolute)),
    )
    if (gap < doc.rules.trayTierGap) {
      powerSignalIssues.push({
        level: 'warning',
        key: 'tray-power-signal-gap',
        category: '布局',
        message: `强电与弱电走线架垂直间距 ${Math.round(gap)}mm，小于建议 ${doc.rules.trayTierGap}mm。`,
        actual: `${Math.round(gap)}mm`,
        expect: `≥ ${doc.rules.trayTierGap}mm`,
        elementIds: [...power, ...signal].map((entry) => entry.tray.id),
      })
    }
  }
  add(
    'tray-power-signal-gap',
    '强弱电间距',
    '布局',
    `≥ ${doc.rules.trayTierGap}mm`,
    powerSignalIssues,
    { empty: '强弱电已分层或无需分层' },
  )

  // 光纤与铜缆同 tier → 提醒（应分槽）
  const fiberShared = traySpecs.filter(
    (entry) =>
      entry.spec.medium === 'fiber' &&
      byTier
        .get(entry.spec.tier)!
        .some((other) => other.spec.medium === 'power' || other.spec.medium === 'signal'),
  )
  add(
    'tray-fiber-shared',
    '光纤与铜缆分槽',
    '布局',
    '光纤走专用槽道',
    fiberShared.map((entry) => ({
      level: 'warning' as const,
      key: 'tray-fiber-shared',
      category: '布局' as const,
      message: `光纤与强/弱电在同一层（第 ${entry.spec.tier} 层），宜分槽敷设。`,
      actual: '同层',
      expect: '光纤走专用槽道',
      elementIds: [entry.tray.id],
    })),
    { empty: '光纤与铜缆已分槽' },
  )
}
