/**
 * 图签层：外框、单元格边框与单元格文字排版（预设文字 / 用户文字 / 内联 / 换行）。
 *
 * 只往传入的 lines / texts / cells 里追加实体，不改模板。
 */
import type { LayoutCell, LayoutLine, LayoutRect, LayoutText } from '../types/layout'
import type { SheetTemplate, TextAlign } from '../types/model'
import { resolveTitleBlockCells } from '../../model/grid'
import { resolveCellTypography } from './cellTypography'
import { rectBorderLines } from './entities'

export function addTitleBlockLayer(
  template: SheetTemplate,
  titleBlock: LayoutRect,
  sx: number,
  sy: number,
  lines: LayoutLine[],
  texts: LayoutText[],
  cells: LayoutCell[],
): void {
  const textScale = Math.min(sx, sy)
  const ink = template.theme.ink
  const frameColor = template.theme.frame
  const muted = template.theme.muted
  const titleStandard = 'GB/T 10609.1-2008'
  // 图签外框
  lines.push(
    ...rectBorderLines(titleBlock, {
      width: 0.5,
      color: frameColor,
      name: '图签外框',
      standard: titleStandard,
      group: 'titleBlock.border',
      layer: 'title',
      idPrefix: 'titleBlock.border',
    }),
  )

  for (const cell of resolveTitleBlockCells(template)) {
    const x = titleBlock.x + cell.x * sx
    const y = titleBlock.y + cell.y * sy
    const w = cell.w * sx
    const h = cell.h * sy
    const border = cell.border !== false
    if (border) {
      lines.push(
        ...rectBorderLines(
          { x, y, w, h },
          {
            width: 0.3,
            color: frameColor,
            name: '单元格边框',
            standard: titleStandard,
            group: 'titleBlock.cellBorder',
            layer: 'title',
            idPrefix: `titleBlock.cell.${cell.id}.border`,
          },
        ),
      )
    }
    const typography = resolveCellTypography(cell, {
      template,
      width: w,
      height: h,
      scale: textScale,
    })
    const {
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
      lines: linesOfText,
      labelFont,
      canInline,
      labelAnchor,
      valueAnchor,
    } = typography
    const textXFor = (alignment: TextAlign): number =>
      alignment === 'left' ? x + 1.5 : alignment === 'right' ? x + w - 1.5 : x + w / 2
    const labelTextX = textXFor(labelAlign)
    const valueTextX = textXFor(valueAlign)
    const inlineLabelAnchor: TextAlign = labelAnchor === valueAnchor ? 'left' : labelAnchor
    const inlineValueAnchor: TextAlign = labelAnchor === valueAnchor ? 'right' : valueAnchor
    const inlineLabelX = labelAnchor === valueAnchor ? x + 1.5 : labelTextX
    const inlineValueX = labelAnchor === valueAnchor ? x + w - 1.5 : valueTextX
    if (canInline) {
      texts.push({
        x: inlineLabelX,
        y: y + h / 2,
        text: cell.label!,
        fontSize: labelFont,
        fontFamily,
        anchor: inlineLabelAnchor,
        baseline: 'middle',
        bold: false,
        color: muted,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.label`,
        name: '单元格标签',
        standard: titleStandard,
        group: 'titleBlock.label',
        layer: 'text',
      })
      texts.push({
        x: inlineValueX,
        y: y + h / 2,
        text: value,
        fontSize,
        fontFamily,
        anchor: inlineValueAnchor,
        baseline: 'middle',
        bold,
        color: ink,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.value`,
        name: '用户文字',
        standard: titleStandard,
        group: 'titleBlock.value',
        layer: 'text',
      })
    } else if (hasBoth) {
      texts.push({
        x: labelTextX,
        y: y + 1.5,
        text: cell.label!,
        fontSize: labelFont,
        fontFamily,
        anchor: labelAnchor,
        baseline: 'top',
        bold: false,
        color: muted,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.label`,
        name: '单元格标签',
        standard: titleStandard,
        group: 'titleBlock.label',
        layer: 'text',
      })
      const valueCenterY = y + labelFont + (h - labelFont) / 2
      const startY = valueCenterY + (linesOfText.length > 1 ? -fontSize * 0.2 : 0)
      linesOfText.forEach((line, index) => {
        texts.push({
          x: valueTextX,
          y: startY + index * fontSize * style.lineHeight,
          text: line,
          fontSize,
          fontFamily,
          anchor: valueAnchor,
          baseline: 'middle',
          bold,
          color: ink,
          cellId: cell.id,
          semanticId: `titleBlock.cell.${cell.id}.value`,
          name: '用户文字',
          standard: titleStandard,
          group: 'titleBlock.value',
          layer: 'text',
        })
      })
    } else if (showLabel && !value) {
      texts.push({
        x: labelTextX,
        y: y + h / 2,
        text: cell.label!,
        fontSize: labelFont,
        fontFamily,
        anchor: labelAnchor,
        baseline: 'middle',
        bold: false,
        color: muted,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.label`,
        name: '单元格标签',
        standard: titleStandard,
        group: 'titleBlock.label',
        layer: 'text',
      })
    } else {
      const startY = y + h / 2 - ((linesOfText.length - 1) * fontSize * style.lineHeight) / 2
      linesOfText.forEach((line, index) => {
        texts.push({
          x: valueTextX,
          y: startY + index * fontSize * style.lineHeight,
          text: line,
          fontSize,
          fontFamily,
          anchor: valueAnchor,
          baseline: 'middle',
          bold,
          color: ink,
          cellId: cell.id,
          semanticId: `titleBlock.cell.${cell.id}.value`,
          name: '用户文字',
          standard: titleStandard,
          group: 'titleBlock.value',
          layer: 'text',
        })
      })
    }
    cells.push({
      id: cell.id,
      x,
      y,
      w,
      h,
      label: cell.label,
      text: cell.text,
      textStyle: cell.textStyle,
      fontFamily,
      fontSize: cell.fontSize,
      bold: cell.bold,
      align,
      valign,
      border,
      gridRow: cell.gridRow,
      gridCol: cell.gridCol,
      gridRowSpan: cell.gridRowSpan,
      gridColSpan: cell.gridColSpan,
    })
  }
}
