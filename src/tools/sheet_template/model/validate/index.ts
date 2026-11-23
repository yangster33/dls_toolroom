/**
 * 语义校验入口：纸张 / 边距 / 图框与图签尺寸，再汇总单元格与网格规则。
 *
 * 结构校验（字段类型、必填、多余字段）由 JSON Schema 负责，这里只查“数值是否合理”。
 */
import type { SheetTemplate, ValidationIssue } from '../../plot/types/model'
import { collectCellIssues } from './cells'
import { collectGridIssues } from './grid'

export function validateTemplate(template: SheetTemplate): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const dims = template.paper

  if (dims.width <= 0 || dims.height <= 0) {
    issues.push({ severity: 'error', message: '纸张尺寸必须大于 0', path: 'paper' })
  }
  if (template.margins.left + template.margins.right >= dims.width) {
    issues.push({ severity: 'error', message: '左右边距之和超过纸张宽度', path: 'margins' })
  }
  if (template.margins.top + template.margins.bottom >= dims.height) {
    issues.push({ severity: 'error', message: '上下边距之和超过纸张高度', path: 'margins' })
  }

  const frameW = dims.width - template.margins.left - template.margins.right
  const frameH = dims.height - template.margins.top - template.margins.bottom
  if (template.titleBlock.width > frameW + 0.01) {
    issues.push({
      severity: 'warning',
      message: `图签宽度 ${template.titleBlock.width}mm 超过图框宽度 ${frameW.toFixed(1)}mm，将按图框缩放`,
      path: 'titleBlock.width',
    })
  }
  if (template.titleBlock.height > frameH + 0.01) {
    issues.push({
      severity: 'warning',
      message: `图签高度 ${template.titleBlock.height}mm 超过图框高度 ${frameH.toFixed(1)}mm，将按图框缩放`,
      path: 'titleBlock.height',
    })
  }

  return [...issues, ...collectCellIssues(template), ...collectGridIssues(template)]
}
