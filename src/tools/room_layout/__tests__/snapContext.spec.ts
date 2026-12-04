import { describe, expect, it } from 'vitest'
import { createDefaultDoc } from '../model/doc'
import { compute } from '../engine/compute'
import { buildSnapContext } from '../model/snapContext'
import { collectAxisLines, snapAxes } from '../model/snap'
import type { EquipmentItem, LayoutDoc } from '../model/types'
import type { Rect } from '../types'

function support(id: string, rect: Rect): EquipmentItem {
  return {
    id,
    kind: 'power',
    rect,
    label: id,
    rotation: 0,
    locked: true,
    props: { mount: 'floor' },
  }
}

describe('吸附上下文 · 已布放的配套', () => {
  it('自动生成的配套/机柜也进候选（以前只遍历 doc.items，吸不到）', () => {
    const doc: LayoutDoc = createDefaultDoc()
    doc.items = [support('P1', { x: 1000, y: 1000, w: 800, h: 600 })]
    const scene = compute(doc)
    // 模拟自动布置出来的配套：只在 scene 里，不在 doc.items
    scene.equipment.push({
      id: 'auto-P9',
      kind: 'power',
      rect: { x: 3000, y: 1000, w: 600, h: 600 },
      label: 'P9',
      rotation: 0,
      origin: 'auto',
      locked: false,
      props: { mount: 'floor' },
    })
    const lines = collectAxisLines(buildSnapContext(doc, scene, 'L1'))
    const xs = lines.x.map((line) => line.value)
    // 手工配套：左/右/中线
    expect(xs).toContain(1000)
    expect(xs).toContain(1800)
    expect(xs).toContain(1400)
    // 自动配套：左/右/中线
    expect(xs).toContain(3000)
    expect(xs).toContain(3600)
    expect(xs).toContain(3300)
  })

  it('光标靠近自动配套的边线时按逐轴吸附对齐', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    scene.equipment.push({
      id: 'auto-P9',
      kind: 'power',
      rect: { x: 3000, y: 1000, w: 600, h: 600 },
      label: 'P9',
      rotation: 0,
      origin: 'auto',
      locked: false,
    })
    const result = snapAxes(
      buildSnapContext(doc, scene, 'L1'),
      { x: 3608, y: 1300 },
      { enabled: true, radius: 20, gridStep: 100 },
    )
    expect(result.x.value).toBe(3600)
    expect(result.x.kind).toBe('edge-line')
  })

  it('柱/禁布/行带/楼梯也参与对齐；其它楼层的柱不参与', () => {
    const doc = createDefaultDoc()
    doc.items = [
      {
        id: 'C1',
        kind: 'column',
        rect: { x: 5000, y: 2000, w: 400, h: 400 },
        label: 'C1',
        locked: true,
      },
      {
        id: 'C2',
        kind: 'column',
        rect: { x: 9000, y: 2000, w: 400, h: 400 },
        label: 'C2',
        levelId: 'L2',
        locked: true,
      },
    ]
    const scene = compute(doc)
    const lines = collectAxisLines(buildSnapContext(doc, scene, 'L1'))
    const xs = lines.x.map((line) => line.value)
    expect(xs).toContain(5000)
    expect(xs).not.toContain(9000)
  })

  it('门窗点位也进候选（按当前层过滤）', () => {
    const doc = createDefaultDoc()
    doc.openings = [
      {
        id: 'D1',
        kind: 'opening',
        levelId: 'L1',
        openingKind: 'door-single',
        point: { x: 2222, y: 0 },
        angle: 0,
        width: 900,
        label: 'D1',
        locked: true,
      },
    ]
    const scene = compute(doc)
    const lines = collectAxisLines(buildSnapContext(doc, scene, 'L1'))
    expect(lines.x.map((line) => line.value)).toContain(2222)
  })

  it('exclude 把正在拖动的图元剔出候选（否则中心跟手会被自己的中线吸住）', () => {
    const doc = createDefaultDoc()
    doc.items = [
      support('P1', { x: 1000, y: 1000, w: 800, h: 600 }),
      {
        id: 'C1',
        kind: 'column',
        rect: { x: 5000, y: 3000, w: 400, h: 400 },
        label: 'C1',
        locked: true,
      },
    ]
    const scene = compute(doc)
    // 只留这几件手工项，避免自动布置出来的几何混进断言
    scene.rows = []
    scene.equipment = [
      {
        id: 'P1',
        kind: 'power',
        rect: { x: 1000, y: 1000, w: 800, h: 600 },
        label: 'P1',
        rotation: 0,
        origin: 'manual',
        locked: true,
        props: { mount: 'floor' },
      },
    ]

    const all = buildSnapContext(doc, scene, 'L1')
    const xs = collectAxisLines(all).x.map((line) => line.value)
    expect(xs).toContain(1000)
    expect(xs).toContain(1400)
    expect(xs).toContain(1800)
    expect(xs).toContain(5000)

    const excluded = buildSnapContext(doc, scene, 'L1', { exclude: new Set(['P1', 'C1']) })
    const left = collectAxisLines(excluded).x.map((line) => line.value)
    expect(left).not.toContain(1000)
    expect(left).not.toContain(1400)
    expect(left).not.toContain(1800)
    expect(left).not.toContain(5000)
  })
})
