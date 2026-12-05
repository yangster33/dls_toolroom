/**
 * SheetPage 契约：结构、坐标系、contentArea 向量与几个不变量。
 *
 * 向量值来自 plan §5.3（A3 / A4 / A3+1/2 横版，默认 25mm 装订边 + 10/5mm 其它边，
 * 图签 180×56 贴右下）。
 */
import { describe, expect, it } from 'vitest'
import { createTemplate } from '../../model/presets'
import { SHEET_PAGE_VERSION, contentAreaOf, toSheetPage } from '../contract'
import type { LayoutRect } from '../types/layout'
import type { Orientation, PaperSize } from '../types/model'

const BAKED = '2026-11-23T00:00:00.000Z'

function bake(size: PaperSize, orientation: Orientation = 'landscape') {
  return toSheetPage(createTemplate('gb', size, orientation), { bakedAt: BAKED })
}

const widths = (rect: LayoutRect) => [rect.x, rect.y, rect.w, rect.h]

function overlaps(a: LayoutRect, b: LayoutRect): boolean {
  const left = Math.max(a.x, b.x)
  const right = Math.min(a.x + a.w, b.x + b.w)
  const top = Math.max(a.y, b.y)
  const bottom = Math.min(a.y + a.h, b.y + b.h)
  return right - left > 0.01 && bottom - top > 0.01
}

describe('SheetPage · 结构', () => {
  it('格式 / 版本 / 坐标系恒定', () => {
    const page = bake('A3')
    expect(page.format).toBe('dls.sheet-page')
    expect(page.version).toBe(SHEET_PAGE_VERSION)
    expect(page.unit).toBe('mm')
    expect(page.axes).toBe('y-down')
    expect(page.provenance).toMatchObject({
      tool: 'sheet_template',
      templateVersion: 2,
      bakedAt: BAKED,
    })
    expect(page.provenance.templateId).toBeTruthy()
    expect(Object.keys(page.entities).sort()).toEqual(['cells', 'lines', 'rects', 'texts'])
    expect(page.entities.lines.length).toBeGreaterThan(0)
    expect(page.entities.texts.length).toBeGreaterThan(0)
    expect(page.entities.cells.length).toBeGreaterThan(0)
  })

  it('world / scale 缺省不出现，显式传入才写入', () => {
    expect('world' in bake('A3')).toBe(false)
    expect('scale' in bake('A3')).toBe(false)

    const scaled = toSheetPage(createTemplate('gb', 'A3', 'landscape'), {
      bakedAt: BAKED,
      scale: 50,
      world: { unit: 'm', axes: 'y-up', crs: { epsg: 4547 } },
    })
    expect(scaled.scale).toBe(50)
    expect(scaled.world).toEqual({ unit: 'm', axes: 'y-up', crs: { epsg: 4547 } })
  })

  it('可 JSON 往返，且不残留 undefined', () => {
    const page = bake('A2')
    const roundTrip = JSON.parse(JSON.stringify(page))
    expect(roundTrip).toEqual(page)

    const stack: unknown[] = [page]
    while (stack.length) {
      const value = stack.pop()
      if (value === undefined) throw new Error('SheetPage 含 undefined')
      if (Array.isArray(value)) stack.push(...value)
      else if (value && typeof value === 'object') stack.push(...Object.values(value))
    }
  })

  it('同一 bakedAt 两次烘焙深相等，且不修改模板', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    const before = JSON.stringify(template)
    expect(toSheetPage(template, { bakedAt: BAKED })).toEqual(
      toSheetPage(template, { bakedAt: BAKED }),
    )
    expect(JSON.stringify(template)).toBe(before)
  })
})

describe('SheetPage · contentArea 向量', () => {
  it('A3 横：扣除贴底图签的整条底带', () => {
    const page = bake('A3')
    expect(widths(page.paper)).toEqual([0, 0, 420, 297])
    expect(widths(page.frame)).toEqual([25, 10, 385, 277])
    expect(widths(page.titleBlock)).toEqual([230, 231, 180, 56])
    expect(widths(page.contentArea)).toEqual([25, 10, 385, 221])
    expect(widths(page.contentBounds)).toEqual([25, 10, 385, 277])
  })

  it('A4 横：边距 5 / 装订边 25', () => {
    const page = bake('A4')
    expect(widths(page.frame)).toEqual([25, 5, 267, 200])
    expect(widths(page.titleBlock)).toEqual([112, 149, 180, 56])
    expect(widths(page.contentArea)).toEqual([25, 5, 267, 144])
  })

  it('A3+1/2 横：加长幅面仍按底带扣', () => {
    const page = bake('A3+1/2')
    expect(widths(page.paper)).toEqual([0, 0, 630, 297])
    expect(widths(page.frame)).toEqual([25, 10, 595, 277])
    expect(widths(page.contentArea)).toEqual([25, 10, 595, 221])
  })

  it('三条不变量：⊆ frame、与图签不相交、宽高为正', () => {
    for (const size of ['A3', 'A4', 'A5', 'A2', 'A3+1', 'A3+1/2'] as const) {
      for (const orientation of ['landscape', 'portrait'] as const) {
        const page = bake(size, orientation)
        const { frame, contentArea, titleBlock } = page
        expect(contentArea.x).toBeGreaterThanOrEqual(frame.x - 0.01)
        expect(contentArea.y).toBeGreaterThanOrEqual(frame.y - 0.01)
        expect(contentArea.x + contentArea.w).toBeLessThanOrEqual(frame.x + frame.w + 0.01)
        expect(contentArea.y + contentArea.h).toBeLessThanOrEqual(frame.y + frame.h + 0.01)
        expect(contentArea.w).toBeGreaterThan(0)
        expect(contentArea.h).toBeGreaterThan(0)
        expect(overlaps(contentArea, titleBlock)).toBe(false)
      }
    }
  })

  it('贴上边扣顶带；图签悬浮 / 占角时退回整框', () => {
    const frame = { x: 0, y: 0, w: 400, h: 300 }

    expect(contentAreaOf(frame, { x: 200, y: 0, w: 180, h: 40 })).toEqual({
      x: 0,
      y: 40,
      w: 400,
      h: 260,
    })

    // 右下角图签 → 底带
    expect(contentAreaOf(frame, { x: 200, y: 260, w: 180, h: 40 })).toEqual({
      x: 0,
      y: 0,
      w: 400,
      h: 260,
    })

    // 悬浮在图框中间：不缩减
    expect(contentAreaOf(frame, { x: 100, y: 120, w: 180, h: 40 })).toEqual(frame)

    // 占角（贴右下但不是带）：仍按下边判定 → 底带，属保守优先
    expect(contentAreaOf(frame, { x: 220, y: 260, w: 180, h: 40 }).h).toBe(260)

    // 退化：图签铺满整框高度 → 退回整框，避免 0 面积
    expect(contentAreaOf(frame, { x: 0, y: 0, w: 180, h: 300 })).toEqual(frame)
  })
})
