/**
 * 引用文本格式化。
 *
 * 注意：bundle 只有标准号/标题/日期/层级/专业等元数据，没有出版社、出版地，
 * 因此 GB/T 7714 只能生成简化版（[S]. 结尾，不补出版项）。
 */

import { renderNameTemplate } from '@/utils/filenameTemplate'
import type {
  PreparedDataset,
  StandardRow,
  TextExportOptions,
  TextTemplateId,
} from '../types'

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function rowUrl(row: StandardRow, baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, '')
  return `${base}/standards/${encodeURIComponent(row.id)}`
}

export function resolveSpecNames(row: StandardRow, dataset: PreparedDataset): string {
  const names = row.specs
    .map((path) => dataset.specialtyByPath.get(path)?.name)
    .filter((name): name is string => Boolean(name))
  return names.join('、')
}

export function resolveTagNames(row: StandardRow, dataset: PreparedDataset): string {
  const names = row.tags
    .map((key) => dataset.tagByKey.get(key)?.name)
    .filter((name): name is string => Boolean(name))
  return names.join('、')
}

export function citationContext(
  row: StandardRow,
  index: number,
  dataset: PreparedDataset,
  options: TextExportOptions,
): Record<string, string> {
  return {
    index: String(index),
    code: row.code,
    title: row.title,
    status: row.status,
    level: row.level,
    nature: row.nature,
    effective: row.effective ?? '',
    issued: row.issued ?? '',
    year: row.year === null ? '' : String(row.year),
    spec: resolveSpecNames(row, dataset),
    tags: resolveTagNames(row, dataset),
    owner: row.owner,
    ccs: row.ccs,
    url: rowUrl(row, options.baseUrl),
    note: options.includeNotes ? options.notes.get(row.id) ?? '' : '',
  }
}

export function formatCitationLine(
  row: StandardRow,
  index: number,
  templateId: TextTemplateId,
  dataset: PreparedDataset,
  options: TextExportOptions,
): string {
  const context = citationContext(row, index, dataset, options)
  const base = clean([row.code, row.title].filter(Boolean).join(' ')) || '（无标题）'
  const spec = context.spec ?? ''
  const note = context.note ?? ''

  switch (templateId) {
    case 'plain':
      return base
    case 'numbered':
      return `[${index}] ${base}`
    case 'gbt':
      return `[${index}] ${base}[S].`
    case 'custom': {
      const rendered = renderNameTemplate(options.customTemplate, context)
      return clean(rendered) || base
    }
    case 'tsv':
      return [
        String(index),
        row.code,
        row.title,
        row.status,
        row.effective ?? '',
        row.level,
        spec,
        note,
      ]
        .map((value) => value.replace(/[\t\r\n]+/g, ' '))
        .join('\t')
    case 'markdown':
      return `| ${index} | ${cell(row.code)} | ${cell(row.title)} | ${cell(row.status)} | ${cell(
        row.effective ?? '',
      )} | ${cell(spec)} | ${cell(note)} |`
  }
}

function cell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

export function buildCitationText(
  rows: readonly StandardRow[],
  dataset: PreparedDataset,
  options: TextExportOptions,
): string {
  if (options.templateId === 'tsv') {
    const header = ['序号', '标准号', '标题', '状态', '有效日期', '层级', '专业', '备注'].join('\t')
    const lines = rows.map((row, index) =>
      formatCitationLine(row, index + 1, 'tsv', dataset, options),
    )
    return [header, ...lines].join('\n')
  }

  if (options.templateId === 'markdown') {
    const header = '| 序号 | 标准号 | 标题 | 状态 | 有效日期 | 专业 | 备注 |'
    const separator = '| --- | --- | --- | --- | --- | --- | --- |'
    const lines = rows.map((row, index) =>
      formatCitationLine(row, index + 1, 'markdown', dataset, options),
    )
    return [header, separator, ...lines].join('\n')
  }

  const lines: string[] = []
  rows.forEach((row, index) => {
    lines.push(formatCitationLine(row, index + 1, options.templateId, dataset, options))
    const note = options.includeNotes ? options.notes.get(row.id)?.trim() : ''
    if (note && options.templateId !== 'custom') lines.push(`    备注：${note}`)
  })
  return lines.join('\n')
}
