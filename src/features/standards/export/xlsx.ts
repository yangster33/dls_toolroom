/**
 * XLSX 导出（浏览器端，exceljs 懒加载）。
 *
 * 引用篮上限 500 条，行数可控；仍按批让出主线程，避免 writeBuffer 之外的
 * 同步块太长。
 */

import type { Column } from 'exceljs'
import { yieldToUI } from '@/utils/yieldToUI'
import { reviewReasonLabels } from '../constants'
import { resolveSpecNames, resolveTagNames } from '../data/citation'
import type { PreparedDataset, StandardRow, XlsxExportOptions } from '../types'

const HEADER_FILL = {
  type: 'pattern' as const,
  pattern: 'solid' as const,
  fgColor: { argb: 'FF334155' },
}

const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
const BORDER = {
  top: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin' as const, color: { argb: 'FFE2E8F0' } },
}

function detailUrl(row: StandardRow, baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/standards/${encodeURIComponent(row.id)}`
}

function blank(value: string | null | undefined): string {
  return value ?? ''
}

export interface XlsxExportResult {
  blob: Blob
  filename: string
}

export async function buildXlsxExport(
  rows: readonly StandardRow[],
  dataset: PreparedDataset,
  options: XlsxExportOptions,
  filename: string,
  onProgress?: (value: number) => void,
): Promise<XlsxExportResult> {
  onProgress?.(0.05)
  const { Workbook } = await import('exceljs')
  const workbook = new Workbook()
  workbook.creator = '大龙山工具间'
  workbook.created = new Date()
  workbook.modified = new Date()

  const worksheet = workbook.addWorksheet('引用清单', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })

  const columns: Partial<Column>[] = [
    { header: '序号', key: 'index', width: 6 },
    { header: '标准号', key: 'code', width: 22 },
    { header: '中文标题', key: 'title', width: 42 },
    { header: '英文标题', key: 'titleEn', width: 32 },
    { header: '状态', key: 'status', width: 9 },
    { header: '层级', key: 'level', width: 11 },
    { header: '性质', key: 'nature', width: 9 },
    { header: '发布日期', key: 'issued', width: 12 },
    { header: '有效日期', key: 'effective', width: 12 },
    { header: '专业', key: 'spec', width: 20 },
    { header: '标签', key: 'tags', width: 28 },
    { header: 'CCS', key: 'ccs', width: 9 },
    { header: 'ICS', key: 'ics', width: 12 },
    { header: '归口单位', key: 'owner', width: 24 },
    { header: '页数', key: 'pages', width: 7 },
  ]
  if (options.includeReview) columns.push({ header: '数据标记', key: 'review', width: 30 })
  if (options.includeScope) columns.push({ header: '适用范围', key: 'scope', width: 60 })
  if (options.includeNotes) columns.push({ header: '备注', key: 'notes', width: 28 })

  worksheet.columns = columns
  worksheet.autoFilter = `A1:${worksheet.getColumn(columns.length).letter}${rows.length + 1}`

  const header = worksheet.getRow(1)
  header.height = 26
  header.eachCell((cell) => {
    cell.fill = HEADER_FILL
    cell.font = HEADER_FONT
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.border = BORDER
  })

  rows.forEach((row, index) => {
    const added = worksheet.addRow({
      index: index + 1,
      code: row.code,
      title: row.title,
      titleEn: row.titleEn,
      status: row.status,
      level: row.level,
      nature: row.nature,
      issued: blank(row.issued),
      effective: blank(row.effective),
      spec: resolveSpecNames(row, dataset),
      tags: resolveTagNames(row, dataset),
      ccs: row.ccs,
      ics: row.ics,
      owner: row.owner,
      pages: row.pages ?? '',
      review: options.includeReview ? reviewReasonLabels(row.review).join('；') : '',
      scope: options.includeScope ? row.scope : '',
      notes: options.includeNotes ? (options.notes.get(row.id) ?? '') : '',
    })

    const codeCell = added.getCell('code')
    if (row.code) {
      codeCell.value = {
        text: row.code,
        hyperlink: detailUrl(row, options.baseUrl),
        tooltip: '打开标准详情',
      }
      codeCell.font = { color: { argb: 'FF1D4ED8' }, underline: true, size: 10 }
    }

    const titleCell = added.getCell('title')
    titleCell.alignment = { wrapText: true, vertical: 'top' }
    added.getCell('status').alignment = { vertical: 'top' }
    added.getCell('effective').alignment = { vertical: 'top', horizontal: 'center' }
    added.getCell('issued').alignment = { vertical: 'top', horizontal: 'center' }
    if (options.includeScope) {
      added.getCell('scope').alignment = { wrapText: true, vertical: 'top' }
    }
    if (options.includeNotes) {
      added.getCell('notes').alignment = { wrapText: true, vertical: 'top' }
    }
    added.eachCell((cell) => {
      cell.border = BORDER
      if (!cell.font) cell.font = { size: 10 }
    })
    added.height = Math.max(18, Math.min(60, 18 + Math.floor(row.title.length / 40) * 12))
  })

  if (rows.length === 0) {
    worksheet.addRow({ index: '', code: '', title: '（空）' })
  }

  if (options.includeStats) {
    const stats = workbook.addWorksheet('统计')
    stats.columns = [
      { header: '维度', key: 'dimension', width: 14 },
      { header: '取值', key: 'value', width: 24 },
      { header: '数量', key: 'count', width: 10 },
    ]
    stats.getRow(1).eachCell((cell) => {
      cell.fill = HEADER_FILL
      cell.font = HEADER_FONT
      cell.border = BORDER
    })
    const counts = new Map<string, number>()
    for (const row of rows) {
      const key = `${row.level} / ${row.status}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    for (const [key, count] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
      const [level, status] = key.split(' / ')
      const added = stats.addRow({ dimension: '层级/状态', value: `${level} / ${status}`, count })
      added.eachCell((cell) => {
        cell.border = BORDER
        cell.font = { size: 10 }
      })
    }
    const specCounts = new Map<string, number>()
    for (const row of rows) {
      const name = resolveSpecNames(row, dataset) || '未分类'
      specCounts.set(name, (specCounts.get(name) ?? 0) + 1)
    }
    for (const [name, count] of [...specCounts.entries()].sort((a, b) => b[1] - a[1])) {
      const added = stats.addRow({ dimension: '专业', value: name, count })
      added.eachCell((cell) => {
        cell.border = BORDER
        cell.font = { size: 10 }
      })
    }
  }

  const info = workbook.addWorksheet('说明')
  info.columns = [{ width: 110 }]
  const infoLines = [
    '标准引用清单',
    `导出时间：${new Date().toLocaleString('zh-CN')}`,
    `数据包：${dataset.meta.bundleId}（ruleset ${dataset.meta.ruleset}）`,
    `数据来源：中国标准服务网（CSSN）元数据，不含标准全文。`,
    `记录数：${rows.length}`,
    `说明：GB/T 7714 引用为简化版，bundle 不含出版社/出版地。`,
    options.includeReview ? '数据标记列列出待复核原因，请以正式文本为准。' : '未包含数据标记列。',
  ]
  infoLines.forEach((line, index) => {
    const added = info.addRow([line])
    added.font = { size: index === 0 ? 16 : 10, bold: index === 0 }
  })

  onProgress?.(0.75)
  await yieldToUI()
  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  onProgress?.(1)
  return { blob, filename }
}
