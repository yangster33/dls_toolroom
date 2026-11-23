/**
 * 导出 / 导入域：文件名清洗、DXF 样式换算、Schema 校验、导入流程、批量勾选。
 */
import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { createDefaultDocument, createTemplate } from '../model/presets'
import type { SheetDocument, SheetTemplate } from '../plot/types/model'
import { createDefaultViewState } from '../sheetView'
import { batchFileName, sheetFileStem } from '../export/sheetDownload'
import { formatSchemaErrors, getDocumentValidator } from '../export/sheetSchemaValidator'
import { useSheetImport } from '../export/useSheetImport'
import { useSheetExportBatch } from '../export/useSheetExportBatch'
import { aciColor, dxfTextHeight, frameLayerFor } from '../plot/dxf/dxfStyle'
import type { LayoutText } from '../plot/types/layout'

function layoutText(overrides: Partial<LayoutText> = {}): LayoutText {
  return {
    x: 0,
    y: 0,
    text: '测试',
    fontSize: 5,
    fontFamily: 'sans-serif',
    anchor: 'center',
    baseline: 'middle',
    bold: false,
    color: '#000000',
    semanticId: 'test',
    name: '测试',
    standard: 'test',
    group: 'titleBlock.value',
    layer: 'text',
    ...overrides,
  }
}

function template(size: SheetTemplate['paper']['size'] = 'A3+1/2'): SheetTemplate {
  return createTemplate('gb', size, 'landscape')
}

describe('导出文件名', () => {
  it('幅面里的 / 换成 -，避免被当成路径', () => {
    expect(sheetFileStem(template('A3+1/2'))).toBe('sheet-A3+1-2-landscape')
    expect(batchFileName('A3+1/2', 'portrait')).toBe('sheet-A3+1-2-portrait.dxf')
  })

  it('普通幅面保持原名', () => {
    expect(sheetFileStem(template('A2'))).toBe('sheet-A2-landscape')
    expect(batchFileName('A4', 'portrait')).toBe('sheet-A4-portrait.dxf')
  })
})

describe('DXF 样式', () => {
  it('字高按 cap/em = 0.6875 校准，可关闭', () => {
    const text = layoutText({ fontSize: 5 })
    expect(dxfTextHeight(text, {})).toBeCloseTo(3.4375, 4)
    expect(dxfTextHeight(text, { textScale: 2 })).toBeCloseTo(6.875, 4)
    expect(dxfTextHeight(text, { calibrateTextHeight: false })).toBe(5)
  })

  it('ACI 取色按亮度分三档，非法色号回落 7', () => {
    expect(aciColor('#ffffff')).toBe(9)
    expect(aciColor('#808080')).toBe(8)
    expect(aciColor('#000000')).toBe(7)
    expect(aciColor('not-a-color')).toBe(7)
  })

  it('批量图层名带幅面 slug 与方向', () => {
    expect(frameLayerFor(template('A3+1/2'))).toBe('SHEET-FRAME-A3-1-2-H')
    expect(frameLayerFor(template('A3+1'))).toBe('SHEET-FRAME-A3-1-H')
    const portrait = createTemplate('gb', 'A4', 'portrait')
    expect(frameLayerFor(portrait)).toBe('SHEET-FRAME-A4-V')
  })
})

