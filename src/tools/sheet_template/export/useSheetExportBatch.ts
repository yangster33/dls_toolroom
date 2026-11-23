/**
 * 批量导出：A 系列图幅勾选、单 DXF 并排 / ZIP 多文件。
 *
 * 每张图幅以当前模板为底，替换纸张、方向与边距，其余（图签、字体、显示开关）保持不变。
 */
import { computed, reactive, ref, type Ref } from 'vue'
import { cloneTemplate } from '../model/serialize'
import { defaultMargins, isLandscapeOnlyPaper, paperDimensions } from '../plot/paper'
import type { SheetDocument, SheetTemplate } from '../plot/types/model'
import type { ViewState } from '../sheetView'
import { downloadBlob } from '@/utils/download'
import { batchFileName, type BatchOrientation, type BatchPaperSize } from './sheetDownload'

export interface BatchJob {
  size: BatchPaperSize
  orientation: BatchOrientation
}

interface BatchSelection {
  landscape: boolean
  portrait: boolean
}

/** 从大到小；A3+1 面积与 A2 相同，按“A3 加长序列”排在 A2 之后。 */
const BATCH_PAPER_ORDER: BatchPaperSize[] = ['A0', 'A1', 'A2', 'A3+1', 'A3+1/2', 'A3', 'A4', 'A5']

export interface SheetExportBatchOptions {
  doc: Ref<SheetDocument>
  viewState: Ref<ViewState>
  dxfCalibrate: Ref<boolean>
  dxfTextScale: Ref<number>
  flash: (message: string) => void
}

export function useSheetExportBatch(options: SheetExportBatchOptions) {
  const { doc, viewState, dxfCalibrate, dxfTextScale, flash } = options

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

  function dxfOptions(): {
    viewState: ViewState
    textScale: number
    calibrateTextHeight: boolean
  } {
    return {
      viewState: viewState.value,
      textScale: dxfTextScale.value,
      calibrateTextHeight: dxfCalibrate.value,
    }
  }

  async function exportBatchDxf(jobs: BatchJob[]): Promise<void> {
    const { sheetToDxfMulti } = await import('../plot/dxf/sheetDxf')
    const dxf = sheetToDxfMulti(
      jobs.map((job) => templateForBatchJob(job)),
      dxfOptions(),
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
      import('../plot/dxf/sheetDxf'),
    ])
    const zip = new JSZip()
    for (const job of jobs) {
      zip.file(
        batchFileName(job.size, job.orientation),
        sheetToDxf(templateForBatchJob(job), dxfOptions()),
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

  return {
    batchOutputMode,
    batchSelection,
    batchPaperRows,
    batchJobs,
    batchJobCount,
    batchScaleNotes,
    selectAllBatch,
    clearBatch,
    exportBatch,
  }
}
