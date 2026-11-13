/**
 * 图框图签页的导出 / 导入（从 SheetTemplatePage.vue 抽出）。
 */
import { ref, type Ref } from 'vue'
import type { ValidateFunction } from 'ajv'
import { downloadBlob } from '@/utils/download'
import {
  migrateToGrid,
  syncCellsFromGrid,
  type SheetDocument,
  type SheetTemplate,
} from './sheetTemplate'
import type { ViewState } from './sheetView'
import { SHEET_TEMPLATE_SCHEMA } from './sheetTemplateSchema'

export interface SheetExportOptions {
  doc: Ref<SheetDocument>
  viewState: Ref<ViewState>
  selectedCellId: Ref<string | null>
  selectedCellIds: Ref<string[]>
  centerTab: Ref<'grid' | 'preview'>
  snapshot: () => SheetDocument
  mutate: (fn: () => void) => void
  flash: (message: string) => void
  ensureTextStyles: (template: SheetTemplate) => void
}

let validateDocumentSchema: ValidateFunction | null = null

async function getDocumentValidator(): Promise<ValidateFunction> {
  if (validateDocumentSchema) return validateDocumentSchema
  const { default: Ajv2020 } = await import('ajv/dist/2020')
  const ajv = new Ajv2020({ allErrors: true, strict: false })
  validateDocumentSchema = ajv.compile(SHEET_TEMPLATE_SCHEMA as object)
  return validateDocumentSchema
}

export function useSheetExport(options: SheetExportOptions) {
  const {
    doc,
    viewState,
    selectedCellId,
    selectedCellIds,
    centerTab,
    snapshot,
    mutate,
    flash,
    ensureTextStyles,
  } = options

  const fileInputRef = ref<HTMLInputElement | null>(null)
  const dxfCalibrate = ref(true)
  const dxfTextScale = ref(1)

  function exportJson(): void {
    const data = snapshot()
    syncCellsFromGrid(data.template)
    data.exportedAt = new Date().toISOString()
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
      `sheet-${doc.value.template.paper.size}-${doc.value.template.paper.orientation}.json`,
    )
    flash('JSON 已导出')
  }

  async function exportDxf(): Promise<void> {
    try {
      const { sheetToDxf } = await import('./sheetDxf')
      const dxf = sheetToDxf(doc.value.template, {
        viewState: viewState.value,
        textScale: dxfTextScale.value,
        calibrateTextHeight: dxfCalibrate.value,
      })
      downloadBlob(
        new Blob([dxf], { type: 'application/dxf;charset=utf-8' }),
        `sheet-${doc.value.template.paper.size}-${doc.value.template.paper.orientation}.dxf`,
      )
      flash('DXF 已导出')
    } catch (error) {
      flash(`DXF 导出失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  function triggerImport(): void {
    fileInputRef.value?.click()
  }

  async function onImportFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as unknown
      if ((parsed as { schemaVersion?: number })?.schemaVersion !== 2) {
        flash('旧版 JSON（schemaVersion 1 或更早）不再支持，请重新导出 v2 数据')
        return
      }
      const validator = await getDocumentValidator()
      if (!validator(parsed)) {
        const messages = (validator.errors ?? [])
          .map((error) => `${error.instancePath || '/'} ${error.message ?? ''}`.trim())
          .slice(0, 4)
          .join('；')
        flash(`JSON Schema 校验失败：${messages}`)
        return
      }
      const imported = parsed as SheetDocument
      if (imported.schemaVersion !== 2) {
        flash('旧版 JSON（schemaVersion 1）不再支持，请使用 v2 数据')
        return
      }
      ensureTextStyles(imported.template)
      migrateToGrid(imported.template)
      syncCellsFromGrid(imported.template)
      mutate(() => {
        doc.value = imported
        selectedCellId.value = null
        selectedCellIds.value = []
        centerTab.value = 'grid'
      })
      flash('JSON 已导入并通过 Schema 校验')
    } catch (error) {
      flash(`导入失败：${error instanceof Error ? error.message : String(error)}`)
    } finally {
      input.value = ''
    }
  }

  return {
    fileInputRef,
    dxfCalibrate,
    dxfTextScale,
    exportJson,
    exportDxf,
    triggerImport,
    onImportFile,
  }
}