describe('Schema 校验与导入', () => {
  it('错误信息压成一行、最多 4 条', () => {
    const message = formatSchemaErrors([
      { instancePath: '/template/paper', message: 'must be object' },
      { instancePath: '', message: 'missing' },
    ])
    expect(message).toBe('/template/paper must be object；/ missing')
    const many = Array.from({ length: 6 }, (_, index) => ({ message: `e${index}` }))
    expect(formatSchemaErrors(many).split('；')).toHaveLength(4)
  })

  it('导出文档能通过 schema 校验', async () => {
    const validator = await getDocumentValidator()
    const doc = createDefaultDocument('gb')
    expect(validator(doc)).toBe(true)
  })

  it('旧版 JSON 直接拒绝，不改文档', async () => {
    const doc = ref<SheetDocument>(createDefaultDocument('gb'))
    const messages: string[] = []
    const imported = useSheetImport({
      doc,
      selectedCellId: ref(null),
      selectedCellIds: ref([]),
      centerTab: ref<'grid' | 'preview'>('preview'),
      mutate: (fn) => fn(),
      flash: (message) => messages.push(message),
      ensureTextStyles: () => {},
    })
    const before = doc.value.template.id
    const event = {
      target: {
        files: [{ text: async () => JSON.stringify({ schemaVersion: 1 }) }],
        value: 'x',
      },
    } as unknown as Event
    await imported.onImportFile(event)
    expect(messages[messages.length - 1]).toContain('旧版 JSON')
    expect(doc.value.template.id).toBe(before)
  })

  it('schema 校验失败时提示且不改文档', async () => {
    const doc = ref<SheetDocument>(createDefaultDocument('gb'))
    const messages: string[] = []
    const imported = useSheetImport({
      doc,
      selectedCellId: ref(null),
      selectedCellIds: ref([]),
      centerTab: ref<'grid' | 'preview'>('preview'),
      mutate: (fn) => fn(),
      flash: (message) => messages.push(message),
      ensureTextStyles: () => {},
    })
    const before = doc.value.template.id
    const event = {
      target: {
        files: [{ text: async () => JSON.stringify({ schemaVersion: 2, template: {} }) }],
        value: 'x',
      },
    } as unknown as Event
    await imported.onImportFile(event)
    expect(messages[messages.length - 1]).toMatch(/^JSON Schema 校验失败/)
    expect(doc.value.template.id).toBe(before)
  })

  it('合法 v2 文档导入后替换文档、清空选中、切到网格页', async () => {
    const doc = ref<SheetDocument>(createDefaultDocument('gb'))
    const selectedCellId = ref<string | null>('cell-1')
    const selectedCellIds = ref<string[]>(['cell-1'])
    const centerTab = ref<'grid' | 'preview'>('preview')
    const messages: string[] = []
    const imported = useSheetImport({
      doc,
      selectedCellId,
      selectedCellIds,
      centerTab,
      mutate: (fn) => fn(),
      flash: (message) => messages.push(message),
      ensureTextStyles: () => {},
    })
    const incoming = createDefaultDocument('simple')
    const event = {
      target: {
        files: [{ text: async () => JSON.stringify(incoming) }],
        value: 'x',
      },
    } as unknown as Event
    await imported.onImportFile(event)
    expect(messages[messages.length - 1]).toBe('JSON 已导入并通过 Schema 校验')
    expect(doc.value.template.id).toBe(incoming.template.id)
    expect(selectedCellId.value).toBeNull()
    expect(centerTab.value).toBe('grid')
  })
})

describe('批量导出勾选', () => {
  function mountBatch() {
    const doc = ref<SheetDocument>(createDefaultDocument('gb'))
    return {
      doc,
      batch: useSheetExportBatch({
        doc,
        viewState: ref(createDefaultViewState()),
        dxfCalibrate: ref(true),
        dxfTextScale: ref(1),
        flash: () => {},
      }),
    }
  }

  it('默认勾选当前图幅方向', () => {
    const { batch } = mountBatch()
    expect(batch.batchJobs.value).toEqual([{ size: 'A2', orientation: 'landscape' }])
    expect(batch.batchJobCount.value).toBe(1)
  })

  it('全选竖版跳过仅横版的 A3+1 系列', () => {
    const { batch } = mountBatch()
    batch.selectAllBatch('portrait')
    expect(batch.batchJobs.value.some((job) => job.size === 'A3+1')).toBe(false)
    expect(
      batch.batchJobs.value.some((job) => job.size === 'A4' && job.orientation === 'portrait'),
    ).toBe(true)
  })

  it('清空后导出给出提示', async () => {
    const messages: string[] = []
    const doc = ref<SheetDocument>(createDefaultDocument('gb'))
    const batch = useSheetExportBatch({
      doc,
      viewState: ref(createDefaultViewState()),
      dxfCalibrate: ref(true),
      dxfTextScale: ref(1),
      flash: (message) => messages.push(message),
    })
    batch.clearBatch()
    await batch.exportBatch()
    expect(messages[messages.length - 1]).toBe('请先勾选要导出的图幅')
  })
})
