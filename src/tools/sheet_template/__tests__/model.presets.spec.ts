/**
 * 预设特征快照（B0 基线）。
 *
 * 目的：B3 会把 `gb/simple/minimal` 三份字面量重编码成「默认值工厂 + 数据」，
 * 本文件锁住重编码前后的几何、文字与字高，任何一格坐标/ID/样式漂移都必须显式改快照。
 *
 * 不锁：`description` 之类文案由 e2e 与文档负责。
 */
import { describe, expect, it } from 'vitest'
import { createDefaultDocument, createTemplate, matchTemplateKind } from '../model/presets'
import type { Orientation, PaperSize, SheetTemplate } from '../model/types/model'
import type { TemplatePresetKind } from '../model/presets'

interface PresetCase {
  kind: TemplatePresetKind
  size: PaperSize
  orientation: Orientation
}

const CASES: PresetCase[] = [
  { kind: 'gb', size: 'A2', orientation: 'landscape' },
  { kind: 'simple', size: 'A2', orientation: 'landscape' },
  { kind: 'minimal', size: 'A2', orientation: 'landscape' },
]

function round(value: number): number {
  const rounded = Math.round(value * 1000) / 1000
  return Object.is(rounded, -0) ? 0 : rounded
}

/** 只取与排版有关的字段，避免把注释/描述文案锁进快照。 */
function presetShape(template: SheetTemplate) {
  const grid = template.titleBlock.grid
  return {
    id: template.id,
    name: template.name,
    paper: {
      size: template.paper.size,
      orientation: template.paper.orientation,
      width: template.paper.width,
      height: template.paper.height,
    },
    margins: template.margins,
    frame: template.frame,
    bindingEdge: template.bindingEdge,
    titleBlock: {
      width: template.titleBlock.width,
      height: template.titleBlock.height,
      position: template.titleBlock.position,
      layoutMode: template.titleBlock.layoutMode,
      columns: grid?.columns.map((track) => round(track.size)) ?? [],
      rows: grid?.rows.map((track) => round(track.size)) ?? [],
      cells:
        grid?.cells.map((cell) => ({
          id: cell.id,
          row: cell.row,
          col: cell.col,
          rowSpan: cell.rowSpan,
          colSpan: cell.colSpan,
          label: cell.label ?? null,
          text: cell.text ?? null,
          textStyle: cell.textStyle ?? null,
          align: cell.align ?? null,
          valign: cell.valign ?? null,
          labelAlign: cell.labelAlign ?? null,
          valueAlign: cell.valueAlign ?? null,
          border: cell.border ?? null,
          showLabel: cell.showLabel ?? null,
          fontFamily: cell.fontFamily ?? null,
          fontSize: cell.fontSize ?? null,
          bold: cell.bold ?? null,
        })) ?? [],
    },
    styles: {
      fontFamily: template.styles.fontFamily,
      textStyles: template.styles.textStyles,
    },
    theme: template.theme,
  }
}

describe('预设特征 · 几何与样式', () => {
  it('三预设 × 关键图幅的图签结构保持不变', () => {
    const snapshot = CASES.map((preset) => ({
      case: `${preset.kind}/${preset.size}/${preset.orientation}`,
      shape: presetShape(createTemplate(preset.kind, preset.size, preset.orientation)),
    }))
    expect(snapshot).toMatchSnapshot()
  })

  it('加长幅面在任何输入方向下都落成横版', () => {
    for (const kind of ['gb', 'simple', 'minimal'] as const) {
      const template = createTemplate(kind, 'A3+1', 'portrait')
      expect(template.paper.orientation).toBe('landscape')
      expect(template.paper.width).toBe(840)
      expect(template.paper.height).toBe(297)
    }
  })

  it('图签尺寸与单元格不随图幅变化（只有纸张/边距跟着变）', () => {
    const a2 = createTemplate('gb', 'A2', 'landscape')
    const a5 = createTemplate('gb', 'A5', 'portrait')

    expect(a5.titleBlock.width).toBe(a2.titleBlock.width)
    expect(a5.titleBlock.height).toBe(a2.titleBlock.height)
    expect(a5.titleBlock.cells).toEqual(a2.titleBlock.cells)
    // A4/A5 其余边距 5mm，装订边 25mm
    expect(a5.margins).toEqual({ binding: 25, top: 5, right: 5, bottom: 5, left: 25 })
    expect(a2.margins).toEqual({ binding: 25, top: 10, right: 10, bottom: 10, left: 25 })
  })

  it('matchTemplateKind 对三个原样预设仍返回各自 kind', () => {
    for (const kind of ['gb', 'simple', 'minimal'] as const) {
      const template = createTemplate(kind, 'A2', 'landscape')
      expect(matchTemplateKind(template)).toBe(kind)
    }
  })

  it('改一格文字或字体后判为 custom（预设识别口径不变）', () => {
    const byText = createTemplate('gb', 'A2', 'landscape')
    byText.titleBlock.grid!.cells[0]!.text = '自定义'
    expect(matchTemplateKind(byText)).toBe('custom')

    const byFont = createTemplate('gb', 'A2', 'landscape')
    byFont.styles.fontFamily = 'SimSun, serif'
    expect(matchTemplateKind(byFont)).toBe('custom')
  })

  it('默认文档仍是 schemaVersion 2 + gb 预设', () => {
    const doc = createDefaultDocument('gb')
    expect(doc.schemaVersion).toBe(2)
    expect(doc.template.titleBlock.layoutMode).toBe('grid')
    expect(matchTemplateKind(doc.template)).toBe('gb')
  })
})
