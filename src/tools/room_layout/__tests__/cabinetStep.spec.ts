/**
 * 第 4 步 · 机柜完成判据（P2）。
 *
 * 每条判据都要有「触发」与「不触发」两侧；判据只回答「这一版能不能往下走」，
 * 不是合规结论（合规项由校核面板承担）。
 */
import { describe, expect, it } from 'vitest'
import { compute } from '../engine/compute'
import { createDefaultDoc } from '../model/doc'
import { finishCabinetStep } from '../model/finish'
import type { EquipmentItem, LayoutDoc, RowItem } from '../model/types'

function baseDoc(
  goals: Partial<LayoutDoc['goals']> = {},
  auto: Partial<LayoutDoc['auto']> = {},
): LayoutDoc {
  const doc = createDefaultDoc()
  Object.assign(doc.goals, goals)
  Object.assign(doc.auto, auto)
  return doc
}

function cabinet(patch: Partial<EquipmentItem> = {}): EquipmentItem {
  return {
    id: 'cab-a',
    kind: 'cabinet',
    rect: { x: 3000, y: 3000, w: 600, h: 1200 },
    label: 'C-A',
    locked: true,
    ...patch,
  }
}

function ids(items: Array<{ id: string }>): string[] {
  return items.map((item) => item.id)
}

describe('第 4 步完成判据', () => {
  it('默认文档：目标达成、无阻断、无提醒', () => {
    const doc = createDefaultDoc()
    const result = finishCabinetStep(doc, compute(doc))
    expect(result.blockers).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it('没有机柜 → 提醒（可勾选「本机房无机柜」跳过）', () => {
    const doc = baseDoc({ cabinetCount: 0, reservedRatio: 0 }, { autoAddRow: false })
    const scene = compute(doc)
    const result = finishCabinetStep(doc, scene)
    expect(ids(result.warnings)).toEqual(['cab-none'])
    expect(result.blockers).toEqual([])
  })

  it('目标柜数没达到 → 提醒并报差额', () => {
    const doc = baseDoc({ cabinetCount: 400, reservedRatio: 0 })
    const result = finishCabinetStep(doc, compute(doc))
    const warning = result.warnings.find((item) => item.id === 'cab-below-target')
    expect(warning).toBeDefined()
    expect(warning!.message).toContain('目标 400 台')
  })

  it('行带越出房间 → 阻断', () => {
    const doc = baseDoc({ cabinetCount: 4, reservedRatio: 0 }, { autoAddRow: false })
    doc.items.push({
      id: 'row-outside',
      kind: 'row',
      axis: 'x',
      x: 20000,
      y: 20000,
      length: 2400,
      label: 'OUT',
      locked: true,
    } satisfies RowItem)
    const result = finishCabinetStep(doc, compute(doc))
    expect(result.blockers.map((item) => item.id)).toContain('cab-row-outside-row-outside')
  })

  it('机柜挂的行带已不存在 → 阻断', () => {
    const doc = baseDoc({ cabinetCount: 0, reservedRatio: 0 }, { autoAddRow: false })
    doc.items.push(cabinet({ rowId: 'row-gone' }))
    const result = finishCabinetStep(doc, compute(doc))
    expect(result.blockers.map((item) => item.id)).toContain('cab-row-missing-cab-a')
  })

  it('机柜之间重叠 → 阻断（配套不参与这一条）', () => {
    const doc = baseDoc({ cabinetCount: 0, reservedRatio: 0 }, { autoAddRow: false })
    doc.items.push(cabinet({ id: 'cab-a', rect: { x: 3000, y: 3000, w: 600, h: 1200 } }))
    doc.items.push(
      cabinet({ id: 'cab-b', label: 'C-B', rect: { x: 3000, y: 3000, w: 600, h: 1200 } }),
    )
    const result = finishCabinetStep(doc, compute(doc))
    expect(result.blockers.map((item) => item.id)).toContain('cab-overlap-cab-a-cab-b')
  })

  it('列头柜没绑定服务列 → 提醒；绑定了就不提醒', () => {
    const unbound = baseDoc({ cabinetCount: 0, reservedRatio: 0 }, { autoAddRow: false })
    unbound.items.push(
      cabinet({
        id: 'pow-ch',
        kind: 'power',
        label: 'CH-1',
        props: { mount: 'floor', family: 'column-head' },
      }),
    )
    const unboundResult = finishCabinetStep(unbound, compute(unbound))
    const warning = unboundResult.warnings.find((item) => item.id === 'cab-column-head-unbound')
    expect(warning).toBeDefined()
    expect(warning!.elementIds).toContain('pow-ch')

    const bound = baseDoc({ cabinetCount: 0, reservedRatio: 0 }, { autoAddRow: false })
    bound.items.push(
      cabinet({
        id: 'pow-ch',
        kind: 'power',
        label: 'CH-1',
        props: { mount: 'floor', family: 'column-head', servedRowIds: ['row-a'] },
      }),
    )
    const boundResult = finishCabinetStep(bound, compute(bound))
    expect(boundResult.warnings.map((item) => item.id)).not.toContain('cab-column-head-unbound')
  })

  it('没有 scene 时只按文档判（不查行带/重叠，也不炸）', () => {
    const doc = baseDoc({ cabinetCount: 0, reservedRatio: 0 }, { autoAddRow: false })
    const result = finishCabinetStep(doc)
    expect(ids(result.warnings)).toEqual(['cab-none'])
    expect(result.blockers).toEqual([])
  })

  it('steps.ts 的机柜步骤确实挂了这条判据', async () => {
    const { stepSpec } = await import('../model/steps')
    const doc = createDefaultDoc()
    doc.goals.cabinetCount = 0
    doc.goals.reservedRatio = 0
    doc.auto.autoAddRow = false
    const spec = stepSpec('cabinets')
    expect(spec.finish).toBeDefined()
    expect(spec.finish!(doc, compute(doc)).warnings.map((item) => item.id)).toContain('cab-none')
  })
})
