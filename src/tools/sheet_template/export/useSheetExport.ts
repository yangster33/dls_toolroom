/**
 * 导出 facade：JSON / DXF / 图纸页 + 批量导出 + JSON 导入。
 *
 * 具体实现按域拆在：
 * - `useSheetImport`：读文件、Schema 校验、迁移；
 * - `useSheetExportBatch`：幅面勾选与 DXF/ZIP；
 * - `sheetDownload`：文件名与下载；
 * - `plot/dxf/sheetDxf`：DXF 生成。
 */
import { ref, type Ref } from 'vue'
import { syncCellsFromGrid } from '../model/grid'
import { toSheetPage, type SheetDocument, type SheetTemplate } from '../plot'

import type { ViewState } from '../sheetView'
import { downloadJson, downloadText, sheetFileStem } from './sheetDownload'
import { useSheetImport } from './useSheetImport'
import { useSheetExportBatch } from './useSheetExportBatch'

export interface SheetExportOptions {
  doc: Ref<SheetDocument>
  viewState: Ref<ViewState>
  selectedCellId: Ref<string | null>
  selectedCellIds: Ref<string[]>
  centerTab: Ref<'grid' | 'preview'>
  snapshot: () => SheetDocument
  mutate: (fn: () => boolean | void) => void
  flash: (message: string) => void
  ensureTextStyles: (template: SheetTemplate) => void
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

  const dxfCalibrate = ref(true)
  const dxfTextScale = ref(1)

  const { fileInputRef, triggerImport, onImportFile } = useSheetImport({
    doc,
    selectedCellId,
    selectedCellIds,
    centerTab,
    mutate,
    flash,
    ensureTextStyles,
  })

  const batch = useSheetExportBatch({ doc, viewState, dxfCalibrate, dxfTextScale, flash })

  function exportJson(): void {
    const data = snapshot()
    syncCellsFromGrid(data.template)
    data.exportedAt = new Date().toISOString()
    downloadJson(data, sheetFileStem(data.template))
    flash('JSON 已导出')
  }

  async function exportDxf(): Promise<void> {
    try {
      const { sheetToDxf } = await import('../plot')
      const dxf = sheetToDxf(doc.value.template, {
        viewState: viewState.value,
        textScale: dxfTextScale.value,
        calibrateTextHeight: dxfCalibrate.value,
      })
      downloadText(dxf, 'application/dxf;charset=utf-8', `${sheetFileStem(doc.value.template)}.dxf`)
      flash('DXF 已导出')
    } catch (error) {
      flash(`DXF 导出失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * 导出图纸页：内核契约 `SheetPage` 的 JSON，供其他画布（机房平面图、GIS 出图）
   * 直接引用图框、图签与内容区，不需要重写图框规则。
   */
  function exportPage(): void {
    const page = toSheetPage(doc.value.template)
    downloadJson(page, `${sheetFileStem(doc.value.template)}.page`)
    flash(`图纸页已导出：${page.entities.lines.length} 条线 / ${page.entities.texts.length} 段文字`)
  }

  return {
    fileInputRef,
    dxfCalibrate,
    dxfTextScale,
    ...batch,
    exportJson,
    exportDxf,
    exportPage,
    triggerImport,
    onImportFile,
  }
}
