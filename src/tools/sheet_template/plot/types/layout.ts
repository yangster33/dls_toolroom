/**
 * 布局输出模型：buildSheetLayout 产出的矩形 / 线 / 文字 / 单元格。
 * 与 JSON 契约无关，只服务渲染与 DXF 导出。
 */
import type { FontSizeSet, TextAlign, TextVAlign } from './model'

export interface LayoutRect {
  x: number
  y: number
  w: number
  h: number
}

export interface LayoutLine {
  x1: number
  y1: number
  x2: number
  y2: number
  width: number
  color: string
  dash?: string
  semanticId?: string
  name?: string
  standard?: string
  group?: string
  layer?: string
}

export interface LayoutText {
  x: number
  y: number
  text: string
  fontSize: number
  fontFamily?: string
  anchor: TextAlign
  baseline: TextVAlign
  bold: boolean
  color: string
  cellId?: string
  semanticId?: string
  name?: string
  standard?: string
  group?: string
  layer?: string
}

export interface LayoutCell extends LayoutRect {
  id: string
  label?: string
  text?: string
  textStyle?: string
  fontFamily?: string
  fontSize?: number
  bold?: boolean
  align: TextAlign
  valign: TextVAlign
  border: boolean
  gridRow?: number
  gridCol?: number
  gridRowSpan?: number
  gridColSpan?: number
}

export interface LayoutShape extends LayoutRect {
  fill: string
  opacity?: number
  semanticId?: string
  name?: string
  standard?: string
  group?: string
  layer?: string
}

export interface SheetLayout {
  paper: LayoutRect
  frame: LayoutRect
  titleBlock: LayoutRect
  shapes: LayoutShape[]
  lines: LayoutLine[]
  texts: LayoutText[]
  cells: LayoutCell[]
  fontSizes: FontSizeSet
}
