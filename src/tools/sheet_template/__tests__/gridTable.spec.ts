/**
 * 图签编辑器的文字叠层：逐条复用 buildSheetLayout，轨道不再被 22px 夹断。
 *
 * jsdom 没有真实布局，所以这里只锁 SVG 属性 / 网格模板；像素对照交给 e2e。
 */
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import TitleBlockGridEditor from '../TitleBlockGridEditor.vue'
import { buildSheetLayout, type LayoutText } from '../plot'

import { createTemplate } from '../model/presets'

function textAnchor(anchor: LayoutText['anchor']): string {
  return anchor === 'left' ? 'start' : anchor === 'right' ? 'end' : 'middle'
}

function baseline(baseline: LayoutText['baseline']): string {
  if (baseline === 'top') return 'text-before-edge'
  if (baseline === 'bottom') return 'text-after-edge'
  return 'middle'
}

function mountEditor(template = createTemplate('gb', 'A2', 'landscape')) {
  return {
    template,
    layout: buildSheetLayout(template),
    wrapper: mount(TitleBlockGridEditor, {
      props: { template, selectedCellId: null },
    }),
  }
}

describe('图签编辑器 · 文字叠层', () => {
  it('SVG 的 viewBox 与每条 text 都来自 buildSheetLayout', () => {
    const { layout, wrapper } = mountEditor()
    const svg = wrapper.get('.grid-text-layer')
    const tb = layout.titleBlock
    expect(svg.attributes('viewBox')).toBe(`${tb.x} ${tb.y} ${tb.w} ${tb.h}`)

    const expected = layout.texts.filter((text) => Boolean(text.cellId))
    const nodes = wrapper.findAll('.grid-text-layer text')
    expect(nodes).toHaveLength(expected.length)

    expected.forEach((run, index) => {
      const node = nodes[index]!
      expect(node.attributes('data-cell-id')).toBe(run.cellId)
      expect(node.attributes('data-group')).toBe(run.group)
      expect(Number(node.attributes('x'))).toBeCloseTo(run.x, 6)
      expect(Number(node.attributes('y'))).toBeCloseTo(run.y, 6)
      expect(Number(node.attributes('font-size'))).toBeCloseTo(run.fontSize, 6)
      expect(node.attributes('text-anchor')).toBe(textAnchor(run.anchor))
      expect(node.attributes('dominant-baseline')).toBe(baseline(run.baseline))
      expect(node.element.textContent?.trim()).toBe(run.text)
    })
  })

  it('轨道严格等于 size × px/mm，不再夹到 22px', () => {
    const { template, wrapper } = mountEditor()
    const style = wrapper.get('.grid-table').attributes('style') ?? ''
    const columns = (/grid-template-columns:\s*([^;]+)/.exec(style)?.[1] ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
    const rows = (/grid-template-rows:\s*([^;]+)/.exec(style)?.[1] ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
    const grid = template.titleBlock.grid!

    expect(columns.map((value) => Number.parseFloat(value))).toEqual([
      30,
      ...grid.columns.map((column) => column.size * 4),
    ])
    expect(rows.map((value) => Number.parseFloat(value))).toEqual([
      26,
      ...grid.rows.map((row) => row.size * 4),
    ])
    expect(columns).toContain('8px')
    expect(columns).not.toContain('22px')
  })

  it('拖动列宽让轨道和偏离 titleBlock.width 时，viewBox 仍按轨道和缩放', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    const column = template.titleBlock.grid!.columns[0]!
    column.size += 10
    const layout = buildSheetLayout(template)
    const designWidth = template.titleBlock.grid!.columns.reduce((sum, item) => sum + item.size, 0)
    const { wrapper } = mountEditor(template)
    const viewBox = wrapper.get('.grid-text-layer').attributes('viewBox')!.split(/\s+/).map(Number)
    const scale = layout.titleBlock.w / template.titleBlock.width

    expect(viewBox[0]).toBeCloseTo(layout.titleBlock.x, 6)
    expect(viewBox[1]).toBeCloseTo(layout.titleBlock.y, 6)
    expect(viewBox[2]).toBeCloseTo(designWidth * scale, 6)
    expect(viewBox[3]).toBeCloseTo(56 * scale, 6)
  })

  it('A5 叠层仍按设计宽高铺满，viewBox 用缩放后的图签矩形', () => {
    const { template, layout, wrapper } = mountEditor(createTemplate('gb', 'A5', 'portrait'))
    const svg = wrapper.get('.grid-text-layer')
    const tb = layout.titleBlock
    expect(svg.attributes('viewBox')).toBe(`${tb.x} ${tb.y} ${tb.w} ${tb.h}`)

    const style = svg.attributes('style') ?? ''
    expect(style).toContain('width: 720px')
    expect(style).toContain('height: 224px')

    const run = layout.texts.find((text) => text.semanticId === 'titleBlock.cell.code-value.value')!
    const node = wrapper
      .findAll('.grid-text-layer text')
      .find(
        (item) =>
          item.attributes('data-cell-id') === 'code-value' &&
          item.attributes('data-group') === 'titleBlock.value',
      )!
    expect(Number(node.attributes('font-size'))).toBeCloseTo(run.fontSize, 6)
    expect(run.fontSize).toBeLessThan(5)
    expect(template.titleBlock.width * 4).toBe(720)
  })
})
