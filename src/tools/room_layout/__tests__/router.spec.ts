/**
 * 第 5 步 P1：馈线窗接入路由 + 手工/自动走线架的分层规格贯穿。
 */
import { describe, expect, it } from 'vitest'
import { compute } from '../engine/compute'
import { feederPointOf, buildTrays } from '../engine/trays'
import { createDefaultDoc } from '../model/doc'
import { buildRoom } from '../engine/room'
import type { LayoutDoc, OpeningItem, TrayItem } from '../model/types'

function feederWindow(levelId = 'L1', point = { x: 200, y: 200 }): OpeningItem {
  return {
    id: 'feeder-1',
    kind: 'opening',
    levelId,
    openingKind: 'feeder-window',
    point,
    angle: 0,
    width: 300,
    label: '馈线窗',
    locked: true,
  }
}

function tray(patch: Partial<TrayItem> = {}): TrayItem {
  return {
    id: 'man-tray-1',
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

describe('feederPointOf', () => {
  it('没有馈线窗 → null', () => {
    expect(feederPointOf(createDefaultDoc())).toBeNull()
  })

  it('取当前层的第一个馈线窗点位', () => {
    const doc = createDefaultDoc()
    doc.openings.push(
      feederWindow('L2', { x: 9000, y: 9000 }),
      feederWindow('L1', { x: 300, y: 500 }),
      feederWindow('L1', { x: 700, y: 700 }),
    )
    expect(feederPointOf(doc)).toEqual({ x: 300, y: 500 })
  })

  it('切层后取另一层的窗', () => {
    const doc = createDefaultDoc()
    doc.levels.push({ ...doc.levels[0]!, id: 'L2', name: '2F' })
    doc.openings.push(
      feederWindow('L1', { x: 300, y: 500 }),
      feederWindow('L2', { x: 8000, y: 1000 }),
    )
    doc.activeLevelId = 'L2'
    expect(feederPointOf(doc)).toEqual({ x: 8000, y: 1000 })
  })
})

describe('buildTrays 分层规格贯穿', () => {
  it('手工 tray 的分层字段带进 scene', () => {
    const doc = createDefaultDoc()
    doc.items.push(
      tray({
        tier: 1,
        medium: 'fiber',
        elevation: 2600,
        kindType: 'fiber-trough',
        supportSpacing: 1200,
      }),
    )
    const built = buildTrays(doc, buildRoom(doc), [], [])
    const item = built.trays.find((entry) => entry.id === 'man-tray-1')!
    expect(item.tier).toBe(1)
    expect(item.medium).toBe('fiber')
    expect(item.elevation).toBe(2600)
    expect(item.kindType).toBe('fiber-trough')
    expect(item.supportSpacing).toBe(1200)
  })

  it('auto tray 也带规格默认（从 rules 取 elevation / fillRatio）', () => {
    const doc = createDefaultDoc()
    doc.rules.trayElevation = 2800
    doc.rules.trayFillRatio = 0.5
    doc.items.push({
      id: 'man-row',
      kind: 'row',
      axis: 'x',
      x: 3000,
      y: 3000,
      length: 2400,
      label: 'R',
      locked: true,
    })
    const scene = compute(doc)
    const auto = scene.trays.find((entry) => entry.origin === 'auto')!
    expect(auto).toBeDefined()
    expect(auto.elevation).toBe(2800)
    expect(auto.fillRatio).toBe(0.5)
    expect(auto.tier).toBe(0)
    expect(auto.medium).toBe('mixed')
  })
})

describe('compute 端到端', () => {
  it('有馈线窗时不再报 tray-feeder-fallback warning', () => {
    const plain = createDefaultDoc()
    const plainIssues = compute(plain).issues.map((issue) => issue.id)
    expect(plainIssues).toContain('tray-feeder-fallback')

    const withWindow: LayoutDoc = createDefaultDoc()
    withWindow.openings.push(feederWindow())
    const withIssues = compute(withWindow).issues.map((issue) => issue.id)
    expect(withIssues).not.toContain('tray-feeder-fallback')
  })
})
