/**
 * DOCX 导出（参考文献列表版式，docx 懒加载）。
 *
 * 版式固定为用户选定的“列表”：标题 + 生成信息 + 编号条目 + 悬挂缩进，
 * 可选按专业分组、备注、适用范围、复核标记。中文使用宋体/黑体，
 * 编号是文本编号，不依赖 Word 自动编号，WPS/Word 表现一致。
 */

import type { Paragraph as DocxParagraph } from 'docx'
import { reviewReasonLabels } from '../constants'
import type { DocxExportOptions, PreparedDataset, StandardRow } from '../types'

const FONT_SONG = { ascii: '宋体', eastAsia: '宋体', hAnsi: '宋体' }
const FONT_HEI = { ascii: '黑体', eastAsia: '黑体', hAnsi: '黑体' }

function groupRows(
  rows: readonly StandardRow[],
  dataset: PreparedDataset,
  groupBySpecialty: boolean,
): Array<{ name: string; rows: StandardRow[] }> {
  if (!groupBySpecialty) return [{ name: '', rows: [...rows] }]

  const groups = new Map<string, StandardRow[]>()
  for (const row of rows) {
    const key = row.primarySpec ?? row.specs[0] ?? ''
    const list = groups.get(key) ?? []
    list.push(row)
    groups.set(key, list)
  }
  return [...groups.entries()]
    .map(([path, list]) => ({
      name: dataset.specialtyByPath.get(path)?.name ?? (path ? path : '未分类'),
      sort: dataset.specialtyByPath.get(path)?.sort ?? 999,
      rows: list,
    }))
    .sort((a, b) => a.sort - b.sort)
    .map(({ name, rows: list }) => ({ name, rows: list }))
}

export async function buildDocxExport(
  rows: readonly StandardRow[],
  dataset: PreparedDataset,
  options: DocxExportOptions,
  filename: string,
  onProgress?: (value: number) => void,
): Promise<{ blob: Blob; filename: string }> {
  onProgress?.(0.1)
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    Header,
    PageNumber,
    Packer,
    Paragraph,
    TextRun,
  } = await import('docx')
  const groups = groupRows(rows, dataset, options.groupBySpecialty)
  const children: DocxParagraph[] = []
  const generatedAt = new Date().toLocaleString('zh-CN')

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: options.title || '引用标准清单',
          bold: true,
          size: 32,
          font: FONT_HEI,
        }),
      ],
    }),
  )
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: `共 ${rows.length} 项 · 生成于 ${generatedAt}`,
          size: 18,
          color: '64748B',
          font: FONT_SONG,
        }),
      ],
    }),
  )
  children.push(
    new Paragraph({
      spacing: { after: 240 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
      },
    }),
  )

  let index = 0
  for (const group of groups) {
    if (group.name) {
      children.push(
        new Paragraph({
          spacing: { before: 240, after: 100 },
          children: [
            new TextRun({
              text: group.name,
              bold: true,
              size: 24,
              font: FONT_HEI,
            }),
          ],
        }),
      )
    }

    for (const row of group.rows) {
      index += 1
      const title = row.title ? ` ${row.title}` : ''
      children.push(
        new Paragraph({
          indent: { left: 480, hanging: 480 },
          spacing: { after: 80, line: 340 },
          children: [
            new TextRun({ text: `[${index}] `, bold: true, font: FONT_SONG }),
            new TextRun({ text: row.code || '（无标准号）', bold: true, font: FONT_SONG }),
            new TextRun({ text: title, font: FONT_SONG }),
            new TextRun({ text: ' [S].', color: '64748B', font: FONT_SONG }),
          ],
        }),
      )

      const note = options.includeNotes ? options.notes.get(row.id)?.trim() : ''
      if (note) {
        children.push(
          new Paragraph({
            indent: { left: 480 },
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `备注：${note}`,
                size: 18,
                color: '64748B',
                font: FONT_SONG,
              }),
            ],
          }),
        )
      }
      if (options.includeScope && row.scope) {
        children.push(
          new Paragraph({
            indent: { left: 480 },
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `适用范围：${row.scope}`,
                size: 18,
                color: '475569',
                font: FONT_SONG,
              }),
            ],
          }),
        )
      }
      if (options.includeReview && row.review.length > 0) {
        children.push(
          new Paragraph({
            indent: { left: 480 },
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `数据标记：${reviewReasonLabels(row.review).join('；')}`,
                size: 18,
                color: 'B45309',
                font: FONT_SONG,
              }),
            ],
          }),
        )
      }
    }
  }

  children.push(
    new Paragraph({
      spacing: { before: 360, after: 80 },
      border: {
        top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
      },
      children: [
        new TextRun({
          text: '说明',
          bold: true,
          size: 20,
          font: FONT_HEI,
        }),
      ],
    }),
  )
  children.push(
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: `数据来源：中国标准服务网（CSSN）元数据，不含标准全文。数据包 ${dataset.meta.bundleId}，ruleset ${dataset.meta.ruleset}。`,
          size: 18,
          color: '475569',
          font: FONT_SONG,
        }),
      ],
    }),
  )
  children.push(
    new Paragraph({
      children: [
        new TextRun({
          text: 'GB/T 7714 引用为简化版：bundle 不含出版社、出版地，故仅保留标准号、标题与 [S] 文献类型。',
          size: 18,
          color: '475569',
          font: FONT_SONG,
        }),
      ],
    }),
  )

  onProgress?.(0.5)
  const doc = new Document({
    creator: '大龙山工具间',
    title: options.title || '引用标准清单',
    description: '标准库引用清单',
    features: { updateFields: true },
    styles: {
      default: {
        document: {
          run: { font: FONT_SONG, size: 21 },
          paragraph: { spacing: { line: 320, after: 80 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, right: 1134, bottom: 1134, left: 1418 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: '大龙山工具间 · 标准库',
                    size: 16,
                    color: '94A3B8',
                    font: FONT_SONG,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: '第 ', size: 18, color: '64748B', font: FONT_SONG }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 18,
                    color: '64748B',
                    font: FONT_SONG,
                  }),
                  new TextRun({ text: ' 页', size: 18, color: '64748B', font: FONT_SONG }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  })

  onProgress?.(0.8)
  const blob = await Packer.toBlob(doc)
  onProgress?.(1)
  return { blob, filename }
}
