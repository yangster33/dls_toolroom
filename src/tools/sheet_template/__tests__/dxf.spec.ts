/**
 * DXF 特征快照（B0 基线）。
 *
 * B6 会把 `sheetToDxf` / `sheetToDxfMulti` 的两条几乎相同的写出循环合并成
 * 「dxfWriter + dxfStyle + 两个包装函数」，本文件锁住：
 *
 * - BLOCKS 里的线/文字记录（单图：图框块 + 图签块）；
 * - ENTITIES 里的两个块引用（业内惯例）；
 * - 批量模式每个图框独立图层 + 统一图签图层的命名；
 * - 字高倍率、cap-height 校准、viewState 过滤与空数组守卫。
 *
 * 归一化剔除句柄（5）、所有者（330）与 `$HANDSEED`，见 helpers/dxf.ts。
 */
import { describe, expect, it } from 'vitest'
import { createTemplate } from '../model/presets'
import type { SheetTemplate } from '../plot/types/model'
import { createDefaultViewState } from '../sheetView'
import { frameLayerFor, sheetToDxf, sheetToDxfMulti } from '../plot/dxf/sheetDxf'
import { countRecords, dxfBlocks, dxfRecords, dxfSections, textEntities } from './helpers/dxf'

function gbA2(): SheetTemplate {
  return createTemplate('gb', 'A2', 'landscape')
}

describe('DXF 特征 · 单图', () => {
  const dxf = sheetToDxf(gbA2())
  const sections = dxfSections(dxf)
  const blocks = dxfBlocks(sections.blocks)

  it('两个自建块的实体序列与块引用保持不变', () => {
    expect({
      frame: blocks['SHEET-FRAME-BLOCK'],
      title: blocks['SHEET-TITLE-BLOCK'],
      entities: sections.entities,
    }).toMatchSnapshot()
  })

  it('仍然只有两个块引用，且图层名固定', () => {
    const inserts = dxfRecords(sections.entities).filter((record) => record.type === 'INSERT')
    expect(inserts.map((record) => record.values['2'])).toEqual([
      'SHEET-FRAME-BLOCK',
      'SHEET-TITLE-BLOCK',
    ])
    const tables = sections.tables.join('\n')
    expect(tables).toContain('SHEET-FRAME')
    expect(tables).toContain('SHEET-TITLE')
    expect(tables).toContain('simhei.ttf')
  })

  it('图框块与图签块都含线与文字，且不含已下线的 SHEET-TEXT 图层', () => {
    const frameTypes = dxfRecords(blocks['SHEET-FRAME-BLOCK']!).map((record) => record.type)
    const titleTypes = dxfRecords(blocks['SHEET-TITLE-BLOCK']!).map((record) => record.type)
    expect(frameTypes).toContain('LINE')
    expect(titleTypes).toContain('TEXT')
    expect(sections.blocks.join('\n')).not.toContain('SHEET-TEXT\n')
  })

  it('同一输入两次导出逐字节一致（快照可用的前提）', () => {
    expect(sheetToDxf(gbA2())).toBe(sheetToDxf(gbA2()))
  })
})

describe('DXF 特征 · 字高与过滤', () => {
  it('cap-height 校准按 0.6875 缩放，textScale 线性生效', () => {
    const nominal = textEntities(
      dxfSections(sheetToDxf(gbA2(), { calibrateTextHeight: false })).blocks,
    )
    const calibrated = textEntities(
      dxfSections(sheetToDxf(gbA2(), { calibrateTextHeight: true })).blocks,
    )
    const scaled = textEntities(
      dxfSections(sheetToDxf(gbA2(), { textScale: 2, calibrateTextHeight: false })).blocks,
    )

    const pick = (list: typeof nominal, text: string) => list.find((item) => item.text === text)!

    expect(pick(nominal, 'DLS-RL-001').height).toBeCloseTo(5)
    expect(pick(calibrated, 'DLS-RL-001').height).toBeCloseTo(5 * 0.6875)
    expect(pick(scaled, 'DLS-RL-001').height).toBeCloseTo(10)
  })

  it('viewState 关闭「对中符号」后，图框块正好少四条线', () => {
    const layoutLines = dxfSections(sheetToDxf(gbA2())).blocks
    const viewState = createDefaultViewState()
    viewState.groups['symbol.centering'] = false
    const hidden = dxfSections(sheetToDxf(gbA2(), { viewState })).blocks

    expect(countRecords(layoutLines, 'LINE') - countRecords(hidden, 'LINE')).toBe(4)
  })
})

describe('DXF 特征 · 批量', () => {
  it('每个图幅一个图框图层，图签统一进 SHEET-TITLE', () => {
    const templates = [
      createTemplate('gb', 'A2', 'landscape'),
      createTemplate('gb', 'A3+1/2', 'portrait'),
    ]
    const sections = dxfSections(sheetToDxfMulti(templates, { gap: 20 }))
    const layerNames = dxfRecords(sections.tables)
      .filter((record) => record.type === 'LAYER')
      .map((record) => record.values['2'])

    expect(layerNames).toEqual(
      expect.arrayContaining(['SHEET-FRAME-A2-H', 'SHEET-FRAME-A3-1-2-H', 'SHEET-TITLE']),
    )
    expect(countRecords(sections.entities, 'INSERT')).toBe(0)
    expect(countRecords(sections.entities, 'LINE')).toBeGreaterThan(0)
    expect(countRecords(sections.entities, 'TEXT')).toBeGreaterThan(0)
  })

  it('多图幅图层名带幅面与方向', () => {
    expect(frameLayerFor(createTemplate('gb', 'A2', 'landscape'))).toBe('SHEET-FRAME-A2-H')
    expect(frameLayerFor(createTemplate('gb', 'A2', 'portrait'))).toBe('SHEET-FRAME-A2-V')
    expect(frameLayerFor(createTemplate('gb', 'A3+1/2', 'portrait'))).toBe('SHEET-FRAME-A3-1-2-H')
  })

  it('空数组抛出可读错误，避免产出空 DXF', () => {
    expect(() => sheetToDxfMulti([])).toThrow('至少选择一个图幅')
  })
})
