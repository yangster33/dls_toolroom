/**
 * 图框图签的数据模型类型（JSON 契约，schemaVersion 2）。
 *
 * 这里只放类型，不放实现；上层实现通过 `model/*` 引用。
 */

export type PaperSize = 'A0' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A3+1' | 'A3+1/2' | 'custom'
export type Orientation = 'landscape' | 'portrait'
export type BindingEdge = 'left' | 'right'
export type TextAlign = 'left' | 'center' | 'right'
export type TextVAlign = 'top' | 'middle' | 'bottom'
export type IssueSeverity = 'error' | 'warning' | 'info'

export interface PaperSpec {
  /** 竖向尺寸（宽 × 高），mm */
  portrait: readonly [number, number]
  /** 横版尺寸；加长幅面只有横版时必填 */
  landscape?: readonly [number, number]
  /** 加长幅面是否仅支持横版 */
  landscapeOnly?: boolean
}

/** ISO 216 / GB/T 14689 基本幅面，竖向；A3+1、A3+1/2 为工程加长横版。 */
export const PAPER_SIZES: Record<Exclude<PaperSize, 'custom'>, PaperSpec> = {
  A0: { portrait: [841, 1189] },
  A1: { portrait: [594, 841] },
  A2: { portrait: [420, 594] },
  A3: { portrait: [297, 420] },
  A4: { portrait: [210, 297] },
  A5: { portrait: [148, 210] },
  'A3+1': { portrait: [297, 840], landscape: [840, 297], landscapeOnly: true },
  'A3+1/2': { portrait: [297, 630], landscape: [630, 297], landscapeOnly: true },
}

/** 加长幅面只有横版，避免 UI / JSON 出现竖版歧义。 */
export function isLandscapeOnlyPaper(size: PaperSize): boolean {
  return size === 'A3+1' || size === 'A3+1/2'
}

/** GB/T 14691 常用字高系列，mm。 */
export const TEXT_HEIGHT_SERIES: readonly number[] = [1.8, 2.5, 3.5, 5, 7, 10, 14, 20]

export interface FontSizeSet {
  title: number
  body: number
  note: number
  min: number
}

/**
 * 图幅 → 建议字高（工程默认值，可在模板中覆盖）。
 * 最终以 GB/T 14691 和企业标准为准。
 */
export const FONT_SIZE_TABLE: Record<Exclude<PaperSize, 'custom'>, FontSizeSet> = {
  A0: { title: 10, body: 7, note: 5, min: 3.5 },
  A1: { title: 7, body: 5, note: 3.5, min: 2.5 },
  A2: { title: 7, body: 5, note: 3.5, min: 2.5 },
  A3: { title: 5, body: 3.5, note: 2.5, min: 1.8 },
  A4: { title: 5, body: 3.5, note: 2.5, min: 1.8 },
  A5: { title: 3.5, body: 2.5, note: 1.8, min: 1.8 },
  'A3+1': { title: 5, body: 3.5, note: 2.5, min: 1.8 },
  'A3+1/2': { title: 5, body: 3.5, note: 2.5, min: 1.8 },
}

export interface Margins {
  binding: number
  top: number
  right: number
  bottom: number
  left: number
}

export interface FrameSpec {
  /** 图框线宽，mm */
  lineWidth: number
  /** 内框相对图框线的额外偏移，mm */
  innerOffset: number
  /** 对中符号 */
  centeringMarks: boolean
  /** 分区标记 */
  zoneMarking: boolean
  /** 分区数量（横向 / 纵向），0 表示自动 */
  zoneColumns: number
  zoneRows: number
}

export interface TextStyle {
  fontSize: number
  lineHeight: number
  bold: boolean
  widthFactor: number
  fontFamily?: string
}

export interface TitleBlockCell {
  id: string
  /** 模板自带预设文字，如“设计”“审核” */
  label?: string
  /** 用户自己输入的文字；为空时显示预设文字 */
  text?: string
  /** 相对图签左上角，mm */
  x: number
  y: number
  w: number
  h: number
  textStyle?: string
  align?: TextAlign
  valign?: TextVAlign
  /** 标签单独对齐；默认跟随 align */
  labelAlign?: TextAlign
  /** 用户文字单独对齐；默认跟随 align */
  valueAlign?: TextAlign
  border?: boolean
  /** 标签是否显示 */
  showLabel?: boolean
  /** 单元格字体覆盖；不填跟随模板 */
  fontFamily?: string
  /** 单元格字号覆盖（mm），不填则跟随文字样式 */
  fontSize?: number
  /** 单元格加粗覆盖，不填则跟随文字样式 */
  bold?: boolean
  /** 网格模式下的行列信息（由 resolveTitleBlockCells 填充） */
  gridRow?: number
  gridCol?: number
  gridRowSpan?: number
  gridColSpan?: number
}

export interface GridTrack {
  id: string
  /** mm */
  size: number
  min?: number
  max?: number
  locked?: boolean
}

export interface GridCell {
  id: string
  row: number
  col: number
  rowSpan: number
  colSpan: number
  label?: string
  text?: string
  textStyle?: string
  align?: TextAlign
  valign?: TextVAlign
  labelAlign?: TextAlign
  valueAlign?: TextAlign
  border?: boolean
  showLabel?: boolean
  /** 单元格字体覆盖 */
  fontFamily?: string
  /** 单元格字号覆盖（mm） */
  fontSize?: number
  /** 单元格加粗覆盖 */
  bold?: boolean
}

export interface TitleBlockGrid {
  columns: GridTrack[]
  rows: GridTrack[]
  cells: GridCell[]
}

export interface TitleBlockSpec {
  width: number
  height: number
  position: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
  /** absolute：传统 x/y/w/h；grid：行列轨道模型 */
  layoutMode?: 'absolute' | 'grid'
  /** 网格模式下的行列与单元格 */
  grid?: TitleBlockGrid
  /** 传统绝对坐标单元格；网格模式下可为空 */
  cells: TitleBlockCell[]
}

export interface SheetTemplate {
  schemaVersion: 2
  id: string
  name: string
  description?: string
  paper: {
    size: PaperSize
    orientation: Orientation
    width: number
    height: number
  }
  margins: Margins
  bindingEdge: BindingEdge
  frame: FrameSpec
  titleBlock: TitleBlockSpec
  styles: {
    fontFamily: string
    textStyles: Record<string, TextStyle>
  }
  theme: {
    paper: string
    ink: string
    muted: string
    frame: string
    titleBlock: string
    accent: string
    grid: string
  }
}

export interface SheetDocument {
  schemaVersion: 2
  template: SheetTemplate
  exportedAt?: string
}

export interface ValidationIssue {
  severity: IssueSeverity
  message: string
  cellId?: string
  path?: string
}
