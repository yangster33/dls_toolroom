/**
 * JSON 导入：读文件 → schemaVersion 检查 → Schema 校验 → 迁移 → 写入文档。
 *
 * 只在通过校验后才动文档；失败时保留当前内容并给出提示。
 */
import { ref, type Ref } from 'vue'
import { migrateToGrid, syncCellsFromGrid } from '../model/grid'
import type { SheetDocument, SheetTemplate } from '../model/types/model'
import { formatSchemaErrors, getDocumentValidator } from './sheetSchemaValidator'

export interface SheetImportOptions {
  doc: Ref<SheetDocument>
  selectedCellId: Ref<string | null>
  selectedCellIds: Ref<string[]>
  centerTab: Ref<'grid' | 'preview'>
  mutate: (fn: () => boolean | void) => void
  flash: (message: string) => void
  ensureTextStyles: (template: SheetTemplate) => void
}

export function useSheetImport(options: SheetImportOptions) {
  const { doc, selectedCellId, selectedCellIds, centerTab, mutate, flash, ensureTextStyles } =
    options
  const fileInputRef = ref<HTMLInputElement | null>(null)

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
        flash(`JSON Schema 校验失败：${formatSchemaErrors(validator.errors ?? [])}`)
        return
      }
      const imported = parsed as SheetDocument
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

  return { fileInputRef, triggerImport, onImportFile }
}
