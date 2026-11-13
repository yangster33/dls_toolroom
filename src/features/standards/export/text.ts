import { downloadBlob } from '@/utils/download'
import { buildCitationText } from '../data/citation'
import type { PreparedDataset, StandardRow, TextExportOptions } from '../types'

export function buildTextExport(
  rows: readonly StandardRow[],
  dataset: PreparedDataset,
  options: TextExportOptions,
): string {
  return buildCitationText(rows, dataset, options)
}

export function downloadTextFile(text: string, filename: string): void {
  downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), filename)
}

export async function copyText(text: string): Promise<void> {
  if (!text) throw new Error('没有可复制的内容')
  await navigator.clipboard.writeText(text)
}
