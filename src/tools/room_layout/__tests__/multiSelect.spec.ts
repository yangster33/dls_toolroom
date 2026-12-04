import { describe, expect, it } from 'vitest'
import { createDefaultDoc } from '../model/doc'
import { compute } from '../engine/compute'
import {
  addToSelection,
  alignSelection,
  draggedBox,
  idsInBox,
  itemBox,
  manualCopyOf,
  moveItemsBy,
  normalizeSelection,
  rotateSelection,
  selectionBox,
  toggleInSelection,
} from '../model/multiSelect'
import type {
  EquipmentItem,
  LayoutDoc,
  LayoutItem,
  OpeningItem,
  SceneEquipment,
} from '../model/types'
import type { Rect } from '../types'

let seq = 0
const nextId = (prefix: string): string => `${prefix}-t${++seq}`

function cabinet(id: string, rect: Rect, extra: Partial<EquipmentItem> = {}): EquipmentItem {
  return { id, kind: 'cabinet', rect, label: id, rotation: 0, locked: true, ...extra }
}

function docWith(items: LayoutItem[], openings: OpeningItem[] = []): LayoutDoc {
  const doc = createDefaultDoc()
  doc.items = items
  doc.openings = openings
  return doc
}

function autoEquipment(id: string, rect: Rect, props?: EquipmentItem['props']): SceneEquipment {
  return {
    id,
    kind: 'cabinet',
    rect,
    label: id,
    rotation: 0,
    origin: 'auto',
    locked: false,
    ...(props ? { props } : {}),
  }
}

function opening(id: string, point = { x: 2000, y: 0 }): OpeningItem {
  return {
    id,
    kind: 'opening',
    levelId: 'L1',
    openingKind: 'door-single',
    point,
    angle: 0,
    width: 900,
    label: id,
    locked: true,
  }
}

describe('多选集合 · 维护', () => {
  it('过滤零件与重复项，保持顺序', () => {
    expect(normalizeSelection(['a', '#edge:1', 'b', 'a', ''])).toEqual(['a', 'b'])
  })

  it('Ctrl 去留、Shift 并入；零件退回单选', () => {
    expect(toggleInSelection(['a', 'b'], 'a')).toEqual(['b'])
    expect(toggleInSelection(['a'], 'c')).toEqual(['a', 'c'])
    expect(addToSelection(['a'], 'b')).toEqual(['a', 'b'])
    expect(addToSelection(['a'], 'a')).toEqual(['a'])
    expect(toggleInSelection(['a', 'b'], '#vertex:2')).toEqual(['#vertex:2'])
  })
})

describe('多选 · 框选命中', () => {
  it('相交即选中，含门窗点位；框外不选', () => {
    const doc = docWith(
      [
        cabinet('A', { x: 1000, y: 1000, w: 600, h: 1200 }),
        cabinet('B', { x: 5000, y: 5000, w: 600, h: 1200 }),
      ],
      [opening('D1', { x: 2500, y: 1000 })],
    )
    const scene = compute(doc)
    const hit = idsInBox(doc, scene, { x: 800, y: 800, w: 2200, h: 1400 })
    expect(hit).toContain('A')
    expect(hit).not.toContain('B')
    expect(hit).toContain('D1')
  })

  it('转过 90° 的机柜按外接盒命中', () => {
    const doc = docWith([cabinet('R', { x: 1000, y: 1000, w: 600, h: 1200 }, { rotation: 90 })])
    const scene = compute(doc)
    // 旋转后外接盒是 1200 宽 × 600 高（中心不变）
    expect(idsInBox(doc, scene, { x: 1600, y: 1500, w: 100, h: 100 })).toContain('R')
  })
})

describe('多选 · 包围盒', () => {
  it('itemBox 支持旋转与折线，门窗返回 null', () => {
    const doc = docWith(
      [cabinet('R', { x: 1000, y: 1000, w: 600, h: 1200 }, { rotation: 90 })],
      [opening('D1')],
    )
    const scene = compute(doc)
    const box = itemBox(doc, scene, 'R')!
    expect(box.width).toBeCloseTo(1200)
    expect(box.height).toBeCloseTo(600)
    expect(itemBox(doc, scene, 'D1')).toBeNull()
  })

  it('selectionBox 取并集', () => {
    const doc = docWith([
      cabinet('A', { x: 1000, y: 1000, w: 600, h: 600 }),
      cabinet('B', { x: 3000, y: 2000, w: 600, h: 600 }),
    ])
    const scene = compute(doc)
    const box = selectionBox(doc, scene, ['A', 'B'])!
    expect(box.minX).toBeCloseTo(1000)
    expect(box.maxX).toBeCloseTo(3600)
    expect(box.minY).toBeCloseTo(1000)
    expect(box.maxY).toBeCloseTo(2600)
  })
})

