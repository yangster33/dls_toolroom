/**
 * 图框层：装订边参考区、纸张边界、图框线、对中符号、分区标记与编号。
 *
 * 只往传入的 shapes / lines / texts 里追加实体，不改模板。
 */
import type {
  LayoutLine,
  LayoutRect,
  LayoutShape,
  LayoutText,
} from '../types/layout'
import type { Orientation, PaperSize, SheetTemplate } from '../types/model'
import { DEFAULT_TEXT_STYLES } from '../presets/textStyles'
import { rectBorderLines } from './entities'

function zoneCount(size: PaperSize, orientation: Orientation): { cols: number; rows: number } {
  if (size === 'A0' || size === 'A1')
    return orientation === 'landscape' ? { cols: 8, rows: 6 } : { cols: 6, rows: 8 }
  if (size === 'A2' || size === 'A3' || size === 'A3+1' || size === 'A3+1/2')
    return orientation === 'landscape' ? { cols: 6, rows: 4 } : { cols: 4, rows: 6 }
  return orientation === 'landscape' ? { cols: 4, rows: 3 } : { cols: 3, rows: 4 }
}

export function addFrameLayer(
  template: SheetTemplate,
  paper: LayoutRect,
  frame: LayoutRect,
  shapes: LayoutShape[],
  lines: LayoutLine[],
  texts: LayoutText[],
): void {
  const { margins } = template
  const frameColor = template.theme.frame
  const muted = template.theme.muted
  const frameStandard = 'GB/T 14689-2008'
  // 装订边参考区（视图辅助，不是国标图线）
  shapes.push({
    x: 0,
    y: 0,
    w: margins.left,
    h: paper.h,
    fill: template.theme.accent,
    opacity: 0.06,
    semanticId: 'frame.binding',
    name: '装订边参考区',
    standard: frameStandard,
    group: 'frame.binding',
    layer: 'frame',
  })

  // 纸张外边界（细线）
  lines.push(
    ...rectBorderLines(paper, {
      width: 0.2,
      color: template.theme.grid,
      name: '纸张边界',
      group: 'paper',
      layer: 'frame',
      idPrefix: 'paper.border',
    }),
  )

  // 图框
  const fw = Math.max(0.1, template.frame.lineWidth)
  lines.push(
    ...rectBorderLines(frame, {
      width: fw,
      color: frameColor,
      name: '图框线',
      standard: frameStandard,
      group: 'frame.line',
      layer: 'frame',
      idPrefix: 'frame',
    }),
  )

  // 对中符号
  if (template.frame.centeringMarks) {
    const mark = 5
    const cx = frame.x + frame.w / 2
    const cy = frame.y + frame.h / 2
    lines.push({
      x1: cx,
      y1: 0,
      x2: cx,
      y2: mark,
      width: 0.5,
      color: frameColor,
      semanticId: 'symbol.centering.top',
      name: '对中符号',
      standard: frameStandard,
      group: 'symbol.centering',
      layer: 'symbol',
    })
    lines.push({
      x1: cx,
      y1: paper.h - mark,
      x2: cx,
      y2: paper.h,
      width: 0.5,
      color: frameColor,
      semanticId: 'symbol.centering.bottom',
      name: '对中符号',
      standard: frameStandard,
      group: 'symbol.centering',
      layer: 'symbol',
    })
    lines.push({
      x1: 0,
      y1: cy,
      x2: mark,
      y2: cy,
      width: 0.5,
      color: frameColor,
      semanticId: 'symbol.centering.left',
      name: '对中符号',
      standard: frameStandard,
      group: 'symbol.centering',
      layer: 'symbol',
    })
    lines.push({
      x1: paper.w - mark,
      y1: cy,
      x2: paper.w,
      y2: cy,
      width: 0.5,
      color: frameColor,
      semanticId: 'symbol.centering.right',
      name: '对中符号',
      standard: frameStandard,
      group: 'symbol.centering',
      layer: 'symbol',
    })
  }

  // 分区标记
  if (template.frame.zoneMarking) {
    const auto = zoneCount(template.paper.size, template.paper.orientation)
    const cols = template.frame.zoneColumns > 0 ? template.frame.zoneColumns : auto.cols
    const rows = template.frame.zoneRows > 0 ? template.frame.zoneRows : auto.rows
    const tick = 4
    for (let i = 1; i < cols; i += 1) {
      const x = frame.x + (frame.w * i) / cols
      lines.push({
        x1: x,
        y1: frame.y,
        x2: x,
        y2: frame.y + tick,
        width: 0.3,
        color: muted,
        semanticId: `zone.tick.top.${i}`,
        name: '分区标记',
        standard: frameStandard,
        group: 'zone.mark',
        layer: 'frame',
      })
      lines.push({
        x1: x,
        y1: frame.y + frame.h - tick,
        x2: x,
        y2: frame.y + frame.h,
        width: 0.3,
        color: muted,
        semanticId: `zone.tick.bottom.${i}`,
        name: '分区标记',
        standard: frameStandard,
        group: 'zone.mark',
        layer: 'frame',
      })
    }
    for (let i = 1; i < rows; i += 1) {
      const y = frame.y + (frame.h * i) / rows
      lines.push({
        x1: frame.x,
        y1: y,
        x2: frame.x + tick,
        y2: y,
        width: 0.3,
        color: muted,
        semanticId: `zone.tick.left.${i}`,
        name: '分区标记',
        standard: frameStandard,
        group: 'zone.mark',
        layer: 'frame',
      })
      lines.push({
        x1: frame.x + frame.w - tick,
        y1: y,
        x2: frame.x + frame.w,
        y2: y,
        width: 0.3,
        color: muted,
        semanticId: `zone.tick.right.${i}`,
        name: '分区标记',
        standard: frameStandard,
        group: 'zone.mark',
        layer: 'frame',
      })
    }
    // 分区编号（上/下 1..cols，左/右 A..）
    const zoneStyle =
      template.styles.textStyles.zone ??
      template.styles.textStyles.label ??
      DEFAULT_TEXT_STYLES.zone!
    const zoneFontSize = zoneStyle.fontSize
    const zoneBold = zoneStyle.bold
    for (let i = 0; i < cols; i += 1) {
      const x = frame.x + (frame.w * (i + 0.5)) / cols
      texts.push({
        x,
        y: frame.y - 2,
        text: String(i + 1),
        fontSize: zoneFontSize,
        anchor: 'center',
        baseline: 'bottom',
        bold: zoneBold,
        color: muted,
        semanticId: `zone.number.top.${i + 1}`,
        name: '分区编号',
        standard: frameStandard,
        group: 'zone.number',
        layer: 'text',
      })
      texts.push({
        x,
        y: frame.y + frame.h + 2,
        text: String(i + 1),
        fontSize: zoneFontSize,
        anchor: 'center',
        baseline: 'top',
        bold: zoneBold,
        color: muted,
        semanticId: `zone.number.bottom.${i + 1}`,
        name: '分区编号',
        standard: frameStandard,
        group: 'zone.number',
        layer: 'text',
      })
    }
    for (let i = 0; i < rows; i += 1) {
      const y = frame.y + (frame.h * (i + 0.5)) / rows
      const letter = String.fromCharCode(65 + i)
      texts.push({
        x: frame.x - 2,
        y,
        text: letter,
        fontSize: zoneFontSize,
        anchor: 'right',
        baseline: 'middle',
        bold: zoneBold,
        color: muted,
        semanticId: `zone.letter.left.${letter}`,
        name: '分区编号',
        standard: frameStandard,
        group: 'zone.number',
        layer: 'text',
      })
      texts.push({
        x: frame.x + frame.w + 2,
        y,
        text: letter,
        fontSize: zoneFontSize,
        anchor: 'left',
        baseline: 'middle',
        bold: zoneBold,
        color: muted,
        semanticId: `zone.letter.right.${letter}`,
        name: '分区编号',
        standard: frameStandard,
        group: 'zone.number',
        layer: 'text',
      })
    }
  }
}
