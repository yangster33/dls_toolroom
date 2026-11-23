/**
 * 图签层：外框、单元格边框与单元格文字排版（预设文字 / 用户文字 / 内联 / 换行 / 垂直对齐）。
 *
 * 只往传入的 lines / texts / cells 里追加实体，不改模板。
 * 预览 SVG、DXF 与图签编辑器的文字叠层都消费这里的 text 坐标，任何落位规则只改这一处。
 */
import type { LayoutCell, LayoutLine, LayoutRect, LayoutText } from '../types/layout'
import type { SheetTemplate, TextAlign, TextVAlign } from '../types/model'
import { resolveTitleBlockCells } from './resolveCells'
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
  // 纸面 mm 常量随统一缩放一起缩，A2–A4（scale=1）与旧输出完全一致。
  const pad = 1.5 * textScale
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

    const pushText = (
      text: string,
      textX: number,
      textY: number,
      size: number,
      anchor: TextAlign,
      baseline: TextVAlign,
      isBold: boolean,
      color: string,
      group: 'titleBlock.label' | 'titleBlock.value',
    ): void => {
      const isLabel = group === 'titleBlock.label'
      texts.push({
        x: textX,
        y: textY,
        text,
        fontSize: size,
        fontFamily,
        anchor,
        baseline,
        bold: isBold,
        color,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.${isLabel ? 'label' : 'value'}`,
        name: isLabel ? '单元格标签' : '用户文字',
        standard: titleStandard,
        group,
        layer: 'text',
      })
    }

    const textXFor = (alignment: TextAlign): number =>
      alignment === 'left' ? x + pad : alignment === 'right' ? x + w - pad : x + w / 2
    const labelTextX = textXFor(labelAlign)
    const valueTextX = textXFor(valueAlign)
    const inlineLabelAnchor: TextAlign = labelAnchor === valueAnchor ? 'left' : labelAnchor
    const inlineValueAnchor: TextAlign = labelAnchor === valueAnchor ? 'right' : valueAnchor
    const inlineLabelX = labelAnchor === valueAnchor ? x + pad : labelTextX
    const inlineValueX = labelAnchor === valueAnchor ? x + w - pad : valueTextX
    if (canInline) {
      pushText(
        cell.label!,
        inlineLabelX,
        y + h / 2,
        labelFont,
        inlineLabelAnchor,
        'middle',
        false,
        muted,
        'titleBlock.label',
      )
      pushText(
        value,
        inlineValueX,
        y + h / 2,
        fontSize,
        inlineValueAnchor,
        'middle',
        bold,
        ink,
        'titleBlock.value',
      )
    } else if (hasBoth) {
      // label 固定在顶部；valign 只控制“用户文字块”在剩余高度里的位置。
      pushText(
        cell.label!,
        labelTextX,
        y + pad,
        labelFont,
        labelAnchor,
        'top',
        false,
        muted,
        'titleBlock.label',
      )
      const spacing = fontSize * style.lineHeight
      const blockHeight = (linesOfText.length - 1) * spacing + fontSize
      const blockTop =
        valign === 'top'
          ? y + pad + labelFont
          : valign === 'bottom'
            ? y + h - pad - blockHeight
            : y + labelFont + (h - labelFont - blockHeight) / 2
      const startY = blockTop + fontSize / 2
      linesOfText.forEach((line, index) => {
        pushText(
          line,
          valueTextX,
          startY + index * spacing,
          fontSize,
          valueAnchor,
          'middle',
          bold,
          ink,
          'titleBlock.value',
        )
      })
    } else if (showLabel && !value) {
      const labelY = valign === 'top' ? y + pad : valign === 'bottom' ? y + h - pad : y + h / 2
      pushText(
        cell.label!,
        labelTextX,
        labelY,
        labelFont,
        labelAnchor,
        valign,
        false,
        muted,
        'titleBlock.label',
      )
    } else {
      const spacing = fontSize * style.lineHeight
      const blockHeight = (linesOfText.length - 1) * spacing + fontSize
      const blockTop =
        valign === 'top'
          ? y + pad
          : valign === 'bottom'
            ? y + h - pad - blockHeight
            : y + (h - blockHeight) / 2
      const startY = blockTop + fontSize / 2
      linesOfText.forEach((line, index) => {
        pushText(
          line,
          valueTextX,
          startY + index * spacing,
          fontSize,
          valueAnchor,
          'middle',
          bold,
          ink,
          'titleBlock.value',
        )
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
