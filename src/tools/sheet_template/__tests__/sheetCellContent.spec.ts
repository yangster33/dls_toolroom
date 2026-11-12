import { describe, expect, it } from 'vitest'
import {
  cellContentMode,
  cellContentText,
  setCellContentMode,
  setCellContentText,
} from '../sheetCellContent'
import { createDefaultValues, createTemplate } from '../sheetTemplate'

function firstGridCell() {
  const template = createTemplate('gb', 'A2', 'landscape')
  return template.titleBlock.grid!.cells[0]!
}

describe('cell content mode', () => {
  it('derives field mode from a bound field', () => {
    expect(cellContentMode({ field: 'drawingNo' })).toBe('field')
    expect(cellContentMode({ text: '自定义' })).toBe('text')
    expect(cellContentMode({ label: '设计' })).toBe('text')
    expect(cellContentMode(null)).toBe('text')
  })

  it('reads field value before static text and label', () => {
    const values = createDefaultValues()
    values.drawingNo = 'DLS-027'
    expect(cellContentText({ field: 'drawingNo', text: '旧文字' }, values)).toBe('DLS-027')
    expect(cellContentText({ text: '旧文字', label: '标签' }, values)).toBe('旧文字')
    expect(cellContentText({ label: '标签' }, values)).toBe('标签')
  })

  it('copies the visible value when switching from field to text', () => {
    const values = createDefaultValues()
    values.projectName = '大龙山机房'
    const cell: { field?: string; text?: string } = { field: 'projectName' }
    setCellContentMode(cell, 'text', values)
    expect(cell).toMatchObject({ text: '大龙山机房' })
    expect(cell.field).toBeUndefined()
  })

  it('binds a fallback field when switching from text to field', () => {
    const cell: { field?: string; text?: string } = { text: '手写图名' }
    setCellContentMode(cell, 'field', createDefaultValues())
    expect(cell.field).toBe('projectName')
    expect(cell.text).toBe('手写图名')
  })

  it('writes label-only cells back to label so template style is preserved', () => {
    const labelCell: { label?: string; text?: string } = { label: '设计' }
    setCellContentText(labelCell, '设计人')
    expect(labelCell.label).toBe('设计人')
    expect(labelCell.text).toBeUndefined()

    const textCell: { label?: string; text?: string } = { text: '旧' }
    setCellContentText(textCell, '新')
    expect(textCell.text).toBe('新')
  })

  it('creates text content on empty cells', () => {
    const cell: { text?: string } = {}
    setCellContentText(cell, '新单元格')
    expect(cell.text).toBe('新单元格')
  })

  it('works with a grid cell from the default template', () => {
    const cell = firstGridCell()
    expect(cellContentMode(cell)).toBe('text')
  })
})
