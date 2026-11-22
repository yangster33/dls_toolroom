/**
 * 文字样式默认值与按幅面推导的样式表。
 * 图签单元格、分区编号、DXF 字高都从这里取值，避免多处硬编码。
 */
import type { PaperSize, TextStyle } from '../types/model'
import { recommendedFontSizes } from '../paper'

export const DEFAULT_TEXT_STYLES: Record<string, TextStyle> = {
  title: { fontSize: 7, lineHeight: 1.2, bold: true, widthFactor: 1 },
  body: { fontSize: 5, lineHeight: 1.2, bold: false, widthFactor: 1 },
  note: { fontSize: 3.5, lineHeight: 1.2, bold: false, widthFactor: 1 },
  label: { fontSize: 3.5, lineHeight: 1.1, bold: false, widthFactor: 1 },
  zone: { fontSize: 3.5, lineHeight: 1.1, bold: false, widthFactor: 1 },
}

export function textStylesFor(size: PaperSize): Record<string, TextStyle> {
  const f = recommendedFontSizes(size)
  return {
    title: { ...DEFAULT_TEXT_STYLES.title!, fontSize: f.title },
    body: { ...DEFAULT_TEXT_STYLES.body!, fontSize: f.body },
    note: { ...DEFAULT_TEXT_STYLES.note!, fontSize: f.note },
    label: { ...DEFAULT_TEXT_STYLES.label!, fontSize: f.note },
    zone: { ...DEFAULT_TEXT_STYLES.zone!, fontSize: f.note },
  }
}
