/**
 * 下载相关的纯函数：文件名清洗、图幅文件名、文本 / JSON 下载。
 */
import { downloadBlob } from '@/utils/download'
import type { PaperSize, SheetTemplate } from '../model/types/model'

export type BatchPaperSize = Exclude<PaperSize, 'custom'>
export type BatchOrientation = 'landscape' | 'portrait'

/** `A3+1/2` 这类幅面含 `/`，直接进下载文件名会被浏览器当成路径分隔符。 */
function sanitizePaperSize(size: string): string {
  return size.replace(/\//g, '-')
}

export function sheetFileStem(template: SheetTemplate): string {
  const { size, orientation } = template.paper
  return `sheet-${sanitizePaperSize(size)}-${orientation}`
}

export function batchFileName(size: BatchPaperSize, orientation: BatchOrientation): string {
  return `sheet-${sanitizePaperSize(size)}-${orientation}.dxf`
}

export function downloadText(text: string, mime: string, filename: string): void {
  downloadBlob(new Blob([text], { type: mime }), filename)
}

export function downloadJson(data: unknown, filename: string): void {
  downloadText(JSON.stringify(data, null, 2), 'application/json;charset=utf-8', `${filename}.json`)
}
