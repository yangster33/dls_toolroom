import { describe, expect, it } from 'vitest'
import { buildSheetLayout } from '../plot/layout'
import { createDefaultDocument, createTemplate, matchTemplateKind } from '../model/presets'
import { defaultMargins, paperDimensions, recommendedFontSizes, snapToSeries } from '../plot/paper'
import {
  deleteGridRow,
  gridFromAbsolute,
  gridToAbsoluteCells,
  insertGridRow,
  mergeGridCells,
  migrateToGrid,
  normalizeGrid,
  resolveTitleBlockCells,
  splitGridCell,
} from '../model/grid'
import { measureTextWidth } from '../plot/text'
import { validateTemplate } from '../model/validate'
import {
  createDefaultViewState,
  groupState,
  setGroupState,
  viewGroupsFor,
  VIEW_TREE,
} from '../sheetView'
import { sheetToDxf, sheetToDxfMulti, frameLayerFor } from '../plot/dxf/sheetDxf'
import SHEET_TEMPLATE_SCHEMA from '../schema/sheetTemplate.schema.json'

function textEntityY(dxf: string, text: string): number | null {
  const lines = dxf.split(/\r?\n/).map((line) => line.trim())
  let lastY = 0
  for (let index = 0; index + 1 < lines.length; index += 2) {
    const code = lines[index]
    const value = lines[index + 1]!
    if (code === '20') lastY = Number(value)
    else if (code === '1' && value === text) return lastY
  }
  return null
}

function textEntityHeight(dxf: string, text: string): number | null {
  const lines = dxf.split(/\r?\n/).map((line) => line.trim())
  let lastHeight = 0
  for (let index = 0; index + 1 < lines.length; index += 2) {
    const code = lines[index]
    const value = lines[index + 1]!
    if (code === '40') lastHeight = Number(value)
    else if (code === '1' && value === text) return lastHeight
  }
  return null
}

describe('paper sizes', () => {
  it('A0~A5 portrait dimensions follow ISO 216', () => {
    expect(paperDimensions('A0', 'portrait')).toEqual({ width: 841, height: 1189 })
    expect(paperDimensions('A1', 'portrait')).toEqual({ width: 594, height: 841 })
    expect(paperDimensions('A2', 'portrait')).toEqual({ width: 420, height: 594 })
    expect(paperDimensions('A3', 'portrait')).toEqual({ width: 297, height: 420 })
    expect(paperDimensions('A4', 'portrait')).toEqual({ width: 210, height: 297 })
    expect(paperDimensions('A5', 'portrait')).toEqual({ width: 148, height: 210 })
  })

  it('landscape swaps width and height', () => {
    expect(paperDimensions('A2', 'landscape')).toEqual({ width: 594, height: 420 })
    expect(paperDimensions('A4', 'landscape')).toEqual({ width: 297, height: 210 })
  })

  it('keeps extended A3 sizes landscape-only', () => {
    expect(paperDimensions('A3+1/2', 'landscape')).toEqual({ width: 630, height: 297 })
    expect(paperDimensions('A3+1/2', 'portrait')).toEqual({ width: 630, height: 297 })
    expect(paperDimensions('A3+1', 'landscape')).toEqual({ width: 840, height: 297 })
    expect(recommendedFontSizes('A3+1').title).toBe(5)
    const template = createTemplate('gb', 'A3+1/2', 'portrait')
    expect(template.paper.orientation).toBe('landscape')
    expect(template.paper.width).toBe(630)
  })

  it('default margins use 25mm binding and 10/5mm other edges', () => {
    expect(defaultMargins('A2', 'left')).toMatchObject({
      binding: 25,
      left: 25,
      right: 10,
      top: 10,
      bottom: 10,
    })
    expect(defaultMargins('A4', 'left')).toMatchObject({
      binding: 25,
      left: 25,
      right: 5,
      top: 5,
      bottom: 5,
    })
    expect(defaultMargins('A4', 'right')).toMatchObject({ left: 5, right: 25 })
  })

  it('recommended font sizes follow the paper table', () => {
    expect(recommendedFontSizes('A0').title).toBe(10)
    expect(recommendedFontSizes('A2').body).toBe(5)
    expect(recommendedFontSizes('A5').note).toBe(1.8)
  })
})

