/**
 * DXF 的样式约定：图层 / 文字样式 / 块名、字体度量、ACI 取色、对齐映射。
 *
 * 纯常量与纯函数，不依赖 DxfWriter，便于逐项测试。
 */
import { TextHorizontalAlignment, TextVerticalAlignment } from '@tarikjabiri/dxf'
import type { LayoutText } from '../model/types/layout'
import type { SheetTemplate } from '../model/types/model'

export const FRAME_LAYER = 'SHEET-FRAME'
export const TITLE_LAYER = 'SHEET-TITLE'
export const STYLE_TITLE = 'SHEET-TITLE'
export const STYLE_BODY = 'SHEET-BODY'
export const FRAME_BLOCK = 'SHEET-FRAME-BLOCK'
export const TITLE_BLOCK = 'SHEET-TITLE-BLOCK'

const PAPER_LAYER_SLUG: Record<string, string> = {
  'A3+1/2': 'A3-1-2',
  'A3+1': 'A3-1',
}

/** 批量导出时，每个图框单独一层，方便在 CAD 里按图幅开关。 */
export function frameLayerFor(template: SheetTemplate): string {
  const size = template.paper.size
  const slug = PAPER_LAYER_SLUG[size] ?? size.toUpperCase()
  const orientation = template.paper.orientation === 'landscape' ? 'H' : 'V'
  return `SHEET-FRAME-${slug}-${orientation}`
}

export function belongsToTitleBlock(group: string | undefined): boolean {
  return Boolean(group?.startsWith('titleBlock'))
}

export function horizontalAlignment(text: LayoutText): TextHorizontalAlignment {
  if (text.anchor === 'left') return TextHorizontalAlignment.Left
  if (text.anchor === 'right') return TextHorizontalAlignment.Right
  return TextHorizontalAlignment.Center
}

export function verticalAlignment(text: LayoutText): TextVerticalAlignment {
  if (text.baseline === 'top') return TextVerticalAlignment.Top
  if (text.baseline === 'bottom') return TextVerticalAlignment.Bottom
  return TextVerticalAlignment.Middle
}

/**
 * DXF 的 TEXT 字高按“大写字母高度（cap height）”解释，而浏览器 / SVG 的
 * font-size 是 em 尺寸。两者相差一个字体的大写字母比例。
 *
 * 本工具 DXF 文字样式使用 simhei.ttf：unitsPerEm = 256、sCapHeight = 176，
 * 即 cap/em = 0.6875。直接写 fontSize(5mm) 会让中文在 CAD 里显示成约 7mm，
 * 图签文字互相压线；乘 0.6875 后与预览的视觉高度一致。
 */
const DXF_CAP_HEIGHT_RATIO = 0.6875

export function dxfTextHeight(
  text: LayoutText,
  options: { textScale?: number; calibrateTextHeight?: boolean },
): number {
  const nominal = text.fontSize * (options.textScale ?? 1)
  if (options.calibrateTextHeight === false) return nominal
  return nominal * DXF_CAP_HEIGHT_RATIO
}

/**
 * 预览里的墨色分层（正文深色、标签灰色、纸张边界浅灰）在 DXF 里用 ACI 色号近似：
 * 7 = 黑/白（随背景）、8 = 深灰、9 = 浅灰。
 */
export function aciColor(color: string): number {
  const value = color.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(value)) return 7
  const r = Number.parseInt(value.slice(0, 2), 16)
  const g = Number.parseInt(value.slice(2, 4), 16)
  const b = Number.parseInt(value.slice(4, 6), 16)
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b
  if (luminance > 210) return 9
  if (luminance > 80) return 8
  return 7
}
