/**
 * 图框图签页的导出 / 导入（从 SheetTemplatePage.vue 抽出）。
 */
import { computed, reactive, ref, type Ref } from 'vue'
import type { ValidateFunction } from 'ajv'
import { downloadBlob } from '@/utils/download'
import {
  cloneTemplate,
  defaultMargins,
  isLandscapeOnlyPaper,
  migrateToGrid,
  paperDimensions,
  syncCellsFromGrid,
  type Orientation,
  type PaperSize,
  type SheetDocument,
  type SheetTemplate,
} from './sheetTemplate'
import type { ViewState } from './sheetView'
import { SHEET_TEMPLATE_SCHEMA } from './sheetTemplateSchema'

export type BatchPaperSize = Exclude<PaperSize, 'custom'>
export type BatchOrientation = Orientation

export interface BatchJob {
  size: BatchPaperSize
  orientation: BatchOrientation
}

interface BatchSelection {
  landscape: boolean
  portrait: boolean
}

/** 从大到小；A3+1 面积与 A2 相同，按“A3 加长序列”排在 A2 之后。 */
export const BATCH_PAPER_ORDER: BatchPaperSize[] = [
  'A0',
  'A1',
  'A2',
  'A3+1',
  'A3+1/2',
  'A3',
  'A4',
  'A5',
]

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

/** `A3+1/2` 这类幅面含 `/`，直接进下载文件名会被浏览器当成路径分隔符。 */
function sanitizePaperSize(size: string): string {
  return size.replace(/\//g, '-')
}

function sheetFileStem(template: SheetTemplate): string {
  const { size, orientation } = template.paper
  return `sheet-${sanitizePaperSize(size)}-${orientation}`
}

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
  const batchOutputMode = ref<'single' | 'zip'>('single')
  const batchSelection = reactive<Record<BatchPaperSize, BatchSelection>>(
    {} as Record<BatchPaperSize, BatchSelection>,
  )

  const batchPaperRows = computed(() =>
    BATCH_PAPER_ORDER.map((size) => ({
      size,
      landscapeOnly: isLandscapeOnlyPaper(size),
    })),
  )

  const batchJobs = computed<BatchJob[]>(() => {
    const jobs: BatchJob[] = []
    for (const row of batchPaperRows.value) {
      const selected = batchSelection[row.size]
      if (!selected) continue
      if (selected.landscape) jobs.push({ size: row.size, orientation: 'landscape' })
      if (!row.landscapeOnly && selected.portrait) {
        jobs.push({ size: row.size, orientation: 'portrait' })
      }
    }
    return jobs
  })

  const batchJobCount = computed(() => batchJobs.value.length)

  function createBatchSelection(): void {
    const current = doc.value.template.paper
    for (const row of batchPaperRows.value) {
      batchSelection[row.size] = {
        landscape: current.size === row.size && current.orientation === 'landscape',
        portrait:
          !row.landscapeOnly && current.size === row.size && current.orientation === 'portrait',
      }
    }
  }

  createBatchSelection()

  function templateForBatchJob(job: BatchJob): SheetTemplate {
    const template = cloneTemplate(doc.value.template)
    const orientation: BatchOrientation = isLandscapeOnlyPaper(job.size)
      ? 'landscape'
      : job.orientation
    const dims = paperDimensions(job.size, orientation)
    template.paper = {
      size: job.size,
      orientation,
      width: dims.width,
      height: dims.height,
    }
    template.margins = defaultMargins(job.size, template.bindingEdge, template.margins.binding)
    return template
  }

  const batchScaleNotes = computed(() => {
    const notes: string[] = []
    for (const job of batchJobs.value) {
      const template = templateForBatchJob(job)
      const frameW = template.paper.width - template.margins.left - template.margins.right
      const frameH = template.paper.height - template.margins.top - template.margins.bottom
      const scale = Math.min(
        1,
        frameW / template.titleBlock.width,
        frameH / template.titleBlock.height,
      )
      if (scale < 0.995) {
        const label = job.orientation === 'landscape' ? '横版' : '竖版'
        notes.push(`${job.size} ${label}：图签按 ${Math.round(scale * 100)}% 缩放`)
      }
    }
    return notes
  })

  function selectAllBatch(direction: 'landscape' | 'portrait'): void {
    for (const row of batchPaperRows.value) {
      if (direction === 'portrait' && row.landscapeOnly) continue
      const selected = batchSelection[row.size]
      if (selected) selected[direction] = true
    }
  }

  function clearBatch(): void {
    for (const row of batchPaperRows.value) {
      const selected = batchSelection[row.size]
      if (selected) {
        selected.landscape = false
        selected.portrait = false
      }
    }
  }

  function batchFileName(size: BatchPaperSize, orientation: BatchOrientation): string {
    return `sheet-${sanitizePaperSize(size)}-${orientation}.dxf`
  }

  async function exportBatchDxf(jobs: BatchJob[]): Promise<void> {
    const { sheetToDxfMulti } = await import('./sheetDxf')
    const dxf = sheetToDxfMulti(
      jobs.map((job) => templateForBatchJob(job)),
      {
        viewState: viewState.value,
        textScale: dxfTextScale.value,
        calibrateTextHeight: dxfCalibrate.value,
      },
    )
    downloadBlob(
      new Blob([dxf], { type: 'application/dxf;charset=utf-8' }),
      `sheet-batch-${jobs.length}.dxf`,
    )
    flash(`已导出 ${jobs.length} 个图幅（单个 DXF）`)
  }

  async function exportBatchZip(jobs: BatchJob[]): Promise<void> {
    const [{ default: JSZip }, { sheetToDxf }] = await Promise.all([
      import('jszip'),
      import('./sheetDxf'),
    ])
    const zip = new JSZip()
    for (const job of jobs) {
      zip.file(
        batchFileName(job.size, job.orientation),
        sheetToDxf(templateForBatchJob(job), {
          viewState: viewState.value,
          textScale: dxfTextScale.value,
          calibrateTextHeight: dxfCalibrate.value,
        }),
      )
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    downloadBlob(blob, 'sheet-pack.zip')
    flash(`已导出 ${jobs.length} 个图幅（ZIP）`)
  }

  async function exportBatch(): Promise<void> {
    const jobs = batchJobs.value
    if (!jobs.length) {
      flash('请先勾选要导出的图幅')
      return
    }
    try {
      if (batchOutputMode.value === 'zip') await exportBatchZip(jobs)
      else await exportBatchDxf(jobs)
    } catch (error) {
      flash(`批量导出失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  function exportJson(): void {
    const data = snapshot()
    syncCellsFromGrid(data.template)
    data.exportedAt = new Date().toISOString()
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
      `${sheetFileStem(data.template)}.json`,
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
        `${sheetFileStem(doc.value.template)}.dxf`,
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
    batchSelection,
    batchPaperRows,
    batchJobs,
    batchJobCount,
    batchScaleNotes,
    batchOutputMode,
    selectAllBatch,
    clearBatch,
    exportBatch,
    exportJson,
    exportDxf,
    triggerImport,
    onImportFile,
  }
}
