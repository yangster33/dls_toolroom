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

/**
 * 图签只有一种缩放：等比缩到图框内。
 *
 * 旧实现分别压 x / y（A5 竖版会得到 118×56 的畸变图签），
 * 导致预览与编辑器无法用同一个比例对齐；这里统一为 min(sx, sy)，
 * 图签的外框、单元格、字号都乘同一个 scale。
 */
function titleBlockFitScale(template: SheetTemplate, frame: LayoutRect): number {
  const { width, height } = template.titleBlock
  if (width <= 0 || height <= 0) return 1
  return Math.min(1, frame.w / width, frame.h / height)
}

function resolveTitleBlockRect(
  template: SheetTemplate,
  frame: LayoutRect,
  scale: number,
): LayoutRect {
  const tb = template.titleBlock
  const width = Math.max(0, tb.width * scale)
  const height = Math.max(0, tb.height * scale)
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
  const scale = titleBlockFitScale(template, frame)
  const titleBlock = resolveTitleBlockRect(template, frame, scale)

  const shapes: LayoutShape[] = []
  const lines: LayoutLine[] = []
  const texts: LayoutText[] = []
  const cells: LayoutCell[] = []

  addFrameLayer(template, paper, frame, shapes, lines, texts)
  addTitleBlockLayer(template, titleBlock, scale, scale, lines, texts, cells)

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
