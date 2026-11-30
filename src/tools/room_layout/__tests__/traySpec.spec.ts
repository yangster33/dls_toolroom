/**
 * 第 5 步 P0：走线架分层字段的读时默认与归一化。
 */
import { describe, expect, it } from 'vitest'
import { createDefaultDoc, normalizeDoc } from '../model/doc'
import {
  TRAY_DEFAULT_FILL_RATIO,
  TRAY_DEFAULT_HEIGHT,
  TRAY_DEFAULT_MEDIUM,
  TRAY_DEFAULT_TIER,
  floorSurfaceOf,
  tierElevationOf,
  trayAabbOf,
  trayClearanceOf,
  trayElevationOf,
  traySpecOf,
  trayTopClearanceOf,
} from '../model/traySpec'
import type { LayoutDoc, TrayItem } from '../model/types'

function tray(patch: Partial<TrayItem> = {}): TrayItem {
  return {
    id: 'tray-1',
    kind: 'tray',
    points: [
      { x: 1000, y: 1000 },
      { x: 3000, y: 1000 },
    ],
    width: 400,
    role: 'main',
    locked: true,
    ...patch,
  }
}

describe('traySpecOf 默认值', () => {
  it('老 tray（无新字段）补默认，kind 从 role 推导', () => {
    expect(traySpecOf({ role: 'main' })).toEqual({
      tier: TRAY_DEFAULT_TIER,
      medium: TRAY_DEFAULT_MEDIUM,
      elevation: 2400,
      height: TRAY_DEFAULT_HEIGHT,
      kind: 'main',
      supportSpacing: 1500,
      fillRatio: TRAY_DEFAULT_FILL_RATIO,
    })
    expect(traySpecOf({ role: 'branch' }).kind).toBe('branch')
  })

  it('显式字段保留，kindType 可表达 fiber-trough / riser', () => {
    const spec = traySpecOf({
      role: 'main',
      tier: 1,
      medium: 'power',
      elevation: 2600,
      kindType: 'riser',
      fromLevelId: 'L1',
      toLevelId: 'L2',
      supportSpacing: 1200,
      fillRatio: 0.6,
      groundBar: '40×4',
    })
    expect(spec).toMatchObject({
      tier: 1,
      medium: 'power',
      elevation: 2600,
      kind: 'riser',
      fromLevelId: 'L1',
      toLevelId: 'L2',
      supportSpacing: 1200,
      fillRatio: 0.6,
      groundBar: '40×4',
    })
  })

  it('越界夹取与非法枚举回落', () => {
    const spec = traySpecOf({
      role: 'main',
      tier: 99,
      medium: 'bad' as never,
      elevation: 99999,
      kindType: 'bad' as never,
      supportSpacing: 1,
      fillRatio: 5,
    })
    expect(spec.tier).toBe(8)
    expect(spec.medium).toBe('mixed')
    expect(spec.elevation).toBe(6000)
    expect(spec.kind).toBe('main')
    expect(spec.supportSpacing).toBe(300)
    expect(spec.fillRatio).toBe(1)
  })

  it('规则默认 elevation / fillRatio 可注入', () => {
    const spec = traySpecOf({ role: 'main' }, { elevation: 2500, fillRatio: 0.5 })
    expect(spec.elevation).toBe(2500)
    expect(spec.fillRatio).toBe(0.5)
  })
})