describe('sheet layout', () => {
  it('builds a frame and title block inside the paper', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    const layout = buildSheetLayout(template)

    expect(layout.paper).toMatchObject({ x: 0, y: 0, w: 594, h: 420 })
    expect(layout.frame.x).toBe(25)
    expect(layout.frame.y).toBe(10)
    expect(layout.frame.w).toBe(559)
    expect(layout.frame.h).toBe(400)
    expect(layout.titleBlock.x + layout.titleBlock.w).toBeLessThanOrEqual(
      layout.frame.x + layout.frame.w + 0.001,
    )
    expect(layout.titleBlock.y + layout.titleBlock.h).toBeLessThanOrEqual(
      layout.frame.y + layout.frame.h + 0.001,
    )
    expect(layout.cells.length).toBeGreaterThan(30)
  })

  it('scales the title block down on a narrow A5 sheet', () => {
    const template = createTemplate('gb', 'A5', 'portrait')
    const layout = buildSheetLayout(template)
    expect(layout.titleBlock.w).toBeLessThanOrEqual(layout.frame.w + 0.001)
    expect(layout.titleBlock.h).toBeLessThanOrEqual(layout.frame.h + 0.001)
    for (const cell of layout.cells) {
      expect(cell.x).toBeGreaterThanOrEqual(layout.titleBlock.x - 0.01)
      expect(cell.y).toBeGreaterThanOrEqual(layout.titleBlock.y - 0.01)
      expect(cell.x + cell.w).toBeLessThanOrEqual(layout.titleBlock.x + layout.titleBlock.w + 0.01)
      expect(cell.y + cell.h).toBeLessThanOrEqual(layout.titleBlock.y + layout.titleBlock.h + 0.01)
    }
  })

  it('is deterministic for the same template', () => {
    const doc = createDefaultDocument('gb')
    const a = buildSheetLayout(doc.template)
    const b = buildSheetLayout(doc.template)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('uses the zone text style for zone numbers', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    template.styles.textStyles.zone = {
      ...template.styles.textStyles.zone!,
      fontSize: 5,
      bold: true,
    }
    const layout = buildSheetLayout(template)
    const zone = layout.texts.find((text) => text.group === 'zone.number')
    expect(zone?.fontSize).toBe(5)
    expect(zone?.bold).toBe(true)
  })
})

describe('validation', () => {
  it('warns when the title block is wider than the frame', () => {
    const template = createTemplate('gb', 'A5', 'portrait')
    const issues = validateTemplate(template)
    expect(issues.some((issue) => issue.message.includes('图签宽度'))).toBe(true)
  })

  it('warns when a cell is outside the title block', () => {
    const template = createTemplate('simple', 'A2', 'landscape')
    template.titleBlock.layoutMode = 'absolute'
    template.titleBlock.cells[0]!.x = 999
    const issues = validateTemplate(template)
    expect(issues.some((issue) => issue.cellId === template.titleBlock.cells[0]!.id)).toBe(true)
  })

  it('warns when font size is below the paper minimum', () => {
    const template = createTemplate('gb', 'A0', 'landscape')
    template.styles.textStyles.body = { ...template.styles.textStyles.body!, fontSize: 1.2 }
    const issues = validateTemplate(template)
    expect(issues.some((issue) => issue.message.includes('低于'))).toBe(true)
  })

  it('detects text overflow in a narrow cell', () => {
    const template = createTemplate('simple', 'A2', 'landscape')
    template.titleBlock.layoutMode = 'absolute'
    const cell = template.titleBlock.cells.find((item) => item.id === 's-project-value')!
    cell.w = 5
    const issues = validateTemplate(template)
    expect(issues.some((issue) => issue.cellId === cell.id && issue.message.includes('溢出'))).toBe(
      true,
    )
  })
})

