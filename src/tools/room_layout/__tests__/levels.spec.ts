import { describe, expect, it } from 'vitest'
import { createDefaultDoc, normalizeDoc } from '../model/doc'
import { createLevel, nearestWallEdge, setLevelOutline } from '../model/levels'
import { finishRoomStep } from '../model/finish'
import { compute } from '../engine/compute'
import type { LayoutDoc } from '../model/types'

function legacyDoc(outline: Array<{ x: number; y: number }>): LayoutDoc {
  return {
    schema: 2,
    name: '旧方案',
    updatedAt: '2026-01-01T00:00:00.000Z',
    room: { outline },
    goals: { cabinetCount: 10, powerCount: 1, batteryCount: 1, acCount: 1, reservedRatio: 0 },
    rules: createDefaultDoc().rules,
    auto: { perRow: 0, powerSide: 'auto', batterySide: 'auto', seed: 1, autoAddRow: true },
    items: [
      {
        id: 'legacy-column',
        kind: 'column',
        rect: { x: 0, y: 0, w: 400, h: 400 },
        label: '柱',
        locked: true,
      },
    ],
  } as unknown as LayoutDoc
}

describe('第 1 步：楼层 / 楼梯 / 门窗', () => {
  it('默认文档是 schema 3、单层 L1，room.outline 与 levels[0] 同步', () => {
    const doc = createDefaultDoc()
    expect(doc.schema).toBe(3)
    expect(doc.levels).toHaveLength(1)
    expect(doc.levels[0]!.id).toBe('L1')
    expect(doc.activeLevelId).toBe('L1')
    expect(doc.room.outline).toEqual(doc.levels[0]!.outline)
    expect(doc.stairs).toEqual([])
    expect(doc.openings).toEqual([])
  })

  it('旧 schema 2 文档自动迁移出 L1，图元补 levelId', () => {
    const normalized = normalizeDoc(
      legacyDoc([
        { x: 0, y: 0 },
        { x: 9000, y: 0 },
        { x: 9000, y: 6000 },
        { x: 0, y: 6000 },
      ]),
    )
    expect(normalized.schema).toBe(3)
    expect(normalized.levels).toHaveLength(1)
    expect(normalized.levels[0]!.name).toBe('1F')
    expect(normalized.levels[0]!.outline).toEqual([
      { x: 0, y: 0 },
      { x: 9000, y: 0 },
      { x: 9000, y: 6000 },
      { x: 0, y: 6000 },
    ])
    expect(normalized.room.outline).toEqual(normalized.levels[0]!.outline)
    expect(normalized.items[0]!.levelId).toBe('L1')
  })

  it('新增第二层后 compute 按 activeLevelId 切换面积与包围盒', () => {
    const doc = createDefaultDoc()
    const second = createLevel(doc)
    second.outline = [
      { x: 0, y: 0 },
      { x: 6000, y: 0 },
      { x: 6000, y: 4000 },
      { x: 0, y: 4000 },
    ]
    doc.levels.push(second)
    doc.activeLevelId = second.id

    const scene = compute(doc)
    expect(scene.levels.map((level) => level.name)).toEqual(['1F', '2F'])
    expect(scene.activeLevelId).toBe(second.id)
    expect(scene.area).toBe(24_000_000)
    expect(scene.bbox.width).toBe(6480)
    expect(scene.levels[1]!.area).toBe(24_000_000)

    doc.activeLevelId = 'L1'
    const first = compute(doc)
    expect(first.activeLevelId).toBe('L1')
    expect(first.area).toBe(96_000_000)
  })

  it('楼层 id 重复、activeLevelId 非法、item.levelId 非法都会兜底', () => {
    const doc = createDefaultDoc()
    doc.levels.push({
      ...doc.levels[0]!,
      id: 'L1',
      name: '2F',
      elevation: 4000,
    })
    doc.activeLevelId = 'L404'
    doc.items.push({
      id: 'bad-level-column',
      kind: 'column',
      rect: { x: 1000, y: 1000, w: 400, h: 400 },
      label: '柱',
      levelId: 'L404',
      locked: true,
    })

    const normalized = normalizeDoc(doc)
    expect(normalized.levels.map((level) => level.id)).toEqual(['L1', 'L1-2'])
    expect(normalized.activeLevelId).toBe('L1')
    expect(normalized.items[0]!.levelId).toBe('L1')
  })

  it('楼梯指向缺失楼层是 error，单层楼梯只是 warning', () => {
    const doc = createDefaultDoc()
    doc.stairs.push({
      id: 'stair-bad',
      kind: 'stair',
      levelId: 'L1',
      rect: { x: 3000, y: 3000, w: 2400, h: 2400 },
      fromLevelId: 'L1',
      toLevelId: 'L9',
      direction: 'up',
      width: 1200,
      label: '楼梯1',
      locked: true,
    })

    const scene = compute(doc)
    expect(
      scene.issues.some(
        (issue) => issue.id === 'stair-level-missing-stair-bad' && issue.severity === 'error',
      ),
    ).toBe(true)
    expect(scene.issues.some((issue) => issue.id === 'stair-single-level')).toBe(true)

    doc.stairs[0]!.toLevelId = 'L1'
    const second = compute(doc)
    expect(second.issues.some((issue) => issue.id === 'stair-same-level-stair-bad')).toBe(true)
    expect(
      second.issues.some(
        (issue) => issue.severity === 'error' && issue.id.startsWith('stair-level-missing'),
      ),
    ).toBe(false)
  })

  it('门窗贴墙时无警告，移开后有 off-wall 警告', () => {
    const doc = createDefaultDoc()
    const edge = nearestWallEdge(doc.levels[0]!.outline, { x: 6000, y: 100 })
    expect(edge).not.toBeNull()
    expect(edge!.point).toEqual({ x: 6000, y: 0 })

    doc.openings.push({
      id: 'door-1',
      kind: 'opening',
      levelId: 'L1',
      openingKind: 'door-single',
      point: edge!.point,
      angle: edge!.angle,
      width: 900,
      wallEdgeIndex: edge!.index,
      label: '门1',
      locked: true,
    })
    const onWall = compute(doc)
    expect(onWall.issues.some((issue) => issue.id === 'opening-off-wall-door-1')).toBe(false)
    expect(onWall.issues.some((issue) => issue.id === 'room-no-opening')).toBe(false)
    expect(onWall.openings).toHaveLength(1)

    doc.openings[0]!.point = { x: 6000, y: 4000 }
    const moved = compute(doc)
    expect(moved.issues.some((issue) => issue.id === 'opening-off-wall-door-1')).toBe(true)
  })

  it('finishRoomStep：没有门窗是 warning，自交是 blocker', () => {
    const doc = createDefaultDoc()
    const ok = finishRoomStep(doc)
    expect(ok.blockers).toHaveLength(0)
    expect(ok.warnings.some((issue) => issue.id.startsWith('level-no-opening'))).toBe(true)

    setLevelOutline(doc, [
      { x: 0, y: 0 },
      { x: 1000, y: 1000 },
      { x: 1000, y: 0 },
      { x: 0, y: 1000 },
    ])
    const bad = finishRoomStep(doc)
    expect(bad.blockers.some((issue) => issue.id.startsWith('level-self-intersect'))).toBe(true)
  })

  it('预留字段：楼板洞默认空数组，轴网只落字段不参与计算', () => {
    const doc = createDefaultDoc()
    const normalized = normalizeDoc({
      ...doc,
      axisGrid: { spacingX: 6000, spacingY: 6000 },
    })
    expect(normalized.levels[0]!.voids).toEqual([])
    expect(normalized.axisGrid?.spacingX).toBe(6000)
    expect(normalized.axisGrid?.spacingY).toBe(6000)
    expect(compute(normalized).issues.some((issue) => issue.id.includes('axis'))).toBe(false)
  })

  it('setLevelOutline 改哪层就同步到 room.outline 别名', () => {
    const doc = createDefaultDoc()
    const second = createLevel(doc)
    doc.levels.push(second)
    setLevelOutline(
      doc,
      [
        { x: 0, y: 0 },
        { x: 3000, y: 0 },
        { x: 3000, y: 3000 },
        { x: 0, y: 3000 },
      ],
      second.id,
    )
    expect(doc.levels[1]!.outline).toHaveLength(4)
    expect(doc.room.outline).toEqual(doc.levels[0]!.outline)
    expect(doc.room.outline).not.toEqual(doc.levels[1]!.outline)
  })
})
