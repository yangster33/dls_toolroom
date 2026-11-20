import { describe, expect, it } from 'vitest'
import { createDefaultDoc } from '../model/doc'
import { compute } from '../engine/compute'
import { faceGap, faceDirs, boxOf } from '../model/clearance'
import { nudgeItem } from '../model/nudge'
import { snapAxes, type SnapContext } from '../model/snap'
import type { EquipmentItem, LayoutDoc, OpeningItem } from '../model/types'
import type { Rect } from '../types'

function docWithItems(items: EquipmentItem[], openings: OpeningItem[] = []): LayoutDoc {
  const doc = createDefaultDoc()
  doc.items = items
  doc.openings = openings
  return doc
}

function cabinet(id: string, rect: Rect, rotation = 0, powerKw = 0): EquipmentItem {
  return {
    id,
    kind: 'cabinet',
    rect,
    label: id,
    rotation,
    locked: true,
    props: powerKw ? ({ mount: 'floor', powerKw } as EquipmentItem['props']) : undefined,
  }
}

function door(id: string, width: number, side: 'in' | 'out'): OpeningItem {
  return {
    id,
    kind: 'opening',
    levelId: 'L1',
    openingKind: 'door-single',
    point: { x: 2000, y: 0 },
    angle: 0,
    width,
    side,
    label: id,
    locked: true,
  }
}

describe('净距工具 · faceGap', () => {
  const room = { bbox: { minX: 0, minY: 0, maxX: 6000, maxY: 5000, width: 6000, height: 5000 } }

  it('朝向表：只有 90° 倍数有明确正/背/左/右', () => {
    expect(faceDirs(0)?.front).toEqual({ axis: 'y', sign: 1 })
    expect(faceDirs(90)?.front).toEqual({ axis: 'x', sign: 1 })
    expect(faceDirs(45)).toBeNull()
  })

  it('走廊遮挡：正前方同列对象计算净距', () => {
    const subject = { id: 'a', rect: { x: 1000, y: 1000, w: 600, h: 1200 }, rotation: 0 }
    const blocker = {
      id: 'b',
      rect: { x: 1000, y: 3000, w: 600, h: 1200 },
      rotation: 0,
      type: 'cabinet',
    }
    const result = faceGap(subject, [blocker], room, 'front')
    expect(result?.id).toBe('b')
    expect(Math.round(result!.gap)).toBe(800)
  })

  it('斜对着的对象不算正面遮挡 → 回退到墙距', () => {
    const subject = { id: 'a', rect: { x: 1000, y: 1000, w: 600, h: 1200 }, rotation: 0 }
    const aside = {
      id: 'c',
      rect: { x: 4000, y: 3000, w: 600, h: 1200 },
      rotation: 0,
      type: 'cabinet',
    }
    const result = faceGap(subject, [aside], room, 'front')
    expect(result?.source).toBe('wall')
    expect(Math.round(result!.gap)).toBe(5000 - 2200)
  })

  it('旋转后包围盒参与计算', () => {
    const box = boxOf({ x: 0, y: 0, w: 600, h: 1200 }, 90)
    expect(Math.round(box.maxX - box.minX)).toBe(1200)
  })
})

