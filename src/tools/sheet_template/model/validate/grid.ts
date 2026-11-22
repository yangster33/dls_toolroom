/**
 * 网格级语义校验：行列定义缺失、轨道合计与图签尺寸不一致、单元格越界 / 跨度为 0 / 相互重叠。
 */
import type { SheetTemplate, ValidationIssue } from '../types/model'

export function collectGridIssues(template: SheetTemplate): ValidationIssue[] {
  if (template.titleBlock.layoutMode !== 'grid') return []

  const issues: ValidationIssue[] = []
  const grid = template.titleBlock.grid
  if (!grid || !grid.columns.length || !grid.rows.length) {
    return [
      { severity: 'error', message: '网格模式下缺少行列定义', path: 'titleBlock.grid' },
    ]
  }

  const totalW = grid.columns.reduce((sum, track) => sum + track.size, 0)
  const totalH = grid.rows.reduce((sum, track) => sum + track.size, 0)
  if (Math.abs(totalW - template.titleBlock.width) > 0.5) {
    issues.push({
      severity: 'warning',
      message: `网格列宽合计 ${totalW.toFixed(1)}mm 与图签宽度 ${template.titleBlock.width}mm 不一致`,
      path: 'titleBlock.grid.columns',
    })
  }
  if (Math.abs(totalH - template.titleBlock.height) > 0.5) {
    issues.push({
      severity: 'warning',
      message: `网格行高合计 ${totalH.toFixed(1)}mm 与图签高度 ${template.titleBlock.height}mm 不一致`,
      path: 'titleBlock.grid.rows',
    })
  }

  for (const cell of grid.cells) {
    if (
      cell.row < 0 ||
      cell.col < 0 ||
      cell.row + cell.rowSpan > grid.rows.length ||
      cell.col + cell.colSpan > grid.columns.length
    ) {
      issues.push({
        severity: 'warning',
        message: `网格单元格“${cell.label ?? cell.id}”超出网格范围`,
        cellId: cell.id,
      })
    }
    if (cell.rowSpan <= 0 || cell.colSpan <= 0) {
      issues.push({
        severity: 'error',
        message: `网格单元格“${cell.label ?? cell.id}”行列跨度必须大于 0`,
        cellId: cell.id,
      })
    }
  }

  for (let i = 0; i < grid.cells.length; i += 1) {
    for (let j = i + 1; j < grid.cells.length; j += 1) {
      const a = grid.cells[i]!
      const b = grid.cells[j]!
      const overlap =
        a.row < b.row + b.rowSpan &&
        a.row + a.rowSpan > b.row &&
        a.col < b.col + b.colSpan &&
        a.col + a.colSpan > b.col
      if (overlap) {
        issues.push({
          severity: 'error',
          message: `网格单元格“${a.label ?? a.id}”与“${b.label ?? b.id}”重叠`,
          cellId: a.id,
        })
      }
    }
  }

  return issues
}
