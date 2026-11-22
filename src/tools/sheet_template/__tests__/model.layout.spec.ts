/**
 * 布局特征快照（B0 基线）。
 *
 * `buildSheetLayout` 现在是一个 641 行的单体函数，B2/B3 要把它拆成
 * frame/titleBlock/text/entities 四个模块，并把 4 段边框循环、4 段文字分支
 * 收敛成工厂函数。本文件锁住：
 *
 * - 纸张 / 图框 / 图签矩形；
 * - 每条线的 semanticId、端点、线宽、颜色、分组、图层；
 * - 每段文字的 semanticId、内容、坐标、字号、对齐、颜色；
 * - 每个单元格的矩形与对齐、图幅推荐字高。
 *
 * 排序按 semanticId 再按内容，避免拆分后「push 顺序不同」造成假失败；
 * 坐标圆整到 0.001mm，避免浮点噪声。
 */
import { describe, expect, it } from 'vitest'
import { buildSheetLayout } from '../model/layout'
import { createTemplate } from '../model/presets'
import type { SheetLayout } from '../model/types/layout'

function round(value: number): number {
  const rounded = Math.round(value * 1000) / 1000
  return Object.is(rounded, -0) ? 0 : rounded
}

function sortRows<T extends Array<string | number | boolean | null>>(rows: T[]): T[] {
  return rows.sort((a, b) => {
    const head = String(a[0] ?? '').localeCompare(String(b[0] ?? ''))
    return head !== 0 ? head : JSON.stringify(a).localeCompare(JSON.stringify(b))
  })
}

function layoutShape(layout: SheetLayout) {
  return {
    paper: [
      round(layout.paper.x),
      round(layout.paper.y),
      round(layout.paper.w),
      round(layout.paper.h),
    ],
    frame: [
      round(layout.frame.x),
      round(layout.frame.y),
      round(layout.frame.w),
      round(layout.frame.h),
    ],
    titleBlock: [
      round(layout.titleBlock.x),
      round(layout.titleBlock.y),
      round(layout.titleBlock.w),
      round(layout.titleBlock.h),
    ],
    fontSizes: layout.fontSizes,
    shapes: sortRows(
      layout.shapes.map(
        (shape) =>
          [
            shape.semanticId ?? null,
            round(shape.x),
            round(shape.y),
            round(shape.w),
            round(shape.h),
            shape.fill,
            shape.opacity ?? null,
            shape.group ?? null,
            shape.layer ?? null,
          ] as Array<string | number | null>,
      ),
    ),
    lines: sortRows(
      layout.lines.map(
        (line) =>
          [
            line.semanticId ?? null,
            round(line.x1),
            round(line.y1),
            round(line.x2),
            round(line.y2),
            round(line.width),
            line.color,
            line.dash ?? null,
            line.group ?? null,
            line.layer ?? null,
          ] as Array<string | number | null>,
      ),
    ),
    texts: sortRows(
      layout.texts.map(
        (text) =>
          [
            text.semanticId ?? null,
            text.text,
            round(text.x),
            round(text.y),
            round(text.fontSize),
            text.anchor,
            text.baseline,
            text.bold,
            text.color,
            text.group ?? null,
            text.cellId ?? null,
          ] as Array<string | number | boolean | null>,
      ),
    ),
    cells: sortRows(
      layout.cells.map(
        (cell) =>
          [
            cell.id,
            round(cell.x),
            round(cell.y),
            round(cell.w),
            round(cell.h),
            cell.align,
            cell.valign,
            cell.border,
            cell.gridRow ?? null,
            cell.gridCol ?? null,
            cell.gridRowSpan ?? null,
            cell.gridColSpan ?? null,
          ] as Array<string | number | boolean | null>,
      ),
    ),
  }
}

describe('布局特征 · GB 模板（A2 横版）', () => {
  const layout = buildSheetLayout(createTemplate('gb', 'A2', 'landscape'))

  it('矩形、线、文字、单元格与推荐字高保持不变', () => {
    expect(layoutShape(layout)).toMatchSnapshot()
  })

  it('图框在图内、图签不越出图框', () => {
    expect(layout.frame.x).toBeGreaterThanOrEqual(0)
    expect(layout.frame.y).toBeGreaterThanOrEqual(0)
    expect(layout.frame.x + layout.frame.w).toBeLessThanOrEqual(layout.paper.w + 0.001)
    expect(layout.frame.y + layout.frame.h).toBeLessThanOrEqual(layout.paper.h + 0.001)
    expect(layout.titleBlock.x + layout.titleBlock.w).toBeLessThanOrEqual(
      layout.frame.x + layout.frame.w + 0.001,
    )
    expect(layout.titleBlock.y + layout.titleBlock.h).toBeLessThanOrEqual(
      layout.frame.y + layout.frame.h + 0.001,
    )
  })

  it('每个单元格的排版矩形都落在图签内', () => {
    for (const cell of layout.cells) {
      expect(cell.x).toBeGreaterThanOrEqual(layout.titleBlock.x - 0.01)
      expect(cell.y).toBeGreaterThanOrEqual(layout.titleBlock.y - 0.01)
      expect(cell.x + cell.w).toBeLessThanOrEqual(layout.titleBlock.x + layout.titleBlock.w + 0.01)
      expect(cell.y + cell.h).toBeLessThanOrEqual(layout.titleBlock.y + layout.titleBlock.h + 0.01)
    }
  })
})

describe('布局特征 · 其余两项预设（只锁规模，不逐条快照）', () => {
  it('simple / minimal 的元素规模保持稳定', () => {
    const counts = (['simple', 'minimal'] as const).map((kind) => {
      const layout = buildSheetLayout(createTemplate(kind, 'A2', 'landscape'))
      return {
        kind,
        cells: layout.cells.length,
        lines: layout.lines.length,
        texts: layout.texts.length,
        shapes: layout.shapes.length,
      }
    })
    expect(counts).toMatchSnapshot()
  })
})
