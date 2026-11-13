import { describe, expect, it } from 'vitest'
import {
  buildCitationText,
  formatCitationLine,
  resolveSpecNames,
  resolveTagNames,
} from '../data/citation'
import type { TextExportOptions } from '../types'
import { makeDataset, ROWS } from './fixtures'

const dataset = makeDataset()
const row = ROWS[0]!

function options(patch: Partial<TextExportOptions> = {}): TextExportOptions {
  return {
    templateId: 'plain',
    customTemplate: '{index}. {code} {title}',
    includeNotes: false,
    notes: new Map(),
    baseUrl: 'https://example.com',
    ...patch,
  }
}

describe('citation', () => {
  it('简洁清单', () => {
    expect(formatCitationLine(row, 1, 'plain', dataset, options())).toBe(
      'GB/T 1000-2020 光缆线路测试方法',
    )
  })

  it('编号清单', () => {
    expect(formatCitationLine(row, 2, 'numbered', dataset, options())).toBe(
      '[2] GB/T 1000-2020 光缆线路测试方法',
    )
  })

  it('简化 GB/T 7714', () => {
    expect(formatCitationLine(row, 1, 'gbt', dataset, options())).toBe(
      '[1] GB/T 1000-2020 光缆线路测试方法[S].',
    )
  })

  it('自定义模板支持占位符', () => {
    expect(
      formatCitationLine(
        row,
        1,
        'custom',
        dataset,
        options({ customTemplate: '{index}|{code}|{spec}|{tags}|{url}' }),
      ),
    ).toBe(
      '1|GB/T 1000-2020|光缆线路|5G、测试方法|https://example.com/standards/a1',
    )
  })

  it('TSV 包含表头并转义制表符/换行', () => {
    const text = buildCitationText([row], dataset, options({ templateId: 'tsv' }))
    expect(text.split('\n')[0]).toContain('序号\t标准号\t标题')
    expect(text).toContain('1\tGB/T 1000-2020\t光缆线路测试方法')
  })

  it('Markdown 表格', () => {
    const text = buildCitationText([row], dataset, options({ templateId: 'markdown' }))
    expect(text).toContain('| 序号 | 标准号 | 标题 |')
    expect(text).toContain('| 1 | GB/T 1000-2020 | 光缆线路测试方法 |')
  })

  it('备注随文本导出', () => {
    const notes = new Map([['a1', '用于第五章']])
    const text = buildCitationText([row], dataset, options({ includeNotes: true, notes }))
    expect(text).toContain('备注：用于第五章')
  })

  it('专业与标签名称可解析', () => {
    expect(resolveSpecNames(row, dataset)).toBe('光缆线路')
    expect(resolveTagNames(row, dataset)).toBe('5G、测试方法')
  })

  it('空标题不产生多余空格', () => {
    const empty = { ...row, title: '' }
    expect(formatCitationLine(empty, 1, 'plain', dataset, options())).toBe(
      'GB/T 1000-2020',
    )
  })
})
