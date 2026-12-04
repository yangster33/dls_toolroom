/**
 * 第 5 步 P2：走线架完成判据（7 类正反例 + 无 scene + 接线）。
 */
import { describe, expect, it } from 'vitest'
import { compute } from '../engine/compute'
import { createDefaultDoc } from '../model/doc'
import { finishTrayStep } from '../model/finish'
import { stepSpec } from '../model/steps'
import type { LayoutDoc, SceneTray, TrayItem } from '../model/types'

function row(doc: LayoutDoc, id = 'r1') {
  doc.items.push({
    id,
    kind: 'row',
    axis: 'x',
    x: 3000,
    y: 3000,
    length: 2400,
    label: id.toUpperCase(),
    locked: true,
  })
}

function tray(patch: Partial<TrayItem> = {}): TrayItem {
  return {
    id: 'tray-1',
    kind: 'tray',
    points: [
      { x: 1000, y: 1000 },
      { x: 2500, y: 1000 },
    ],
    width: 400,
    role: 'main',
    locked: true,
    ...patch,
  }
}

/** 构造塞进 scene.trays 的 tray（scene 里 locked 是 boolean、带 origin）。 */
function sceneTray(patch: Partial<SceneTray> = {}): SceneTray {
  return {
    id: 'tray-1',
    points: [
      { x: 1000, y: 1000 },
      { x: 2500, y: 1000 },
    ],
    width: 400,
    role: 'main',
    origin: 'manual',
    locked: true,
    ...patch,
  }
}

describe('第 5 步完成判据', () => {
  it('默认文档（自动生成主干和分支）→ 无阻断、无提醒', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const result = finishTrayStep(doc, scene)
    expect(result.blockers).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it('没有主干 → 阻断', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const noMain = { ...scene, trays: scene.trays.filter((item) => item.role !== 'main') }
    const result = finishTrayStep(doc, noMain)
    expect(result.blockers.map((item) => item.id)).toContain('tray-no-main')
  })

  it('折线越界 → 阻断', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const outside = {
      ...scene,
      trays: [
        ...scene.trays,
        sceneTray({
          id: 'tray-out',
          points: [
            { x: -1000, y: -1000 },
            { x: 500, y: -1000 },
          ],
        }),
      ],
    }
    const result = finishTrayStep(doc, outside)
    expect(result.blockers.map((item) => item.id)).toContain('tray-outside-tray-out')
  })

  it('机柜列没接分支 → 提醒；勾选不接线后不提醒', () => {
    const doc = createDefaultDoc()
    row(doc, 'r-no-branch')
    const scene = compute(doc)
    const sceneNoBranch = {
      ...scene,
      trays: scene.trays.filter(
        (item) => !(item.role === 'branch' && item.rowId === 'r-no-branch'),
      ),
    }
    const warned = finishTrayStep(doc, sceneNoBranch)
    expect(warned.warnings.map((item) => item.id)).toContain('tray-row-unconnected-r-no-branch')

    const skipped = finishTrayStep(doc, sceneNoBranch, new Set(['r-no-branch']))
    expect(skipped.warnings.map((item) => item.id)).not.toContain(
      'tray-row-unconnected-r-no-branch',
    )
  })

  it('梁下净空不足 → 提醒（用 height 不是 width）', () => {
    const doc = createDefaultDoc()
    doc.rules.trayElevation = 3600 // 层高 4000 - 地板 350 - (3600+100) < 400
    const scene = compute(doc)
    const result = finishTrayStep(doc, scene)
    expect(result.warnings.some((item) => item.id.startsWith('tray-clearance-'))).toBe(true)
  })

  it('强弱电垂直间距不足 → 提醒；分层足够不触发', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const sameHeight = {
      ...scene,
      trays: [
        ...scene.trays,
        sceneTray({ id: 'p', medium: 'power', tier: 0, elevation: 2400 }),
        sceneTray({ id: 's', medium: 'signal', tier: 0, elevation: 2400 }),
      ],
    }
    expect(finishTrayStep(doc, sameHeight).warnings.map((item) => item.id)).toContain(
      'tray-power-signal-gap',
    )

    const separated = {
      ...scene,
      trays: [
        ...scene.trays,
        sceneTray({ id: 'p', medium: 'power', tier: 0, elevation: 2400 }),
        sceneTray({ id: 's', medium: 'signal', tier: 1, elevation: 2400 }),
      ],
    }
    expect(finishTrayStep(doc, separated).warnings.map((item) => item.id)).not.toContain(
      'tray-power-signal-gap',
    )
  })

  it('相邻 tier 高差不足 → 提醒', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const stacked = {
      ...scene,
      trays: [
        ...scene.trays,
        sceneTray({ id: 't0', tier: 0, elevation: 2400 }),
        sceneTray({ id: 't1', tier: 1, elevation: 2350 }), // tier1 = 2350+300=2650，与 tier0 高差 250 < 300
      ],
    }
    expect(
      finishTrayStep(doc, stacked).warnings.some((item) => item.id.startsWith('tray-tier-gap-')),
    ).toBe(true)
  })

  it('光纤与铜缆同层 → 提醒；单独分层不触发', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const shared = {
      ...scene,
      trays: [
        ...scene.trays,
        sceneTray({ id: 'f', medium: 'fiber', tier: 0, elevation: 2400 }),
        sceneTray({ id: 's', medium: 'signal', tier: 0, elevation: 2400 }),
      ],
    }
    expect(
      finishTrayStep(doc, shared).warnings.some((item) => item.id.startsWith('tray-fiber-shared-')),
    ).toBe(true)

    const separate = {
      ...scene,
      trays: [
        ...scene.trays,
        sceneTray({ id: 'f', medium: 'fiber', tier: 1, elevation: 2400 }),
        sceneTray({ id: 's', medium: 'signal', tier: 0, elevation: 2400 }),
      ],
    }
    expect(
      finishTrayStep(doc, separate).warnings.some((item) =>
        item.id.startsWith('tray-fiber-shared-'),
      ),
    ).toBe(false)
  })

  it('跨层无竖井 → 阻断；有竖井且层字段合法 → 不阻断', () => {
    const doc = createDefaultDoc()
    doc.levels.push({ ...doc.levels[0]!, id: 'L2', name: '2F' })
    const scene = compute(doc)
    expect(finishTrayStep(doc, scene).blockers.map((item) => item.id)).toContain(
      'tray-riser-missing',
    )

    doc.items.push(tray({ id: 'riser-1', kindType: 'riser', fromLevelId: 'L1', toLevelId: 'L2' }))
    const withRiser = finishTrayStep(doc, scene)
    expect(withRiser.blockers.map((item) => item.id)).not.toContain('tray-riser-missing')
    expect(withRiser.warnings.map((item) => item.id)).not.toContain('tray-riser-invalid-riser-1')
  })

  it('竖井层字段缺失 → 提醒', () => {
    const doc = createDefaultDoc()
    doc.levels.push({ ...doc.levels[0]!, id: 'L2', name: '2F' })
    doc.items.push(tray({ id: 'riser-2', kindType: 'riser' }))
    const scene = compute(doc)
    expect(finishTrayStep(doc, scene).warnings.map((item) => item.id)).toContain(
      'tray-riser-invalid-riser-2',
    )
  })

  it('没有 scene 时只按文档判，不炸', () => {
    const doc = createDefaultDoc()
    const result = finishTrayStep(doc)
    expect(result.blockers.map((item) => item.id)).toContain('tray-no-main')
  })

  it('steps.ts 的走线架步骤挂了这条判据', () => {
    expect(stepSpec('trays').finish).toBeDefined()
  })
})
