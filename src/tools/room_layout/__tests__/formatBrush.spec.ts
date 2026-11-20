import { describe, expect, it } from 'vitest'
import { createDefaultDoc } from '../model/doc'
import { compute } from '../engine/compute'
import { applyBrush, brushLabel, extractBrush, openingFamily } from '../model/formatBrush'
import type { EquipmentItem, LayoutDoc, OpeningItem, SceneEquipment } from '../model/types'
import type { Rect } from '../types'

let seq = 0
const nextId = (prefix: string): string => `${prefix}-b${++seq}`

function cabinet(id: string, rect: Rect, extra: Partial<EquipmentItem> = {}): EquipmentItem {
  return { id, kind: 'cabinet', rect, label: id, rotation: 0, locked: true, ...extra }
}

function docWith(items: EquipmentItem[], openings: OpeningItem[] = []): LayoutDoc {
  const doc = createDefaultDoc()
  doc.items = items
  doc.openings = openings
  return doc
}

function opening(id: string, kind: OpeningItem['openingKind'], width = 900): OpeningItem {
  return {
    id,
    kind: 'opening',
    levelId: 'L1',
    openingKind: kind,
    point: { x: 2000, y: 0 },
    angle: 0,
    width,
    swing: 'left',
    side: 'in',
    label: id,
    locked: true,
  }
}

function autoCabinet(id: string, rect: Rect): SceneEquipment {
  return { id, kind: 'cabinet', rect, label: id, rotation: 0, origin: 'auto', locked: false }
}

describe('格式刷 · 拾取', () => {
  it('设备、门窗、走线架、柱各有规格', () => {
    const doc = docWith(
      [
        cabinet(
          'A',
          { x: 0, y: 0, w: 600, h: 1200 },
          { rotation: 90, props: { mount: 'floor', powerKw: 4 } },
        ),
        {
          id: 'C1',
          kind: 'column',
          rect: { x: 0, y: 0, w: 400, h: 400 },
          label: '柱',
          locked: true,
        },
      ],
      [opening('D1', 'door-single', 1000)],
    )
    const scene = compute(doc)
    const cab = extractBrush(doc, scene, 'A')!
    expect(cab.type).toBe('equipment')
    if (cab.type === 'equipment') {
      expect(cab.w).toBe(600)
      expect(cab.rotation).toBe(90)
      expect(cab.props?.powerKw).toBe(4)
    }
    expect(extractBrush(doc, scene, 'D1')).toMatchObject({ type: 'opening', width: 1000 })
    expect(extractBrush(doc, scene, 'C1')).toMatchObject({ type: 'rect', w: 400 })
  })

  it('墙边/顶点/辅助线拾不到刷子', () => {
    const doc = docWith([])
    const scene = compute(doc)
    expect(extractBrush(doc, scene, '#edge:0')).toBeNull()
    expect(extractBrush(doc, scene, '#vertex:1')).toBeNull()
  })

  it('刷子标签带规格', () => {
    const doc = docWith([cabinet('A', { x: 0, y: 0, w: 600, h: 1200 })])
    const brush = extractBrush(doc, compute(doc), 'A')!
    expect(brushLabel(brush)).toContain('600×1200')
  })
})

