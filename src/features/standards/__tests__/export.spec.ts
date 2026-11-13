import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { Workbook } from 'exceljs'
import { buildDocxExport } from '../export/docx'
import { buildXlsxExport } from '../export/xlsx'
import { buildTextExport } from '../export/text'
import { makeDataset, ROWS } from './fixtures'

const dataset = makeDataset()
const rows = ROWS.slice(0, 2)
const notes = new Map([['a1', '用于第五章']])

describe('export text', () => {
  it('默认简洁清单按顺序输出', () => {
    const text = buildTextExport(rows, dataset, {
      templateId: 'plain',
      customTemplate: '',
      includeNotes: true,
      notes,
      baseUrl: 'https://example.com',
    })
    expect(text.split('\n')[0]).toBe('GB/T 1000-2020 光缆线路测试方法')
    expect(text).toContain('备注：用于第五章')
  })
})

describe('export docx', () => {
  it('生成可解压的 DOCX，包含编号、标题、备注与 [S].', async () => {
    const { blob, filename } = await buildDocxExport(
      rows,
      dataset,
      {
        title: '引用标准清单',
        includeNotes: true,
        includeScope: true,
        includeReview: true,
        groupBySpecialty: true,
        notes,
        baseUrl: 'https://example.com',
      },
      'test.docx',
    )
    expect(filename).toBe('test.docx')
    const zip = await JSZip.loadAsync(await blob.arrayBuffer())
    const xml = await zip.file('word/document.xml')?.async('string')
    expect(xml).toBeTruthy()
    expect(xml).toContain('引用标准清单')
    expect(xml).toContain('[1]')
    expect(xml).toContain('光缆线路测试方法')
    expect(xml).toContain('用于第五章')
    expect(xml).toContain('[S].')
    expect(xml).toContain('适用范围')
  })
})

describe('export xlsx', () => {
  it('生成可读取的 XLSX，表头与首行正确', async () => {
    const { blob, filename } = await buildXlsxExport(
      rows,
      dataset,
      {
        includeNotes: true,
        includeScope: true,
        includeReview: true,
        includeStats: true,
        notes,
        baseUrl: 'https://example.com',
      },
      'test.xlsx',
    )
    expect(filename).toBe('test.xlsx')
    const workbook = new Workbook()
    await workbook.xlsx.load(await blob.arrayBuffer())
    const sheet = workbook.getWorksheet('引用清单')
    expect(sheet).toBeTruthy()
    expect(sheet?.getCell('A1').value).toBe('序号')
    expect(sheet?.getCell('B1').value).toBe('标准号')
    const codeCell = sheet?.getCell('B2').value as {
      text: string
      hyperlink: string
    }
    expect(codeCell.text).toBe('GB/T 1000-2020')
    expect(codeCell.hyperlink).toContain('/standards/a1')
    expect(sheet?.getCell('C2').value).toBe('光缆线路测试方法')
    expect(sheet?.getCell('R2').value).toBe('用于第五章')
    expect(workbook.getWorksheet('统计')).toBeTruthy()
    expect(workbook.getWorksheet('说明')).toBeTruthy()
  })
})
