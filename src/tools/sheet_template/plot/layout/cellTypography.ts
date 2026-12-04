/**
 * 单元格文字排版：字号、标签缩放、inline（预设 + 用户文字同一行）判定。
 *
 * 预览（SVG/DXF）与编辑器输入框共用这一份实现，避免两处阈值分叉：
 * - 预览传 `scale = textScale`（图签被图框裁切时等比缩小）；
 * - 编辑器输入框传 `scale = 1`（按设计 mm 计算，再乘 px/mm 显示）。
 *
 * 所有纸面 mm 常量（左右内边距 1.5×2、inline 间距 3.5/4、标签最小 1.8）都乘 scale，
 * 保证缩放后仍是同一张设计的等比缩放；scale=1 时与旧输出逐字一致。
 */
import type {
  GridCell,
  SheetTemplate,
  TextAlign,
  TextStyle,
  TextVAlign,
  TitleBlockCell,
} from '../types/model'
import { measureTextWidth, wrapText } from '../text'

export interface CellTypographyInput {
  template: SheetTemplate
  /** 单元格宽 / 高，mm */
  width: number
  height: number
  /** 字号与度量缩放；预览用 textScale，表格用 1 */
  scale?: number
}

export interface CellTypography {
  style: TextStyle
  fontFamily: string
  /** 用户文字字号（已乘 scale），mm */
  fontSize: number
  bold: boolean
  align: TextAlign
  valign: TextVAlign
  labelAlign: TextAlign
  valueAlign: TextAlign
  showLabel: boolean
  value: string
  hasBoth: boolean
  /** 按宽度换行后的用户文字行 */
  lines: string[]
  /** 收缩后的标签字号（已乘 scale），mm */
  labelFont: number
  labelWidth: number
  valueWidth: number
  canInline: boolean
  labelAnchor: TextAlign
  valueAnchor: TextAlign
}

export function resolveCellTypography(
  cell: GridCell | TitleBlockCell,
  input: CellTypographyInput,
): CellTypography {
  const { template, width, height, scale = 1 } = input
  const style =
    template.styles.textStyles[cell.textStyle ?? 'body'] ?? template.styles.textStyles.body!
  const fontFamily = cell.fontFamily ?? template.styles.fontFamily
  const fontSize = (cell.fontSize ?? style.fontSize) * scale
  const bold = cell.bold ?? style.bold
  const align = cell.align ?? 'center'
  const valign = cell.valign ?? 'middle'
  const labelAlign = cell.labelAlign ?? align
  const valueAlign = cell.valueAlign ?? align
  const showLabel = cell.showLabel !== false && Boolean(cell.label)
  const value = cell.text ?? ''

  const labelSpace = Math.max(1, width - 3 * scale)
  const lines = wrapText(value, fontSize, labelSpace, fontFamily)
  const baseLabelFont =
    (template.styles.textStyles.label?.fontSize ?? Math.min(style.fontSize, 3.5)) * scale
  const labelTextWidth = cell.label ? measureTextWidth(cell.label, baseLabelFont, fontFamily) : 0
  const labelFont =
    labelTextWidth > labelSpace && labelTextWidth > 0
      ? Math.max(1.8 * scale, (baseLabelFont * labelSpace) / labelTextWidth)
      : baseLabelFont
  const labelWidth = cell.label ? measureTextWidth(cell.label, labelFont, fontFamily) : 0
  const valueWidth = measureTextWidth(value, fontSize, fontFamily)

  const anchorOf = (alignment: TextAlign): TextAlign =>
    alignment === 'left' ? 'left' : alignment === 'right' ? 'right' : 'center'

  const hasBoth = showLabel && Boolean(value)
  const canInline =
    hasBoth &&
    lines.length === 1 &&
    height < labelFont + fontSize + 3.5 * scale &&
    labelWidth + valueWidth + 4 * scale <= width

  return {
    style,
    fontFamily,
    fontSize,
    bold,
    align,
    valign,
    labelAlign,
    valueAlign,
    showLabel,
    value,
    hasBoth,
    lines,
    labelFont,
    labelWidth,
    valueWidth,
    canInline,
    labelAnchor: anchorOf(labelAlign),
    valueAnchor: anchorOf(valueAlign),
  }
}