describe('格式刷 · 套用', () => {
  it('手工设备：宽深/旋转/属性一起套，不改名称与坐标', () => {
    const doc = docWith([
      cabinet(
        'SRC',
        { x: 0, y: 0, w: 600, h: 1200 },
        { rotation: 90, props: { mount: 'floor', powerKw: 6 } },
      ),
      cabinet('DST', { x: 2000, y: 2000, w: 800, h: 800 }),
    ])
    const scene = compute(doc)
    const brush = extractBrush(doc, scene, 'SRC')!
    const result = applyBrush(doc, scene, 'DST', brush, nextId)
    expect(result.ok).toBe(true)
    const dst = doc.items.find((item) => item.id === 'DST') as EquipmentItem
    expect(dst.rect).toMatchObject({ x: 2000, y: 2000, w: 600, h: 1200 })
    expect(dst.rotation).toBe(90)
    expect(dst.props?.powerKw).toBe(6)
    expect(dst.label).toBe('DST')
  })

  it('自动设备：转锁定副本再套（先固定、再改）', () => {
    const doc = docWith([cabinet('SRC', { x: 0, y: 0, w: 600, h: 1200 })])
    const scene = compute(doc)
    scene.equipment.push(autoCabinet('auto-1', { x: 3000, y: 3000, w: 800, h: 800 }))
    const brush = extractBrush(doc, scene, 'SRC')!
    const result = applyBrush(doc, scene, 'auto-1', brush, nextId)
    expect(result).toMatchObject({ ok: true, created: true })
    const created = doc.items.find((item) => item.id !== 'SRC') as EquipmentItem
    expect(created.rect).toMatchObject({ w: 600, h: 1200 })
    expect(created.locked).toBe(true)
  })

  it('行带内机柜只套旋转与属性，不动槽位尺寸', () => {
    const doc = docWith([
      cabinet('SRC', { x: 0, y: 0, w: 600, h: 1200 }, { rotation: 90 }),
      cabinet('INROW', { x: 1000, y: 1000, w: 600, h: 1200 }, { rowId: 'row-1' }),
    ])
    const scene = compute(doc)
    const brush = extractBrush(doc, scene, 'SRC')!
    expect(applyBrush(doc, scene, 'INROW', brush, nextId).ok).toBe(true)
    const dst = doc.items.find((item) => item.id === 'INROW') as EquipmentItem
    expect(dst.rect.w).toBe(600)
    expect(dst.rotation).toBe(90)
  })

  it('类型不同直接拒绝，不静默改', () => {
    const doc = docWith([
      cabinet('CAB', { x: 0, y: 0, w: 600, h: 1200 }),
      {
        id: 'AC1',
        kind: 'ac',
        rect: { x: 3000, y: 0, w: 900, h: 900 },
        label: '空调',
        locked: true,
      },
    ])
    const scene = compute(doc)
    const brush = extractBrush(doc, scene, 'CAB')!
    const result = applyBrush(doc, scene, 'AC1', brush, nextId)
    expect(result.ok).toBe(false)
    expect(result.reason).toContain('类型不同')
    expect((doc.items.find((item) => item.id === 'AC1') as EquipmentItem).rect.w).toBe(900)
  })

  it('门窗：同大类套类型/宽度/开向，跨大类拒绝', () => {
    const doc = docWith(
      [],
      [
        opening('SRC', 'door-double', 1500),
        opening('DST', 'door-single', 900),
        opening('WIN', 'window-fixed', 1200),
      ],
    )
    const scene = compute(doc)
    const brush = extractBrush(doc, scene, 'SRC')!
    expect(openingFamily('door-double')).toBe('door')
    expect(applyBrush(doc, scene, 'DST', brush, nextId).ok).toBe(true)
    expect(doc.openings.find((item) => item.id === 'DST')).toMatchObject({
      openingKind: 'door-double',
      width: 1500,
    })
    const cross = applyBrush(doc, scene, 'WIN', brush, nextId)
    expect(cross.ok).toBe(false)
    expect(cross.reason).toContain('互刷')
  })

  it('柱/禁布/楼梯同族套宽深', () => {
    const doc = docWith([
      { id: 'C1', kind: 'column', rect: { x: 0, y: 0, w: 400, h: 400 }, label: '柱', locked: true },
      {
        id: 'K1',
        kind: 'keepout',
        rect: { x: 1000, y: 0, w: 300, h: 300 },
        label: '禁布',
        locked: true,
      },
    ])
    const scene = compute(doc)
    const brush = extractBrush(doc, scene, 'C1')!
    expect(applyBrush(doc, scene, 'K1', brush, nextId).ok).toBe(true)
    const keepout = doc.items.find((item) => item.id === 'K1')
    expect(keepout && 'rect' in keepout ? keepout.rect : null).toMatchObject({ w: 400, h: 400 })
  })

  it('走线架套宽度', () => {
    const doc = docWith([
      {
        id: 'T1',
        kind: 'tray',
        points: [
          { x: 0, y: 0 },
          { x: 2000, y: 0 },
        ],
        width: 300,
        role: 'main',
        locked: true,
      },
      {
        id: 'T2',
        kind: 'tray',
        points: [
          { x: 0, y: 1000 },
          { x: 2000, y: 1000 },
        ],
        width: 600,
        role: 'branch',
        locked: true,
      },
    ])
    const scene = compute(doc)
    const brush = extractBrush(doc, scene, 'T1')!
    expect(applyBrush(doc, scene, 'T2', brush, nextId).ok).toBe(true)
    const tray = doc.items.find((item) => item.id === 'T2')
    expect(tray && 'width' in tray ? tray.width : null).toBe(300)
  })
})
