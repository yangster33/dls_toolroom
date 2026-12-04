import { describe, expect, it } from 'vitest'
import { createDefaultDoc, normalizeDoc } from '../model/doc'
import {
  DEFAULT_FLOOR_HEIGHT,
  computeBom,
  floorElevation,
  floorHeightOf,
  floorOf,
  pavingArea,
  pavingGeometry,
} from '../model/floor'
import { finishFloorStep } from '../model/finish'
import { compute } from '../engine/compute'
import { sceneToSvg } from '../export'
import type { FloorDoc, LayoutDoc } from '../model/types'
import type { Point } from '../types'

function docWithFloor(patch: Partial<FloorDoc> = {}): LayoutDoc {
  const doc = createDefaultDoc()
  const level = doc.levels[0]!
  level.floor = { ...floorOf(level), ...patch, panel: { ...floorOf(level).panel, ...patch.panel } }
  return doc
}

function square(x0: number, y0: number, x1: number, y1: number): Point[] {
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ]
}

function areaCut(id: string, ring: Point[]) {
  return { id, kind: 'none' as const, label: id, ring }
}

describe('静电地板 · 默认全铺与算料', () => {
  it('12×8 m 房间 600 板：整板/切割板/支架/横梁符合网格口径', () => {
    const doc = createDefaultDoc()
    const level = doc.levels[0]!
    const bom = computeBom(level, pavingGeometry(level))

    expect(bom.areaMm2).toBe(96_000_000)
    // 20 列 × 14 行，上下各一行半板 → 240 整板 + 40 切割板
    expect(bom.fullPanels).toBe(240)
    expect(bom.cutPanels).toBe(40)
    expect(bom.buyPanels).toBe(Math.ceil(240 * 1.05) + 40)
    expect(bom.stands).toBe(21 * 15)
    expect(bom.beamLengthMm).toBe(280 * 1200)
    expect(bom.edgeTrimMm).toBe(40_000)
    expect(bom.ventPanels).toBe(0)
  })

  it('门洞宽度从踢脚里扣掉', () => {
    const doc = createDefaultDoc()
    const level = doc.levels[0]!
    const bom = computeBom(level, pavingGeometry(level), { doorWidthMm: 1000 })
    expect(bom.edgeTrimMm).toBe(39_000)
  })

  it('跳过本步：算料全 0，标高回落层标高', () => {
    const doc = docWithFloor({ kind: 'none' })
    const level = doc.levels[0]!
    const bom = computeBom(level, pavingGeometry(level))
    expect(bom.areaMm2).toBe(0)
    expect(bom.buyPanels).toBe(0)
    expect(floorHeightOf(level)).toBe(0)
    expect(floorElevation(level)).toBe(level.elevation)
  })

  it('地板高度参与地板面标高', () => {
    const doc = docWithFloor({ height: 500 })
    const level = doc.levels[0]!
    expect(floorElevation(level)).toBe(level.elevation + 500)
  })
})

