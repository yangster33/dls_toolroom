/**
 * 布局引擎入口：算纸张 / 图框 / 图签矩形与缩放，再装配图框层与图签层。
 *
 * 单位统一 mm；输出可直接渲染（SVG）或写 DXF。
 */
import type {
  LayoutCell,
  LayoutLine,
  LayoutRect,
  LayoutShape,
  LayoutText,
  SheetLayout,
} from '../types/layout'
import type { SheetTemplate } from '../types/model'
import { recommendedFontSizes } from '../paper'
import { addFrameLayer } from './frame'
import { addTitleBlockLayer } from './titleBlock'

function normalizeRect(x: number, y: number, w: number, h: number): LayoutRect {
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) }
}

function resolveTitleBlockRect(template: SheetTemplate, frame: LayoutRect): LayoutRect {
  const tb = template.titleBlock
  const width = Math.min(tb.width, frame.w)
  const height = Math.min(tb.height, frame.h)
  let x = frame.x + frame.w - width
  let y = frame.y + frame.h - height
  if (tb.position === 'bottom-left') x = frame.x
  if (tb.position === 'top-right') y = frame.y
  if (tb.position === 'top-left') {
    x = frame.x
    y = frame.y
  }
  return normalizeRect(x, y, width, height)
}

function titleBlockScale(
  template: SheetTemplate,
  titleBlock: LayoutRect,
): { sx: number; sy: number } {
  return {
    sx: template.titleBlock.width > 0 ? Math.min(1, titleBlock.w / template.titleBlock.width) : 1,
    sy: template.titleBlock.height > 0 ? Math.min(1, titleBlock.h / template.titleBlock.height) : 1,
  }
}

/** 生成可直接渲染 / 导出的布局模型（单位 mm）。 */
export function buildSheetLayout(template: SheetTemplate): SheetLayout {
  const paper = normalizeRect(0, 0, template.paper.width, template.paper.height)
  const { margins } = template
  const frame = normalizeRect(
    margins.left,
    margins.top,
    Math.max(0, paper.w - margins.left - margins.right),
    Math.max(0, paper.h - margins.top - margins.bottom),
  )
  const titleBlock = resolveTitleBlockRect(template, frame)
  const { sx, sy } = titleBlockScale(template, titleBlock)

  const shapes: LayoutShape[] = []
  const lines: LayoutLine[] = []
  const texts: LayoutText[] = []
  const cells: LayoutCell[] = []

  addFrameLayer(template, paper, frame, shapes, lines, texts)
  addTitleBlockLayer(template, titleBlock, sx, sy, lines, texts, cells)

  return {
    paper,
    frame,
    titleBlock,
    shapes,
    lines,
    texts,
    cells,
    fontSizes: recommendedFontSizes(template.paper.size),
  }
}
