import { describe, expect, it } from 'vitest'
import { createDefaultDoc } from '../model/doc'
import { setLevelOutline } from '../model/levels'
import { compute } from '../engine/compute'
import type { RowItem } from '../model/types'
import { equipmentPolygon, pointInPolygon, polygonsOverlap } from '../model/geom'
import { sceneToSvg } from '../export'

function addRow(doc: ReturnType<typeof createDefaultDoc>, angle: number): RowItem {
  const row: RowItem = {
    id: 'man-row-test',
    kind: 'row',
    axis: 'x',
    x: 3000,
    y: 3000,
    length: 2400,
    label: 'R',
    angle,
    locked: true,
  }
  doc.items.push(row)
  return row
}

describe('斜向行带与异形走线', () => {
  it('30° 行带的槽位和机柜都旋转，且互不重叠', () => {
    const doc = createDefaultDoc()
    addRow(doc, 30)
    const scene = compute(doc)
    const row = scene.rows.find((item) => item.id === 'man-row-test')
    expect(row?.angle).toBe(30)
    expect(row?.slots.length).toBeGreaterThanOrEqual(4)
    const first = row!.slots[0]!
    const second = row!.slots[1]!
    expect(second.center.x).toBeGreaterThan(first.center.x)
    expect(second.center.y).toBeGreaterThan(first.center.y)

    const cabinets = scene.equipment.filter((item) => item.rowId === 'man-row-test')
    expect(cabinets.length).toBeGreaterThan(0)
    expect(cabinets.every((item) => item.rotation === 30)).toBe(true)
    for (let index = 0; index < cabinets.length; index += 1) {
      for (let other = index + 1; other < cabinets.length; other += 1) {
        expect(
          polygonsOverlap(
            equipmentPolygon(cabinets[index]!),
            equipmentPolygon(cabinets[other]!),
          ),
        ).toBe(false)
      }
    }
    expect(sceneToSvg(scene, doc)).toContain('rotate(30')
  })

  it('90° 行带沿 Y 方向切槽', () => {
    const doc = createDefaultDoc()
    addRow(doc, 90)
    const scene = compute(doc)
    const row = scene.rows.find((item) => item.id === 'man-row-test')!
    expect(row.slots.length).toBeGreaterThanOrEqual(4)
    const first = row.slots[0]!
    const second = row.slots[1]!
    expect(Math.abs(second.center.x - first.center.x)).toBeLessThan(1)
    expect(second.center.y).toBeGreaterThan(first.center.y)
  })

  it('L 形房间的自动走线架全部在轮廓内，且主干存在', () => {
    const doc = createDefaultDoc()
    setLevelOutline(doc, [
      { x: 0, y: 0 },
      { x: 8000, y: 0 },
      { x: 8000, y: 4000 },
      { x: 4000, y: 4000 },
      { x: 4000, y: 8000 },
      { x: 0, y: 8000 },
    ])
    const scene = compute(doc)
    expect(scene.trays.length).toBeGreaterThan(0)
    for (const tray of scene.trays) {
      for (const point of tray.points) {
        expect(pointInPolygon(point, doc.room.outline)).toBe(true)
      }
    }
    expect(scene.checks.find((check) => check.key === 'tray-outside')?.pass).toBe(true)
    expect(scene.checks.find((check) => check.key === 'tray-main')?.pass).toBe(true)
  })

  it('凹口另一侧的机柜列也能绕回馈线窗', () => {
    const doc = createDefaultDoc()
    setLevelOutline(doc, [
      { x: 0, y: 0 },
      { x: 8000, y: 0 },
      { x: 8000, y: 4000 },
      { x: 4000, y: 4000 },
      { x: 4000, y: 8000 },
      { x: 0, y: 8000 },
    ])
    doc.items.push({
      id: 'man-row-lower',
      kind: 'row',
      axis: 'x',
      x: 1200,
      y: 5200,
      length: 1800,
      label: 'L',
      angle: 0,
      locked: true,
    })
    const scene = compute(doc)
    const branch = scene.trays.find(
      (tray) => tray.role === 'branch' && tray.rowId === 'man-row-lower',
    )
    expect(branch).toBeDefined()
    const main = scene.trays.find(
      (tray) => tray.role === 'main' && tray.points.some((point) => point.y > 4500),
    )
    expect(main).toBeDefined()
    for (const tray of scene.trays) {
      for (const point of tray.points) {
        expect(pointInPolygon(point, doc.room.outline)).toBe(true)
      }
    }
    expect(scene.checks.find((check) => check.key === 'tray-outside')?.pass).toBe(true)
  })

  it('斜向行带的分支沿行带方向走', () => {
    const doc = createDefaultDoc()
    addRow(doc, 30)
    const scene = compute(doc)
    const branch = scene.trays.find(
      (tray) => tray.role === 'branch' && tray.rowId === 'man-row-test',
    )
    expect(branch).toBeDefined()
    const [start, end] = branch!.points
    expect(start && end).toBeTruthy()
    const dx = end!.x - start!.x
    const dy = end!.y - start!.y
    const length = Math.hypot(dx, dy)
    expect(length).toBeGreaterThan(1000)
    expect(dx / length).toBeCloseTo(Math.cos(Math.PI / 6), 2)
    expect(dy / length).toBeCloseTo(Math.sin(Math.PI / 6), 2)
  })
})