describe('静电地板 · 不铺区（裁到墙内 / 重叠合并）', () => {
  it('挖一块 2×2 m 不铺区：面积下降、板块减少、cutRings 记录', () => {
    const base = createDefaultDoc()
    const baseBom = computeBom(base.levels[0]!, pavingGeometry(base.levels[0]!))

    const doc = docWithFloor({ areas: [areaCut('不铺区1', square(2000, 2000, 4000, 4000))] })
    const level = doc.levels[0]!
    const geometry = pavingGeometry(level)
    const bom = computeBom(level, geometry)

    expect(geometry.cutRings).toHaveLength(1)
    expect(pavingArea(geometry)).toBe(96_000_000 - 4_000_000)
    expect(bom.fullPanels + bom.cutPanels).toBeLessThan(baseBom.fullPanels + baseBom.cutPanels)
    expect(bom.areaMm2).toBe(92_000_000)
  })

  it('不铺区画到墙外：只扣墙内那部分', () => {
    const doc = docWithFloor({ areas: [areaCut('不铺区1', square(11000, 7000, 13000, 9000))] })
    const level = doc.levels[0]!
    const geometry = pavingGeometry(level)
    expect(pavingArea(geometry)).toBe(96_000_000 - 1_000_000)
    const ring = geometry.cutRings[0]!
    expect(ring.every((point) => point.x <= 12000.5 && point.y <= 8000.5)).toBe(true)
    expect(ring.length).toBeGreaterThanOrEqual(3)
  })

  it('完全不沾墙内的不铺区不参与扣减', () => {
    const doc = docWithFloor({ areas: [areaCut('不铺区1', square(20000, 20000, 22000, 22000))] })
    const level = doc.levels[0]!
    const geometry = pavingGeometry(level)
    expect(pavingArea(geometry)).toBe(96_000_000)
    expect(geometry.cutRings).toHaveLength(0)
  })

  it('两个重叠不铺区默认合并，只扣一次并集', () => {
    const doc = docWithFloor({
      areas: [
        areaCut('不铺区1', square(2000, 2000, 4000, 4000)),
        areaCut('不铺区2', square(3000, 3000, 5000, 5000)),
      ],
    })
    const level = doc.levels[0]!
    // 两个 2×2 重叠 1×1 → 并集 7 m²
    expect(pavingArea(pavingGeometry(level))).toBe(96_000_000 - 7_000_000)
  })

  it('柱位扣板：面积下降并可能产生切割板', () => {
    const doc = createDefaultDoc()
    const level = doc.levels[0]!
    const bom = computeBom(level, pavingGeometry(level, [{ x: 3000, y: 3000, w: 600, h: 600 }]))
    expect(bom.areaMm2).toBe(96_000_000 - 360_000)
  })

  it('损耗率可调，采购数跟着变', () => {
    const doc = docWithFloor({ lossRate: 0.1 })
    const level = doc.levels[0]!
    const bom = computeBom(level, pavingGeometry(level))
    expect(bom.buyPanels).toBe(Math.ceil(240 * 1.1) + 40)
  })
})

describe('静电地板 · 手工铺板区', () => {
  it('只按所画区域铺装，不再全铺', () => {
    const doc = docWithFloor({ mode: 'manual', patches: [square(2000, 2000, 6000, 6000)] })
    const level = doc.levels[0]!
    const geometry = pavingGeometry(level)
    expect(pavingArea(geometry)).toBe(16_000_000)
    const bom = computeBom(level, geometry)
    expect(bom.fullPanels).toBeGreaterThan(0)
    expect(bom.areaMm2).toBe(16_000_000)
  })

  it('铺板区跨墙：自动裁到房间内', () => {
    const doc = docWithFloor({ mode: 'manual', patches: [square(10000, 6000, 14000, 9000)] })
    const level = doc.levels[0]!
    // 墙内部分 2×2 m
    expect(pavingArea(pavingGeometry(level))).toBe(4_000_000)
  })

  it('两个铺板区不连通：自动合并为多块', () => {
    const doc = docWithFloor({
      mode: 'manual',
      patches: [square(1000, 1000, 3000, 3000), square(8000, 5000, 10000, 7000)],
    })
    const level = doc.levels[0]!
    const geometry = pavingGeometry(level)
    expect(pavingArea(geometry)).toBe(8_000_000)
    expect(geometry.polygons.length).toBe(2)
  })

  it('手工铺板区里再挖不铺区仍然生效', () => {
    const doc = docWithFloor({
      mode: 'manual',
      patches: [square(2000, 2000, 6000, 6000)],
      areas: [areaCut('不铺区1', square(3000, 3000, 4000, 4000))],
    })
    const level = doc.levels[0]!
    expect(pavingArea(pavingGeometry(level))).toBe(15_000_000)
  })
})