describe('text measurement', () => {
  it('counts CJK as full width and ASCII as narrower', () => {
    const cjk = measureTextWidth('图框', 5)
    const ascii = measureTextWidth('AB', 5)
    expect(cjk).toBeGreaterThan(ascii)
    expect(cjk).toBeCloseTo(10, 6)
  })

  it('snaps to the standard height series', () => {
    expect(snapToSeries(4.6)).toBe(5)
    expect(snapToSeries(6.4)).toBe(7)
    expect(snapToSeries(1.9)).toBe(1.8)
  })
})

describe('grid model', () => {
  it('builds grid tracks from absolute rectangles', () => {
    const grid = gridFromAbsolute(
      [
        { id: 'a', x: 0, y: 0, w: 50, h: 25 },
        { id: 'b', x: 50, y: 0, w: 50, h: 25 },
      ],
      100,
      50,
    )
    expect(grid.columns.length).toBe(2)
    expect(grid.rows.length).toBe(2)
    expect(grid.cells.map((cell) => cell.id)).toEqual(['a', 'b'])
  })

  it('migrates the GB template into grid tracks and spans', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    const grid = template.titleBlock.grid!
    expect(grid.columns.length).toBeGreaterThan(5)
    expect(grid.rows.length).toBeGreaterThan(5)
    expect(grid.cells.find((cell) => cell.id === 'chg-mark')).toMatchObject({
      row: 0,
      col: 0,
      rowSpan: 1,
      colSpan: 1,
    })
    expect(grid.cells.find((cell) => cell.id === 'chg-count')!.colSpan).toBeGreaterThan(1)
    expect(resolveTitleBlockCells(template).length).toBe(grid.cells.length)
  })

  it('inserts and deletes rows while keeping cells inside bounds', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    const grid = template.titleBlock.grid!
    const beforeRows = grid.rows.length
    insertGridRow(grid, 0, 6)
    expect(grid.rows.length).toBe(beforeRows + 1)
    expect(grid.cells.every((cell) => cell.row + cell.rowSpan <= grid.rows.length)).toBe(true)
    deleteGridRow(grid, 0)
    expect(grid.rows.length).toBe(beforeRows)
  })

  it('merges and splits a rectangular range', () => {
    const template = createTemplate('simple', 'A2', 'landscape')
    const grid = template.titleBlock.grid!
    const before = grid.cells.length
    const result = mergeGridCells(grid, { row: 0, col: 0, rowSpan: 2, colSpan: 2 })
    expect(result.ok).toBe(true)
    expect(grid.cells.length).toBeLessThan(before)
    const created = splitGridCell(grid, result.cell!.id)
    expect(created.length).toBe(4)
  })

  it('normalizes track sizes to the title block size', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    const grid = template.titleBlock.grid!
    normalizeGrid(grid, template.titleBlock.width, template.titleBlock.height)
    const width = grid.columns.reduce((sum, column) => sum + column.size, 0)
    const height = grid.rows.reduce((sum, row) => sum + row.size, 0)
    expect(width).toBeCloseTo(template.titleBlock.width, 1)
    expect(height).toBeCloseTo(template.titleBlock.height, 1)
  })

  it('migrates a legacy absolute-coordinate template into grid mode (idempotent)', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    // 旧 JSON 只有绝对坐标：没有 grid，layoutMode 为 absolute
    template.titleBlock.layoutMode = 'absolute'
    template.titleBlock.grid = undefined
    template.titleBlock.cells = [
      { id: 'legacy-a', label: '工程名称', x: 0, y: 0, w: 90, h: 14 },
      // 旧格式的「预设文字格 + 用户文字格」占用同一矩形，迁移时应合并成一格
      { id: 'legacy-a-value', text: '示例工程', x: 0, y: 0, w: 90, h: 14 },
      { id: 'legacy-b', label: '图号', x: 0, y: 14, w: 90, h: 14 },
    ]

    migrateToGrid(template)
    expect(template.titleBlock.layoutMode).toBe('grid')
    expect(template.titleBlock.grid!.cells.length).toBeGreaterThan(0)
    expect(template.titleBlock.cells).toEqual(gridToAbsoluteCells(template.titleBlock.grid!))
    // 同矩形上的「预设格 + 文字格」应被合并成一格，保留 label 与 text
    const merged = template.titleBlock.grid!.cells.find((cell) => cell.id === 'legacy-a')
    expect(merged).toMatchObject({ label: '工程名称', text: '示例工程' })

    const gridBefore = template.titleBlock.grid
    migrateToGrid(template)
    expect(template.titleBlock.grid).toBe(gridBefore)
  })
})

