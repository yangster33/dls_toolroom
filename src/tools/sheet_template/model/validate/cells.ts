/**
 * 单元格级语义校验：ID 重复、越出图签、宽高为 0、字高低于幅面下限、文字溢出。
 */
import type { SheetTemplate, ValidationIssue } from '../../plot/types/model'
import { recommendedFontSizes } from '../../plot/paper'
import { resolveTitleBlockCells } from '../grid'
import { measureTextWidth } from '../../plot/text'

export function collectCellIssues(template: SheetTemplate): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const ids = new Set<string>()
  const minFont = recommendedFontSizes(template.paper.size).min

  for (const cell of resolveTitleBlockCells(template)) {
    if (ids.has(cell.id)) {
      issues.push({ severity: 'error', message: `单元格 ID 重复：${cell.id}`, cellId: cell.id })
    }
    ids.add(cell.id)

    if (
      cell.x < -0.01 ||
      cell.y < -0.01 ||
      cell.x + cell.w > template.titleBlock.width + 0.01 ||
      cell.y + cell.h > template.titleBlock.height + 0.01
    ) {
      issues.push({
        severity: 'warning',
        message: `单元格“${cell.label ?? cell.id}”超出图签范围`,
        cellId: cell.id,
      })
    }
    if (cell.w <= 0 || cell.h <= 0) {
      issues.push({
        severity: 'error',
        message: `单元格“${cell.label ?? cell.id}”宽高必须大于 0`,
        cellId: cell.id,
      })
    }

    const style =
      template.styles.textStyles[cell.textStyle ?? 'body'] ?? template.styles.textStyles.body!
    const fontSize = cell.fontSize ?? style.fontSize
    if (fontSize < minFont - 0.01) {
      issues.push({
        severity: 'warning',
        message: `单元格“${cell.label ?? cell.id}”字高 ${fontSize}mm 低于 ${template.paper.size} 建议最小值 ${minFont}mm`,
        cellId: cell.id,
      })
    }

    const text = cell.text ?? cell.label ?? ''
    if (
      text &&
      measureTextWidth(text, fontSize, cell.fontFamily ?? template.styles.fontFamily) > cell.w - 2
    ) {
      issues.push({
        severity: 'warning',
        message: `单元格“${cell.label ?? cell.id}”文字可能溢出`,
        cellId: cell.id,
      })
    }
  }

  return issues
}