describe('标高与净空', () => {
  it('地板面标高 = 楼层标高 + 地板高；跳过地板时等于楼层标高', () => {
    const doc = createDefaultDoc()
    const level = doc.levels[0]!
    expect(floorSurfaceOf(level)).toBe(level.elevation + 350)
    level.floor = { ...level.floor!, kind: 'none' }
    expect(floorSurfaceOf(level)).toBe(level.elevation)
  })

  it('绝对标高 = 地板面 + 相对 elevation', () => {
    const level = createDefaultDoc().levels[0]!
    expect(trayElevationOf(level, tray({ elevation: 2600 }))).toBe(level.elevation + 350 + 2600)
  })

  it('梁下净空 = 层高 − 地板高 −（相对标高 + 桥架高度），不用 width', () => {
    const level = createDefaultDoc().levels[0]! // height 4000, floor 350
    const item = tray({ elevation: 2400, width: 400, height: 100 })
    expect(trayClearanceOf(level, item)).toBe(4000 - 350 - (2400 + 100))
    // 宽度变化不影响净空（修掉的口径错误）：构造带 width 的旧对象，按签名收窄传入
    const withDifferentWidth = { ...item, width: 800 }
    expect(
      trayClearanceOf(level, withDifferentWidth as Parameters<typeof trayClearanceOf>[1]),
    ).toBe(trayClearanceOf(level, item))
    // 提高走线架 → 净空变小
    expect(trayClearanceOf(level, { ...item, elevation: 3000 })).toBe(4000 - 350 - (3000 + 100))
    // 越界高度夹取到 150
    expect(trayClearanceOf(level, { ...item, height: 999 })).toBe(4000 - 350 - (2400 + 150))
  })

  it('tierElevationOf 按 tier × gap 抬升（用户拍板 300）', () => {
    const level = createDefaultDoc().levels[0]!
    expect(tierElevationOf(level, 0, 2400, 300)).toBe(level.elevation + 350 + 2400)
    expect(tierElevationOf(level, 1, 2400, 300)).toBe(level.elevation + 350 + 2400 + 300)
    expect(tierElevationOf(level, 2, 2400, 300)).toBe(level.elevation + 350 + 2400 + 600)
  })

  it('顶部净距 = 梁下净空 − tier 抬升', () => {
    const level = createDefaultDoc().levels[0]!
    const item = tray({ elevation: 2400, height: 100, tier: 1 })
    const clear = trayClearanceOf(level, item)
    expect(trayTopClearanceOf(level, item, 300)).toBe(clear - 300)
  })
})

describe('归一化保真', () => {
  it('旧文档无新字段时不写回默认值', () => {
    const doc = createDefaultDoc()
    doc.items.push(tray())
    const normalized = normalizeDoc(doc)
    const item = normalized.items.find((entry) => entry.id === 'tray-1') as TrayItem
    expect(item).not.toHaveProperty('tier')
    expect(item).not.toHaveProperty('medium')
    expect(item).not.toHaveProperty('elevation')
    expect(item).not.toHaveProperty('kindType')
  })

  it('显式字段落库，kindType 等价 role 推导时不写冗余字段', () => {
    const doc: LayoutDoc = createDefaultDoc()
    doc.items.push(
      tray({ tier: 1, medium: 'fiber', elevation: 2500, kindType: 'riser', fillRatio: 0.6 }),
      tray({ id: 'tray-2', kindType: 'main' }),
    )
    const normalized = normalizeDoc(doc)
    const first = normalized.items.find((entry) => entry.id === 'tray-1') as TrayItem
    const second = normalized.items.find((entry) => entry.id === 'tray-2') as TrayItem
    expect(first.tier).toBe(1)
    expect(first.medium).toBe('fiber')
    expect(first.elevation).toBe(2500)
    expect(first.kindType).toBe('riser')
    expect(first.fillRatio).toBe(0.6)
    expect(second).not.toHaveProperty('kindType')
  })

  it('竖井起止层落库', () => {
    const doc = createDefaultDoc()
    doc.items.push(tray({ kindType: 'riser', fromLevelId: 'L1', toLevelId: 'L2' }))
    const item = normalizeDoc(doc).items.find((entry) => entry.id === 'tray-1') as TrayItem
    expect(item.fromLevelId).toBe('L1')
    expect(item.toLevelId).toBe('L2')
  })
})

describe('trayAabbOf', () => {
  it('折线外接框', () => {
    expect(
      trayAabbOf([
        { x: 3000, y: 1000 },
        { x: 1000, y: 2500 },
      ]),
    ).toEqual({ x: 1000, y: 1000, w: 2000, h: 1500 })
  })
})
