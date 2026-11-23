/**
 * 模板工厂：三套预设、默认文档与预设识别。
 *
 * 只依赖 model 层的类型 / 幅面 / 网格，不依赖 vue。
 */
import type { PaperSize, Orientation, SheetDocument, SheetTemplate } from '../../plot/types/model'
import { defaultMargins, isLandscapeOnlyPaper, paperDimensions } from '../../plot/paper'
import { gridFromAbsolute, gridToAbsoluteCells } from '../grid'
import { stableStringify } from '../serialize'
import { textStylesFor } from '../../plot/textStyles'
import { gbTitleBlockCells } from './gb'
import { simpleTitleBlockCells } from './simple'
import { minimalTitleBlockCells } from './minimal'

const DEFAULT_THEME: SheetTemplate['theme'] = {
  paper: '#ffffff',
  ink: '#1f2328',
  muted: '#6b747d',
  frame: '#1f2328',
  titleBlock: '#ffffff',
  accent: '#2f6fb0',
  grid: '#e2e6ea',
}

export function createTemplate(
  kind: 'gb' | 'simple' | 'minimal' = 'gb',
  size: PaperSize = 'A2',
  orientation: Orientation = 'landscape',
): SheetTemplate {
  const effectiveOrientation: Orientation = isLandscapeOnlyPaper(size) ? 'landscape' : orientation
  const dims = paperDimensions(size, effectiveOrientation)
  const margins = defaultMargins(size, 'left')
  const textStyles = textStylesFor(size)
  const cells =
    kind === 'gb'
      ? gbTitleBlockCells()
      : kind === 'simple'
        ? simpleTitleBlockCells()
        : minimalTitleBlockCells()
  const grid = gridFromAbsolute(cells, 180, 56)
  return {
    schemaVersion: 2,
    id: `${kind}-${size.toLowerCase()}-${effectiveOrientation}`,
    name:
      kind === 'gb'
        ? `GB 风格图签 ${size}`
        : kind === 'simple'
          ? `简洁图签 ${size}`
          : `极简图签 ${size}`,
    description:
      kind === 'gb'
        ? '参考 GB/T 14689 / GB/T 10609.1 常用格式，单元格可编辑'
        : '企业/项目常用简化图签，可自由调整',
    paper: { size, orientation: effectiveOrientation, width: dims.width, height: dims.height },
    margins,
    bindingEdge: 'left',
    frame: {
      lineWidth: 0.7,
      innerOffset: 0,
      centeringMarks: true,
      zoneMarking: true,
      zoneColumns: 0,
      zoneRows: 0,
    },
    titleBlock: {
      width: 180,
      height: 56,
      position: 'bottom-right',
      layoutMode: 'grid',
      grid,
      cells: gridToAbsoluteCells(grid),
    },
    styles: {
      fontFamily: "'Microsoft YaHei', 'Noto Sans SC', 'PingFang SC', sans-serif",
      textStyles,
    },
    theme: { ...DEFAULT_THEME },
  }
}

export function createDefaultDocument(kind: 'gb' | 'simple' | 'minimal' = 'gb'): SheetDocument {
  return {
    schemaVersion: 2,
    template: createTemplate(kind),
  }
}

export type TemplatePresetKind = 'gb' | 'simple' | 'minimal'
export type TemplateKind = TemplatePresetKind | 'custom'

/** 按图签结构与字体样式判断当前属于哪个预设；改过任意一处即为 custom。 */
export function matchTemplateKind(template: SheetTemplate): TemplateKind {
  const current = stableStringify({
    titleBlock: template.titleBlock,
    styles: template.styles,
  })
  for (const kind of ['gb', 'simple', 'minimal'] as const) {
    const preset = createTemplate(kind, template.paper.size, template.paper.orientation)
    if (stableStringify({ titleBlock: preset.titleBlock, styles: preset.styles }) === current) {
      return kind
    }
  }
  return 'custom'
}