describe('校核 · 新增工程规则', () => {
  it('柜前净距不足时给出逐条问题', () => {
    // 两台机柜正面朝北、前后相邻 300mm
    const doc = docWithItems([
      cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 }),
      cabinet('A2', { x: 1000, y: 2500, w: 600, h: 1200 }),
    ])
    const check = compute(doc).checks.find((item) => item.key === 'cab-front')
    expect(check).toBeTruthy()
    expect(check!.pass).toBe(false)
    expect(check!.issues?.length).toBeGreaterThan(0)
    expect(check!.issues![0]!.elementIds).toContain('A1')
  })

  it('疏散门：宽度不足或朝内开都记一条', () => {
    const doc = docWithItems(
      [cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 })],
      [door('D1', 700, 'in')],
    )
    const check = compute(doc).checks.find((item) => item.key === 'door-width')
    expect(check!.issues?.length).toBe(1)
    expect(check!.issues![0]!.message).toContain('向房内开启')
    expect(check!.pass).toBe(false)
  })

  it('无门只作提醒（warning），不把空房间标成 error', () => {
    const doc = docWithItems([cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 })])
    const check = compute(doc).checks.find((item) => item.key === 'exits')
    expect(check!.issues?.length).toBe(1)
    expect(check!.issues![0]!.level).toBe('warning')
  })

  it('净高不足（层高 − 架空地板 < 2400）', () => {
    const doc = docWithItems([cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 })])
    doc.levels[0]!.height = 2200
    const check = compute(doc).checks.find((item) => item.key === 'clear-height')
    const floorHeight = doc.levels[0]!.floor?.height ?? 0
    expect(check!.pass).toBe(false)
    expect(check!.issues?.[0]?.actual).toBe(`${2200 - floorHeight}mm`)
  })

  it('冷量配比：制冷量低于发热时告警', () => {
    const cabs = Array.from({ length: 4 }, (_, index) =>
      cabinet(`C${index}`, { x: 800 + index * 700, y: 1200, w: 600, h: 1200 }, 0, 20),
    )
    const ac: EquipmentItem = {
      id: 'AC1',
      kind: 'ac',
      rect: { x: 4200, y: 1000, w: 800, h: 800 },
      label: 'AC1',
      rotation: 0,
      locked: true,
      props: { mount: 'floor', coolingKw: 10 } as EquipmentItem['props'],
    }
    const doc = docWithItems([...cabs, ac])
    const check = compute(doc).checks.find((item) => item.key === 'cooling-ratio')
    expect(check!.pass).toBe(false)
    expect(check!.issues?.[0]?.expect).toBe('≥ 1')
  })

  it('通道间距由行带反推：两排贴太近时告警', () => {
    const doc = createDefaultDoc()
    doc.items = [
      {
        id: 'R1',
        kind: 'row',
        axis: 'x',
        x: 1000,
        y: 1000,
        length: 3600,
        label: 'R1',
        angle: 0,
        locked: true,
      },
      {
        id: 'R2',
        kind: 'row',
        axis: 'x',
        x: 1000,
        y: 1000 + 1200 + 600,
        length: 3600,
        label: 'R2',
        angle: 0,
        locked: true,
      },
    ]
    const check = compute(doc).checks.find((item) => item.key === 'aisle')
    expect(check).toBeTruthy()
    expect(check!.pass).toBe(false)
    const pair = check!.issues?.find(
      (item) => item.elementIds.includes('R1') && item.elementIds.includes('R2'),
    )
    expect(pair?.actual).toBe('600mm')
  })
})

describe('逐轴吸附 · snapAxes', () => {
  const context: SnapContext = {
    outline: [
      { x: 0, y: 0 },
      { x: 8000, y: 0 },
      { x: 8000, y: 6000 },
      { x: 0, y: 6000 },
    ],
    rects: [{ rect: { x: 0, y: 0, w: 600, h: 1200 } }],
  }

  it('X 吸到对象右边线，Y 同时回退网格（两轴互相不牵制）', () => {
    const result = snapAxes(
      context,
      { x: 615, y: 703 },
      { enabled: true, radius: 50, gridStep: 100 },
    )
    expect(result.x.kind).toBe('edge-line')
    expect(result.x.value).toBe(600)
    expect(result.y.kind).toBe('grid')
    expect(result.y.value).toBe(700)
  })

  it('两轴分别命中不同目标：X 用 A 的中线、Y 用 B 的边线', () => {
    const two: SnapContext = {
      outline: [
        { x: 0, y: 0 },
        { x: 8000, y: 0 },
        { x: 8000, y: 6000 },
        { x: 0, y: 6000 },
      ],
      rects: [
        { rect: { x: 0, y: 0, w: 600, h: 1200 } },
        { rect: { x: 5000, y: 4000, w: 600, h: 1200 } },
      ],
    }
    const result = snapAxes(two, { x: 310, y: 4010 }, { enabled: true, radius: 20, gridStep: 100 })
    expect(result.x.kind).toBe('center-line')
    expect(result.x.value).toBe(300)
    expect(result.y.kind).toBe('edge-line')
    expect(result.y.value).toBe(4000)
  })

  it('关闭吸附时原样返回', () => {
    const result = snapAxes(
      context,
      { x: 123.4, y: 567.8 },
      { enabled: false, radius: 30, gridStep: 100 },
    )
    expect(result.point).toEqual({ x: 123.4, y: 567.8 })
    expect(result.x.snapped).toBe(false)
  })
})

describe('方向键微调 · nudgeItem', () => {
  it('矩形类整体平移', () => {
    const doc = docWithItems([cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 })])
    expect(nudgeItem(doc, 'A1', 10, -10)).toBe(true)
    const moved = doc.items[0] as { rect: Rect }
    expect(moved.rect).toMatchObject({ x: 1010, y: 990 })
  })

  it('走线架平移所有折点', () => {
    const doc = createDefaultDoc()
    doc.items = [
      {
        id: 'T1',
        kind: 'tray',
        points: [
          { x: 0, y: 0 },
          { x: 1000, y: 0 },
        ],
        width: 400,
        role: 'main',
        locked: true,
      },
    ]
    expect(nudgeItem(doc, 'T1', 50, 50)).toBe(true)
    const moved = doc.items[0] as { points: Array<{ x: number; y: number }> }
    expect(moved.points[0]).toEqual({ x: 50, y: 50 })
  })

  it('门窗不参与整体平移（随墙移动）', () => {
    const doc = docWithItems([], [door('D1', 900, 'out')])
    expect(nudgeItem(doc, 'D1', 10, 10)).toBe(false)
  })
})