describe('多选 · 批量平移', () => {
  it('手工项原地平移；门窗跳过', () => {
    const doc = docWith([cabinet('A', { x: 1000, y: 1000, w: 600, h: 600 })], [opening('D1')])
    const scene = compute(doc)
    const result = moveItemsBy(doc, scene, ['A', 'D1'], 200, -100, nextId)
    expect(result.moved).toEqual(['A'])
    expect(result.skipped).toEqual(['D1'])
    const moved = doc.items[0]!
    expect('rect' in moved ? moved.rect : null).toMatchObject({ x: 1200, y: 900 })
    expect(doc.openings[0]!.point).toMatchObject({ x: 2000, y: 0 })
  })

  it('自动项转锁定副本，属性一起带走', () => {
    const doc = docWith([])
    const scene = compute(doc)
    scene.equipment.push(
      autoEquipment('auto-1', { x: 0, y: 0, w: 600, h: 1200 }, { mount: 'floor', powerKw: 5 }),
    )
    const result = moveItemsBy(doc, scene, ['auto-1'], 100, 100, nextId)
    expect(result.fixed).toEqual(['auto-1'])
    const created = doc.items[0] as EquipmentItem
    expect(created.locked).toBe(true)
    expect(created.rect).toMatchObject({ x: 100, y: 100 })
    expect(created.props?.powerKw).toBe(5)
    expect(created.id).not.toBe('auto-1')
  })

  it('零位移不产生副本', () => {
    const doc = docWith([])
    const scene = compute(doc)
    scene.equipment.push(autoEquipment('auto-1', { x: 0, y: 0, w: 600, h: 1200 }))
    const result = moveItemsBy(doc, scene, ['auto-1'], 0, 0, nextId)
    expect(result.fixed).toEqual([])
    expect(doc.items).toHaveLength(0)
  })

  it('manualCopyOf 对已锁定项返回 null', () => {
    const doc = docWith([cabinet('A', { x: 0, y: 0, w: 600, h: 600 })])
    expect(manualCopyOf(doc, compute(doc), 'A', nextId)).toBeNull()
  })
})

describe('多选 · 六向对齐', () => {
  it('左对齐把最小 X 拉到同一列，一次调用同时处理手工项', () => {
    const doc = docWith([
      cabinet('A', { x: 1000, y: 1000, w: 600, h: 600 }),
      cabinet('B', { x: 3000, y: 3000, w: 600, h: 600 }),
    ])
    const scene = compute(doc)
    const out = alignSelection(doc, scene, ['A', 'B'], 'left', nextId)
    expect(out.box!.minX).toBeCloseTo(1000)
    const xs = doc.items.map((item) => ('rect' in item ? item.rect.x : 0))
    expect(xs).toEqual([1000, 1000])
  })

  it('垂直居中按联合盒中线对齐', () => {
    const doc = docWith([
      cabinet('A', { x: 0, y: 0, w: 600, h: 600 }),
      cabinet('B', { x: 2000, y: 2000, w: 600, h: 600 }),
    ])
    const scene = compute(doc)
    alignSelection(doc, scene, ['A', 'B'], 'vcenter', nextId)
    const ys = doc.items.map((item) => ('rect' in item ? item.rect.y + item.rect.h / 2 : 0))
    expect(ys[0]).toBeCloseTo(ys[1]!)
  })
})

describe('多选 · 批量旋转', () => {
  it('手工设备 +90°，折线跳过', () => {
    const doc = docWith([cabinet('A', { x: 0, y: 0, w: 600, h: 600 }, { rotation: 0 })])
    doc.items.push({
      id: 'T1',
      kind: 'tray',
      points: [
        { x: 0, y: 0 },
        { x: 1000, y: 0 },
      ],
      width: 300,
      role: 'main',
      locked: true,
    })
    const scene = compute(doc)
    const out = rotateSelection(doc, scene, ['A', 'T1'], nextId)
    expect(out.rotated).toEqual(['A'])
    expect(out.skipped).toEqual(['T1'])
    expect((doc.items[0] as EquipmentItem).rotation).toBe(90)
  })

  it('自动设备转副本并带角度', () => {
    const doc = docWith([])
    const scene = compute(doc)
    scene.equipment.push(autoEquipment('auto-1', { x: 0, y: 0, w: 600, h: 1200 }))
    const out = rotateSelection(doc, scene, ['auto-1'], nextId)
    expect(out.fixed).toEqual(['auto-1'])
    expect((doc.items[0] as EquipmentItem).rotation).toBe(90)
  })
})

describe('多选 · 拖动预览', () => {
  it('联合盒整体偏移', () => {
    const doc = docWith([
      cabinet('A', { x: 0, y: 0, w: 600, h: 600 }),
      cabinet('B', { x: 1000, y: 1000, w: 600, h: 600 }),
    ])
    const scene = compute(doc)
    const box = draggedBox(doc, scene, ['A', 'B'], 100, 50)!
    expect(box.minX).toBeCloseTo(100)
    expect(box.maxX).toBeCloseTo(1700)
  })
})