describe('静电地板 · 完成判据', () => {
  it('架空地板高度 0 → blocker', () => {
    const result = finishFloorStep(docWithFloor({ height: 0 }))
    expect(result.blockers.some((item) => item.id.startsWith('floor-height-zero'))).toBe(true)
  })

  it('兼静压箱（通风率 > 0）高度 350 → blocker', () => {
    const result = finishFloorStep(docWithFloor({ ventRatio: 0.25, height: 350 }))
    expect(result.blockers.some((item) => item.id.startsWith('floor-vent-height'))).toBe(true)
  })

  it('只走线高度 200 → warning，不阻断', () => {
    const result = finishFloorStep(docWithFloor({ height: 200, ventRatio: 0 }))
    expect(result.blockers).toHaveLength(0)
    expect(result.warnings.some((item) => item.id.startsWith('floor-height-low'))).toBe(true)
  })

  it('跳过本步 → 无任何完成项', () => {
    const result = finishFloorStep(docWithFloor({ kind: 'none' }))
    expect(result.blockers).toHaveLength(0)
    expect(result.warnings).toHaveLength(0)
  })

  it('手工铺板区但没画区域 → warning', () => {
    const result = finishFloorStep(docWithFloor({ mode: 'manual', patches: [] }))
    expect(result.warnings.some((item) => item.id.startsWith('floor-manual-empty'))).toBe(true)
  })

  it('不铺区画到墙外不再报警（按墙内裁剪）', () => {
    const result = finishFloorStep(
      docWithFloor({ areas: [areaCut('不铺区1', square(11000, 7000, 13000, 9000))] }),
    )
    expect(result.warnings.some((item) => item.id.startsWith('floor-cut'))).toBe(false)
  })
})

describe('静电地板 · 导出', () => {
  it('导出 SVG 带地板图层与不铺区虚线', () => {
    const doc = docWithFloor({ areas: [areaCut('不铺区1', square(2000, 2000, 4000, 4000))] })
    const scene = compute(doc)
    const svg = sceneToSvg(scene, doc)
    expect(svg).toContain('id="layer-floor"')
    expect(svg).toContain('stroke-dasharray')
    expect(svg.indexOf('layer-floor')).toBeLessThan(svg.indexOf('layer-stairs'))
  })

  it('跳过本步时不导出地板图层', () => {
    const doc = docWithFloor({ kind: 'none' })
    const svg = sceneToSvg(compute(doc), doc)
    expect(svg).not.toContain('id="layer-floor"')
  })
})

describe('静电地板 · 迁移', () => {
  it('旧文档没有 floor 字段时补成全铺 350', () => {
    const legacy = createDefaultDoc() as unknown as Record<string, unknown>
    const levels = legacy.levels as Array<Record<string, unknown>>
    delete levels[0]!.floor
    const normalized = normalizeDoc(legacy as unknown as LayoutDoc)
    const floor = normalized.levels[0]!.floor
    expect(floor?.kind).toBe('raised')
    expect(floor?.mode).toBe('full')
    expect(floor?.height).toBe(DEFAULT_FLOOR_HEIGHT)
    expect(floor?.panel.w).toBe(600)
    expect(floor?.lossRate).toBeCloseTo(0.05)
    expect(floor?.patches).toEqual([])
  })

  it('非法字段被清洗成默认值', () => {
    const doc = docWithFloor({})
    const level = doc.levels[0]!
    level.floor = {
      ...level.floor!,
      height: -50,
      lossRate: 3,
      ventRatio: 9,
      patches: [[{ x: 0, y: 0 }]],
      areas: [{ id: 'bad', kind: 'none', label: '', ring: [{ x: 0, y: 0 }] }],
    }
    const normalized = normalizeDoc(doc)
    const floor = normalized.levels[0]!.floor!
    expect(floor.height).toBe(0)
    expect(floor.lossRate).toBe(0.5)
    expect(floor.ventRatio).toBe(1)
    expect(floor.areas).toHaveLength(0)
    expect(floor.patches).toHaveLength(0)
  })
})
