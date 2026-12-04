/**
 * 图签落位：统一缩放、内边距随 scale、valign 三分支。
 *
 * 锁住的是“预览 / DXF / 编辑器共用”的那组 mm 数字，像素尺寸交给 e2e。
 */
import { describe, expect, it } from 'vitest'
import { buildSheetLayout, type LayoutText, type SheetLayout, type SheetTemplate } from '../plot'

import { createTemplate } from '../model/presets'

function setValign(template: SheetTemplate, cellId: string, valign: 'top' | 'middle' | 'bottom') {
  const gridCell = template.titleBlock.grid?.cells.find((cell) => cell.id === cellId)
  if (gridCell) gridCell.valign = valign
  const absolute = template.titleBlock.cells.find((cell) => cell.id === cellId)
  if (absolute) absolute.valign = valign
}

function text(
  layout: SheetLayout,
  cellId: string,
  kind: 'label' | 'value',
): LayoutText | undefined {
  return layout.texts.find((item) => item.semanticId === `titleBlock.cell.${cellId}.${kind}`)
}

function texts(layout: SheetLayout, cellId: string, kind: 'label' | 'value'): LayoutText[] {
  return layout.texts.filter((item) =>
    item.semanticId?.startsWith(`titleBlock.cell.${cellId}.${kind}`),
  )
}

describe('图签统一等比缩放', () => {
  it('A5 竖版按 min(sx, sy) 等比缩小，不再只压扁 X', () => {
    const template = createTemplate('gb', 'A5', 'portrait')
    const layout = buildSheetLayout(template)
    const scale = layout.titleBlock.w / template.titleBlock.width

    expect(layout.titleBlock.w).toBeCloseTo(118, 3)
    expect(layout.titleBlock.h).toBeCloseTo(template.titleBlock.height * scale, 3)
    expect(layout.titleBlock.w / layout.titleBlock.h).toBeCloseTo(
      template.titleBlock.width / template.titleBlock.height,
      3,
    )
    // 右下角贴住图框
    expect(layout.titleBlock.x + layout.titleBlock.w).toBeCloseTo(
      layout.frame.x + layout.frame.w,
      3,
    )
    expect(layout.titleBlock.y + layout.titleBlock.h).toBeCloseTo(
      layout.frame.y + layout.frame.h,
      3,
    )
  })

  it('字号、内边距与换行宽度一起乘 scale', () => {
    const template = createTemplate('gb', 'A5', 'portrait')
    const layout = buildSheetLayout(template)
    const scale = layout.titleBlock.w / template.titleBlock.width
    const code = text(layout, 'code-value', 'value')!
    const bodyFont = template.styles.textStyles.body!.fontSize

    expect(bodyFont).toBe(2.5)
    expect(code.fontSize).toBeCloseTo(bodyFont * scale, 3)
    expect(code.fontSize).toBeLessThan(bodyFont)
  })

  it('A2 横版 scale=1，与旧输出一致', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    const layout = buildSheetLayout(template)
    expect(layout.titleBlock.w).toBeCloseTo(template.titleBlock.width, 6)
    expect(layout.titleBlock.h).toBeCloseTo(template.titleBlock.height, 6)
    expect(text(layout, 'code-value', 'value')!.fontSize).toBeCloseTo(5, 6)
  })
})

describe('单元格 valign', () => {
  it('只有 label：top / middle / bottom 分别贴顶、居中、贴底', () => {
    for (const valign of ['top', 'middle', 'bottom'] as const) {
      const template = createTemplate('gb', 'A2', 'landscape')
      setValign(template, 'chg-mark', valign)
      const layout = buildSheetLayout(template)
      const label = text(layout, 'chg-mark', 'label')!
      const tb = layout.titleBlock
      const expectedY =
        valign === 'top' ? tb.y + 1.5 : valign === 'bottom' ? tb.y + 7 - 1.5 : tb.y + 3.5
      expect(label.y).toBeCloseTo(expectedY, 6)
      expect(label.baseline).toBe(valign)
    }
  })

  it('label + value：label 固定顶部，valign 只移动值块', () => {
    const expectedValueY = {
      top: 7.5,
      middle: 11.75,
      bottom: 16,
    }
    for (const valign of ['top', 'middle', 'bottom'] as const) {
      const template = createTemplate('minimal', 'A2', 'landscape')
      setValign(template, 'm-no', valign)
      const layout = buildSheetLayout(template)
      const label = text(layout, 'm-no', 'label')!
      const value = text(layout, 'm-no', 'value')!
      const tb = layout.titleBlock

      expect(label.y).toBeCloseTo(tb.y + 1.5, 6)
      expect(label.baseline).toBe('top')
      expect(value.y).toBeCloseTo(tb.y + expectedValueY[valign], 6)
      expect(value.baseline).toBe('middle')
    }
  })

  it('只有 value：单行与多行都按块对齐', () => {
    const template = createTemplate('minimal', 'A2', 'landscape')
    const nameCell = template.titleBlock.grid?.cells.find((cell) => cell.id === 'm-name')!
    nameCell.text = '第一行\n第二行'
    setValign(template, 'm-name', 'top')
    let layout = buildSheetLayout(template)
    let lines = texts(layout, 'm-name', 'value')
    let tb = layout.titleBlock
    expect(lines.map((line) => line.y)).toEqual([tb.y + 5, tb.y + 5 + 8.4])

    setValign(template, 'm-name', 'bottom')
    layout = buildSheetLayout(template)
    lines = texts(layout, 'm-name', 'value')
    tb = layout.titleBlock
    expect(lines.map((line) => line.y)).toEqual([tb.y + 6.6, tb.y + 15])

    setValign(template, 'm-name', 'middle')
    layout = buildSheetLayout(template)
    lines = texts(layout, 'm-name', 'value')
    tb = layout.titleBlock
    expect(lines.map((line) => line.y)).toEqual([tb.y + 5.8, tb.y + 5.8 + 8.4])
  })
})