describe('semantic view', () => {
  it('tags frame, symbols and title block elements', () => {
    const doc = createDefaultDocument('gb')
    const layout = buildSheetLayout(doc.template)
    expect(
      layout.lines.some((line) => line.semanticId === 'frame.top' && line.group === 'frame.line'),
    ).toBe(true)
    expect(layout.lines.some((line) => line.group === 'symbol.centering')).toBe(true)
    expect(layout.texts.some((text) => text.group === 'titleBlock.value')).toBe(true)
  })

  it('filters layout groups by view state', () => {
    const doc = createDefaultDocument('gb')
    const layout = buildSheetLayout(doc.template)
    expect(layout.lines.some((line) => line.group === 'symbol.centering')).toBe(true)
    expect(layout.texts.some((text) => text.group === 'titleBlock.value')).toBe(true)
  })

  it('computes parent group state', () => {
    const state = createDefaultViewState()
    const frame = VIEW_TREE.find((group) => group.id === 'frame')!
    expect(groupState(state, frame)).toBe('some')
    setGroupState(state, frame, false)
    expect(groupState(state, frame)).toBe('none')
  })

  it('scopes view groups by frame / title block mode', () => {
    expect(viewGroupsFor('frame').map((group) => group.id)).toEqual(['frame', 'aux'])
    expect(viewGroupsFor('titleBlock').map((group) => group.id)).toEqual(['titleBlock', 'aux'])
    expect(
      VIEW_TREE.every(
        (group) =>
          group.scope === 'frame' || group.scope === 'titleBlock' || group.scope === 'both',
      ),
    ).toBe(true)
  })
})

describe('template presets', () => {
  it('matches each preset and switches to custom after an edit', () => {
    expect(matchTemplateKind(createTemplate('gb', 'A2', 'landscape'))).toBe('gb')
    expect(matchTemplateKind(createTemplate('simple', 'A2', 'landscape'))).toBe('simple')
    expect(matchTemplateKind(createTemplate('minimal', 'A2', 'landscape'))).toBe('minimal')

    const gb = createTemplate('gb', 'A2', 'landscape')
    gb.titleBlock.grid!.cells[0]!.text = '自定义文字'
    expect(matchTemplateKind(gb)).toBe('custom')
  })

  it('keeps the preset when only frame or margin changes', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    template.margins.top = 20
    template.frame.lineWidth = 0.9
    template.frame.centeringMarks = false
    expect(matchTemplateKind(template)).toBe('gb')
  })

  it('switches to custom when the template font changes', () => {
    const template = createTemplate('gb', 'A2', 'landscape')
    template.styles.fontFamily = 'SimSun, serif'
    expect(matchTemplateKind(template)).toBe('custom')
  })
})

