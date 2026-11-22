/**
 * 网格域行为：单元格工厂、空位判定、新增/复制命令，以及排版与预览同源。
 */
import { describe, expect, it } from 'vitest'
import { ref, type Ref } from 'vue'
import { buildSheetLayout } from '../model/layout'
import { createDefaultDocument, createTemplate } from '../model/presets'
import type { SheetDocument } from '../model/types/model'
import { createGridCell, findFreeSlot, isSlotOccupied } from '../grid/gridFactory'
import { useSheetGridCells } from '../grid/useSheetGridCells'
import { resolveCellTypography } from '../model/layout/cellTypography'
import { resolveTitleBlockCells } from '../model/grid'

function newDoc(): SheetDocument {
  return createDefaultDocument('gb')
}

function cellsOptions(doc: Ref<SheetDocument>) {
  const messages: string[] = []
  const selected: Array<string | null> = []
  const cells = useSheetGridCells({
    doc,
    mutate: (fn) => fn(),
    flash: (message) => messages.push(message),
    selectGridCell: (id) => selected.push(id),
  })
  return { cells, messages, selected }
}

describe('网格工厂', () => {
  it('默认新格带唯一 id 与居中样式', () => {
    const first = createGridCell(0, 0)
    const second = createGridCell(0, 0)
    expect(first.id).not.toBe(second.id)
    expect(first).toMatchObject({
      row: 0,
      col: 0,
      textStyle: 'body',
      align: 'center',
      border: true,
    })
  })

  it('占用判定覆盖跨行跨列', () => {
    const doc = newDoc()
    const grid = doc.template.titleBlock.grid!
    const merged = grid.cells.find((cell) => cell.rowSpan > 1 || cell.colSpan > 1)!
    expect(isSlotOccupied(grid, merged.row, merged.col)).toBe(true)
    expect(isSlotOccupied(grid, grid.rows.length, 0)).toBe(false)
  })

  it('findFreeSlot 在满铺网格返回 null，挖洞后返回空格', () => {
    const doc = newDoc()
    const grid = doc.template.titleBlock.grid!
    expect(findFreeSlot(grid)).toBeNull()
    grid.cells.pop()
    const slot = findFreeSlot(grid)!
    expect(isSlotOccupied(grid, slot.row, slot.col)).toBe(false)
  })
})

describe('网格单元格命令', () => {
  it('在空位新增并选中，复制会落到另一个空位', () => {
    const doc = ref<SheetDocument>(newDoc())
    const { cells, selected } = cellsOptions(doc)
    const grid = doc.value.template.titleBlock.grid!
    grid.cells.pop()
    grid.cells.pop()
    const before = grid.cells.length
    cells.addGridCell()
    expect(grid.cells.length).toBe(before + 1)
    expect(selected[selected.length - 1]).toBeTruthy()

    const target = resolveTitleBlockCells(doc.value.template)[0]!
    cells.duplicateGridCell(target)
    expect(grid.cells.length).toBe(before + 2)
  })

  it('指定位置已有单元格时提示且不新增', () => {
    const doc = ref<SheetDocument>(newDoc())
    const { cells, messages } = cellsOptions(doc)
    const occupied = doc.value.template.titleBlock.grid!.cells[0]!
    const before = doc.value.template.titleBlock.grid!.cells.length
    cells.gridAddCellAt(occupied.row, occupied.col)
    expect(doc.value.template.titleBlock.grid!.cells.length).toBe(before)
    expect(messages[messages.length - 1]).toBe('该位置已有单元格')
  })
})

describe('排版同源（网格表格 vs 图纸预览）', () => {
  const template = createTemplate('gb', 'A2', 'landscape')

  function typographyOf(cellId: string) {
    const grid = template.titleBlock.grid!
    const cell = grid.cells.find((item) => item.id === cellId)!
    const width = grid.columns
      .slice(cell.col, cell.col + cell.colSpan)
      .reduce((sum, track) => sum + track.size, 0)
    const height = grid.rows
      .slice(cell.row, cell.row + cell.rowSpan)
      .reduce((sum, track) => sum + track.size, 0)
    return { cell, typography: resolveCellTypography(cell, { template, width, height }) }
  }

  it('inline 判定与图纸文字同高同序', () => {
    const layout = buildSheetLayout(template)
    const inlineCells = template.titleBlock.grid!.cells.filter((cell) => {
      const grid = template.titleBlock.grid!
      const width = grid.columns
        .slice(cell.col, cell.col + cell.colSpan)
        .reduce((sum, track) => sum + track.size, 0)
      const height = grid.rows
        .slice(cell.row, cell.row + cell.rowSpan)
        .reduce((sum, track) => sum + track.size, 0)
      return resolveCellTypography(cell, { template, width, height }).canInline
    })
    expect(inlineCells.length).toBeGreaterThan(0)

    for (const cell of inlineCells) {
      const label = layout.texts.find(
        (text) => text.semanticId === `titleBlock.cell.${cell.id}.label`,
      )!
      const value = layout.texts.find(
        (text) => text.semanticId === `titleBlock.cell.${cell.id}.value`,
      )!
      expect(label.y).toBeCloseTo(value.y, 3)
      expect(label.baseline).toBe('middle')
      expect(value.baseline).toBe('middle')
    }
  })

  it('字号与标签缩放跟预览逐 mm 一致', () => {
    const layout = buildSheetLayout(template)
    const withText = template.titleBlock.grid!.cells.find(
      (cell) => Boolean(cell.label) && Boolean(cell.text),
    )!
    const { cell, typography } = typographyOf(withText.id)
    const value = layout.texts.find(
      (text) => text.semanticId === `titleBlock.cell.${cell.id}.value`,
    )
    const label = layout.texts.find(
      (text) => text.semanticId === `titleBlock.cell.${cell.id}.label`,
    )
    expect(value?.fontSize ?? -1).toBeCloseTo(typography.fontSize, 3)
    expect(label?.fontSize ?? -1).toBeCloseTo(typography.labelFont, 3)
  })

  it('showLabel / labelAlign / valueAlign 与预览一致', () => {
    const custom = createTemplate('gb', 'A2', 'landscape')
    const grid = custom.titleBlock.grid!
    const target = grid.cells.find((cell) => Boolean(cell.label) && Boolean(cell.text))!
    target.showLabel = false
    target.valueAlign = 'left'
    const layout = buildSheetLayout(custom)
    const label = layout.texts.find(
      (text) => text.semanticId === `titleBlock.cell.${target.id}.label`,
    )
    expect(label).toBeUndefined()
    const value = layout.texts.find(
      (text) => text.semanticId === `titleBlock.cell.${target.id}.value`,
    )!
    expect(value.anchor).toBe('left')

    const width = grid.columns
      .slice(target.col, target.col + target.colSpan)
      .reduce((sum, track) => sum + track.size, 0)
    const height = grid.rows
      .slice(target.row, target.row + target.rowSpan)
      .reduce((sum, track) => sum + track.size, 0)
    const typography = resolveCellTypography(target, { template: custom, width, height })
    expect(typography.showLabel).toBe(false)
    expect(typography.valueAnchor).toBe('left')
  })
})
