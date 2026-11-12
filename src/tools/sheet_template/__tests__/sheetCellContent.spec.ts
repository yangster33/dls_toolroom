import { describe, expect, it } from 'vitest'
import {
  cellPresetText,
  cellText,
  hasUserText,
  resetCellText,
  setCellText,
} from '../sheetCellContent'

describe('cell content', () => {
  it('prefers user text and falls back to template preset', () => {
    expect(cellText({ label: '设计', text: '张三' })).toBe('张三')
    expect(cellText({ label: '设计' })).toBe('设计')
    expect(cellText({ text: '自定义' })).toBe('自定义')
    expect(cellText(null)).toBe('')
    expect(cellPresetText({ label: '设计' })).toBe('设计')
  })

  it('detects whether the user has typed anything', () => {
    expect(hasUserText({ label: '设计' })).toBe(false)
    expect(hasUserText({ label: '设计', text: '张三' })).toBe(true)
  })

  it('writes text cells without overwriting the preset', () => {
    const cell = { label: '设计', text: '张三' }
    setCellText(cell, '李四')
    expect(cell).toEqual({ label: '设计', text: '李四' })
  })

  it('writes label-only cells back to the preset label', () => {
    const cell: { label?: string; text?: string } = { label: '设计' }
    setCellText(cell, '审核')
    expect(cell.label).toBe('审核')
    expect(cell.text).toBeUndefined()
  })

  it('creates text on empty cells', () => {
    const cell: { label?: string; text?: string } = {}
    setCellText(cell, '新文字')
    expect(cell.text).toBe('新文字')
  })

  it('clears user text and restores the preset', () => {
    const cell: { label?: string; text?: string } = { label: '设计', text: '张三' }
    resetCellText(cell)
    expect(cell.text).toBeUndefined()
    expect(cellText(cell)).toBe('设计')
  })
})