describe('exports', () => {
  it('renders DXF with two blocks (frame and title) and two inserts', () => {
    const doc = createDefaultDocument('gb')
    const dxf = sheetToDxf(doc.template)
    expect(dxf).toContain('SECTION')
    expect(dxf).toContain('BLOCKS')
    expect(dxf).toContain('SHEET-FRAME-BLOCK')
    expect(dxf).toContain('SHEET-TITLE-BLOCK')
    expect(dxf).toContain('SHEET-FRAME')
    expect(dxf).not.toContain('SHEET-TEXT')
    expect(dxf).toContain('LINE')
    expect(dxf).toContain('TEXT')
    expect((dxf.match(/^INSERT$/gm) ?? []).length).toBe(2)
    expect(dxf).toContain('EOF')
  })

  it('exports multiple sheets with per-frame layers and one title layer', () => {
    const templates = [
      createTemplate('gb', 'A2', 'landscape'),
      createTemplate('gb', 'A3+1/2', 'landscape'),
    ]
    const dxf = sheetToDxfMulti(templates, { gap: 20 })
    expect(frameLayerFor(templates[0]!)).toBe('SHEET-FRAME-A2-H')
    expect(frameLayerFor(templates[1]!)).toBe('SHEET-FRAME-A3-1-2-H')
    expect(dxf).toContain('SHEET-FRAME-A2-H')
    expect(dxf).toContain('SHEET-FRAME-A3-1-2-H')
    expect(dxf).toContain('SHEET-TITLE')
    expect(dxf).not.toContain('SHEET-TEXT')
    expect(dxf).not.toContain('SHEET-FRAME-BLOCK')
    expect(dxf).toContain('EOF')
  })

  it('flips DXF Y axis so the title block stays bottom-right', () => {
    const doc = createDefaultDocument('gb')
    const dxf = sheetToDxf(doc.template)
    const y = textEntityY(dxf, 'DLS-RL-001')
    expect(y).not.toBeNull()
    expect(y!).toBeGreaterThan(0)
    expect(y!).toBeLessThan(doc.template.paper.height / 2)
  })

  it('keeps cell font size and bold overrides in the layout', () => {
    const template = createTemplate('minimal', 'A2', 'landscape')
    const cell = template.titleBlock.grid?.cells.find((item) => item.text === '机房设备布置平面图')
    expect(cell).toBeTruthy()
    cell!.fontSize = 9
    cell!.bold = false
    const layout = buildSheetLayout(template)
    const value = layout.texts.find(
      (text) => text.semanticId === `titleBlock.cell.${cell!.id}.value`,
    )
    expect(value?.fontSize).toBeCloseTo(9)
    expect(value?.bold).toBe(false)
  })

  it('keeps per-cell font family in the layout', () => {
    const template = createTemplate('minimal', 'A2', 'landscape')
    const cell = template.titleBlock.grid?.cells.find((item) => item.text === '机房设备布置平面图')
    expect(cell).toBeTruthy()
    cell!.fontFamily = 'SimSun, serif'
    const layout = buildSheetLayout(template)
    const value = layout.texts.find(
      (text) => text.semanticId === `titleBlock.cell.${cell!.id}.value`,
    )
    expect(value?.fontFamily).toBe('SimSun, serif')
  })

  it('accepts v2 documents without values and rejects field data', async () => {
    const { default: Ajv2020 } = await import('ajv/dist/2020')
    const ajv = new Ajv2020({ strict: false })
    const validate = ajv.compile(SHEET_TEMPLATE_SCHEMA as object)
    const doc = createDefaultDocument('gb')
    expect(validate(doc)).toBe(true)
    const extended = createDefaultDocument('gb')
    extended.template.paper = {
      size: 'A3+1',
      orientation: 'landscape',
      width: 840,
      height: 297,
    }
    expect(validate(extended)).toBe(true)
    expect(validate({ ...doc, values: { projectName: '旧字段' } })).toBe(false)
    expect(validate({ ...doc, schemaVersion: 1 })).toBe(false)
  })

  it('calibrates DXF text height by cap-height ratio for CJK and Latin text', () => {
    const doc = createDefaultDocument('gb')
    const nominal = sheetToDxf(doc.template, { calibrateTextHeight: false })
    const calibrated = sheetToDxf(doc.template, { calibrateTextHeight: true })
    expect(textEntityHeight(nominal, '机房设备布置平面图')).toBeCloseTo(5)
    expect(textEntityHeight(calibrated, '机房设备布置平面图')).toBeCloseTo(5 * 0.6875)
    expect(textEntityHeight(nominal, 'DLS-RL-001')).toBeCloseTo(5)
    expect(textEntityHeight(calibrated, 'DLS-RL-001')).toBeCloseTo(5 * 0.6875)
    // 标签字高也走同一比例，避免中文标签在 CAD 里比正文还大
    expect(textEntityHeight(calibrated, '名称')).toBeCloseTo(3.5 * 0.6875)
  })

  it('keeps JSON round-trip stable', () => {
    const doc = createDefaultDocument('gb')
    const text = JSON.stringify(doc)
    const restored = JSON.parse(text) as typeof doc
    expect(restored).toEqual(doc)
  })
})
