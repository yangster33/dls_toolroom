import { describe, expect, it } from 'vitest'
import { createDefaultDoc, cloneDoc } from '../model/doc'
import { setLevelOutline } from '../model/levels'
import { compute } from '../engine/compute'
import { mergeScenes } from '../engine/view'
import { generatedThrough } from '../model/stage'
import { diffScene } from '../model/diff'
import { optimizeAuto } from '../engine/optimizer'
import { polygonSelfIntersects, rectInsidePolygon, rectsOverlap } from '../model/geom'
import type { LayoutDoc } from '../model/types'

function pinFirstCabinet(doc: LayoutDoc): { id: string; rect: { x: number; y: number; w: number; h: number } } {
  const scene = compute(doc)
  const cabinet = scene.equipment.find((item) => item.kind === 'cabinet')
  if (!cabinet) throw new Error('no cabinet')
  const id = 'man-cab-1'
  doc.items.push({
    id,
    kind: 'cabinet',
    rect: { ...cabinet.rect },
    label: 'M-01',
    rowId: cabinet.rowId,
    locked: true,
  })
  return { id, rect: cabinet.rect }
}

describe('交互式机房布局引擎', () => {
  it('默认文档生成行带、机柜、配套、走线架与线缆', () => {
    const scene = compute(createDefaultDoc())
    expect(scene.metrics.cabinetCount).toBeGreaterThan(0)
    expect(scene.rows.length).toBeGreaterThan(0)
    expect(scene.equipment.some((item) => item.kind === 'power')).toBe(true)
    expect(scene.equipment.some((item) => item.kind === 'battery')).toBe(true)
    expect(scene.equipment.some((item) => item.kind === 'ac')).toBe(true)
    expect(scene.trays.length).toBeGreaterThan(0)
    expect(scene.cables.length).toBe(scene.metrics.cabinetCount)
    expect(scene.metrics.supportCounts).toEqual({
      power: 5,
      battery: 4,
      ac: 4,
      'ac-outdoor': 0,
      generator: 0,
      'ground-bar': 0,
    })
    expect(scene.issues.filter((issue) => issue.severity === 'error')).toHaveLength(0)
  })

  it('任意多边形房间内设备不越界、不重叠', () => {
    const doc = createDefaultDoc()
    setLevelOutline(doc, [
      { x: 0, y: 0 },
      { x: 12000, y: 0 },
      { x: 12000, y: 5000 },
      { x: 9000, y: 8000 },
      { x: 0, y: 8000 },
    ])
    doc.goals.cabinetCount = 10
    expect(polygonSelfIntersects(doc.room.outline)).toBe(false)
    const scene = compute(doc)
    for (const item of scene.equipment) {
      expect(rectInsidePolygon(item.rect, scene.outline)).toBe(true)
    }
    for (let index = 0; index < scene.equipment.length; index += 1) {
      for (let other = index + 1; other < scene.equipment.length; other += 1) {
        expect(rectsOverlap(scene.equipment[index]!.rect, scene.equipment[other]!.rect)).toBe(false)
      }
    }
  })

  it('手工柜进入自动行带不会把行带截短', () => {
    const doc = createDefaultDoc()
    const before = compute(doc)
    pinFirstCabinet(doc)
    const after = compute(doc)
    expect(after.rows.map((row) => row.slots.length)).toEqual(
      before.rows.map((row) => row.slots.length),
    )
    expect(after.metrics.cabinetCount).toBe(before.metrics.cabinetCount)
    expect(after.metrics.cabinetCount).toBe(after.metrics.targetCabinets)
  })

  it('锁定机柜在目标数变化后位置不变', () => {
    const doc = createDefaultDoc()
    const pinned = pinFirstCabinet(doc)
    const before = compute(doc)
    expect(before.equipment.find((item) => item.id === pinned.id)?.rect).toEqual(pinned.rect)

    doc.goals.cabinetCount = 32
    const after = compute(doc)
    expect(after.equipment.find((item) => item.id === pinned.id)?.rect).toEqual(pinned.rect)
    expect(after.metrics.cabinetCount).toBeGreaterThanOrEqual(before.metrics.cabinetCount)
  })

  it('中间插入锁定柜后自动柜顺移且数量达标', () => {
    const doc = createDefaultDoc()
    doc.goals.cabinetCount = 10
    doc.goals.reservedRatio = 0
    doc.auto.perRow = 5
    const first = compute(doc)
    const row = first.rows.find((item) => item.slots.length >= 5)
    expect(row).toBeDefined()
    const slot = row!.slots[2]!
    doc.items.push({
      id: 'man-cab-insert',
      kind: 'cabinet',
      rect: { ...slot.rect },
      label: 'M-03',
      rowId: row!.id,
      locked: true,
    })
    const next = compute(doc)
    expect(next.metrics.cabinetCount).toBe(10)
    expect(next.equipment.find((item) => item.id === 'man-cab-insert')?.rect).toEqual(slot.rect)
    const ids = new Set(next.equipment.map((item) => item.id))
    expect(ids.size).toBe(next.equipment.length)
  })

  it('自交轮廓不抛异常，返回可定位的 issue', () => {
    const doc = createDefaultDoc()
    setLevelOutline(doc, [
      { x: 0, y: 0 },
      { x: 12000, y: 8000 },
      { x: 12000, y: 0 },
      { x: 0, y: 8000 },
    ])
    expect(polygonSelfIntersects(doc.room.outline)).toBe(true)
    const scene = compute(doc)
    expect(scene.issues.some((issue) => issue.id === 'room-self-intersect')).toBe(true)
  })

  it('手工柜越界时保留并继续生成下游', () => {
    const doc = createDefaultDoc()
    doc.items.push({
      id: 'man-outside',
      kind: 'cabinet',
      rect: { x: 20000, y: 20000, w: 600, h: 1200 },
      label: 'M-X',
      locked: true,
    })
    const scene = compute(doc)
    expect(scene.equipment.some((item) => item.id === 'man-outside')).toBe(true)
    expect(scene.issues.some((issue) => issue.id.startsWith('cab-out-'))).toBe(true)
    expect(scene.trays.length).toBeGreaterThan(0)
    expect(scene.cables.length).toBeGreaterThan(0)
  })

  it('删除自动柜后“手动空位”禁布不会被补回', () => {
    const doc = createDefaultDoc()
    const before = compute(doc)
    const cabinet = before.equipment.find((item) => item.kind === 'cabinet')!
    doc.items.push({
      id: 'man-hole',
      kind: 'keepout',
      rect: { ...cabinet.rect },
      label: '手动空位',
      locked: true,
    })
    const after = compute(doc)
    const refilled = after.equipment.some(
      (item) =>
        item.kind === 'cabinet' &&
        item.rect.x === cabinet.rect.x &&
        item.rect.y === cabinet.rect.y,
    )
    expect(refilled).toBe(false)
    // 墙厚改为向外生长后净空变大，自动补足可在别处补到目标数，因此只校验原位置不被补回
    expect(after.metrics.cabinetCount).toBe(before.metrics.cabinetCount)
  })

  it('手动生成只显示已生成到阶段的自动项', () => {
    const doc = createDefaultDoc()
    const generated = compute(doc)
    const draft = compute(doc)

    const roomOnly = mergeScenes(doc, generated, draft, generatedThrough('room'))
    expect(roomOnly.rows).toHaveLength(0)
    expect(roomOnly.equipment).toHaveLength(0)

    // 第 3 步（配套）在行带之前：生成到 support 时只有配套，没有行带/机柜
    const supportOnly = mergeScenes(doc, generated, draft, generatedThrough('support'))
    expect(supportOnly.rows).toHaveLength(0)
    expect(supportOnly.equipment.some((item) => item.kind !== 'cabinet')).toBe(true)
    expect(supportOnly.equipment.some((item) => item.kind === 'cabinet')).toBe(false)

    const rowsOnly = mergeScenes(doc, generated, draft, generatedThrough('rows'))
    expect(rowsOnly.rows.length).toBeGreaterThan(0)
    expect(rowsOnly.equipment.filter((item) => item.kind === 'cabinet')).toHaveLength(0)

    const cabinets = mergeScenes(doc, generated, draft, generatedThrough('cabinets'))
    expect(cabinets.metrics.cabinetCount).toBe(22)
    expect(cabinets.metrics.targetCabinets).toBe(22)
  })

  it('手动模式下改房间不会移动已生成的自动行带', () => {
    const doc = createDefaultDoc()
    const generated = compute(doc)
    const draftDoc = cloneDoc(doc)
    setLevelOutline(draftDoc, [
      { x: 0, y: 0 },
      { x: 9000, y: 0 },
      { x: 9000, y: 7000 },
      { x: 0, y: 7000 },
    ])
    const draft = compute(draftDoc)
    const merged = mergeScenes(draftDoc, generated, draft, 6)
    expect(merged.outline).toEqual(draftDoc.room.outline)
    expect(merged.rows.map((row) => [row.x, row.y, row.length])).toEqual(
      generated.rows.map((row) => [row.x, row.y, row.length]),
    )
  })

  it('手动项覆盖同位置的自动项', () => {
    const doc = createDefaultDoc()
    const generated = compute(doc)
    const cabinet = generated.equipment.find((item) => item.kind === 'cabinet')!
    const pinned = cloneDoc(doc)
    pinned.items.push({
      id: 'man-merge',
      kind: 'cabinet',
      rect: { ...cabinet.rect },
      label: 'M-99',
      rowId: cabinet.rowId,
      locked: true,
    })
    const draft = compute(pinned)
    const merged = mergeScenes(pinned, generated, draft, generatedThrough('cabinets'))
    expect(merged.equipment.some((item) => item.id === 'man-merge')).toBe(true)
    const overlapping = merged.equipment.filter(
      (item) =>
        item.kind === 'cabinet' &&
        item.rect.x === cabinet.rect.x &&
        item.rect.y === cabinet.rect.y,
    )
    expect(overlapping).toHaveLength(1)
  })

  it('scene diff 能识别新增与删除', () => {
    const doc = createDefaultDoc()
    const before = compute(doc)
    const pinned = pinFirstCabinet(doc)
    const after = compute(doc)
    const diff = diffScene(before, after)
    expect(diff.added).toContain(pinned.id)
  })

  it('优化未锁定项不移动手工柜', () => {
    const doc = createDefaultDoc()
    const pinned = pinFirstCabinet(doc)
    const result = optimizeAuto(doc)
    expect(result.after).toBeLessThanOrEqual(result.before)
    const scene = compute(result.doc)
    expect(scene.equipment.find((item) => item.id === pinned.id)?.rect).toEqual(pinned.rect)
  })
})
