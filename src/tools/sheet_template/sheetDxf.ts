import {
  DxfWriter,
  TextHorizontalAlignment,
  TextVerticalAlignment,
  Units,
  point3d,
} from '@tarikjabiri/dxf'
import { buildSheetLayout, type LayoutText, type SheetTemplate } from './sheetTemplate'
import { isGroupVisible, type ViewState } from './sheetView'

/**
 * 使用 @tarikjabiri/dxf（MIT）输出 DXF。
 * - 单位 mm
 * - 图层：SHEET-FRAME / SHEET-TITLE / SHEET-TEXT
 * - 文字：TEXT + 中文样式
 *
 * 该库默认输出 AC1021（R2007+，UTF-8），适合中文。
 */

const FRAME_LAYER = 'SHEET-FRAME'
const TITLE_LAYER = 'SHEET-TITLE'
const TEXT_LAYER = 'SHEET-TEXT'
const STYLE_TITLE = 'SHEET-TITLE'
const STYLE_BODY = 'SHEET-BODY'
const FRAME_BLOCK = 'SHEET-FRAME-BLOCK'
const TITLE_BLOCK = 'SHEET-TITLE-BLOCK'

function belongsToTitleBlock(group: string | undefined): boolean {
  return Boolean(group?.startsWith('titleBlock'))
}

function horizontalAlignment(text: LayoutText): TextHorizontalAlignment {
  if (text.anchor === 'left') return TextHorizontalAlignment.Left
  if (text.anchor === 'right') return TextHorizontalAlignment.Right
  return TextHorizontalAlignment.Center
}

function verticalAlignment(text: LayoutText): TextVerticalAlignment {
  if (text.baseline === 'top') return TextVerticalAlignment.Top
  if (text.baseline === 'bottom') return TextVerticalAlignment.Bottom
  return TextVerticalAlignment.Middle
}

export interface DxfRenderOptions {
  viewState?: ViewState
  /** 全局字高倍率，默认 1 */
  textScale?: number
  /** 是否按预览的视觉字高校准，默认 true */
  calibrateTextHeight?: boolean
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

function dxfTextHeight(text: LayoutText, options: DxfRenderOptions): number {
  const nominal = text.fontSize * (options.textScale ?? 1)
  if (options.calibrateTextHeight === false) return nominal
  return nominal * DXF_CAP_HEIGHT_RATIO
}

/**
 * 预览里的墨色分层（正文深色、标签灰色、纸张边界浅灰）在 DXF 里用 ACI 色号近似：
 * 7 = 黑/白（随背景）、8 = 深灰、9 = 浅灰。
 */
function aciColor(color: string): number {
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

export function sheetToDxf(template: SheetTemplate, options: DxfRenderOptions = {}): string {
  const layout = buildSheetLayout(template)
  const flipY = (y: number): number => layout.paper.h - y
  const dxf = new DxfWriter()
  dxf.setUnits(Units.Millimeters)
  dxf.setVariable('$EXTMIN', { 10: 0, 20: 0, 30: 0 })
  dxf.setVariable('$EXTMAX', { 10: layout.paper.w, 20: layout.paper.h, 30: 0 })

  dxf.addLayer(FRAME_LAYER, 7, 'Continuous')
  dxf.addLayer(TITLE_LAYER, 7, 'Continuous')
  dxf.addLayer(TEXT_LAYER, 7, 'Continuous')
  dxf.addLType('DASHED', '__ __ __', [4, -2])

  const titleStyle = dxf.tables.addStyle(STYLE_TITLE)
  titleStyle.fontFileName = 'simhei.ttf'
  titleStyle.widthFactor = 1
  const bodyStyle = dxf.tables.addStyle(STYLE_BODY)
  bodyStyle.fontFileName = 'simhei.ttf'
  bodyStyle.widthFactor = 1

  const frameBlock = dxf.addBlock(FRAME_BLOCK)
  const titleBlock = dxf.addBlock(TITLE_BLOCK)

  for (const line of layout.lines) {
    if (!isGroupVisible(options.viewState, line.group)) continue
    const insideTitle = belongsToTitleBlock(line.group)
    const layerName = insideTitle ? TITLE_LAYER : FRAME_LAYER
    const block = insideTitle ? titleBlock : frameBlock
    block.addLine(point3d(line.x1, flipY(line.y1)), point3d(line.x2, flipY(line.y2)), {
      layerName,
      lineType: line.dash ? 'DASHED' : 'Continuous',
      colorNumber: aciColor(line.color),
    })
  }

  for (const text of layout.texts) {
    if (!isGroupVisible(options.viewState, text.group)) continue
    const insideTitle = belongsToTitleBlock(text.group)
    const block = insideTitle ? titleBlock : frameBlock
    const entity = block.addText(
      point3d(text.x, flipY(text.y)),
      dxfTextHeight(text, options),
      text.text,
      {
        layerName: TEXT_LAYER,
        colorNumber: aciColor(text.color),
        horizontalAlignment: horizontalAlignment(text),
        verticalAlignment: verticalAlignment(text),
        secondAlignmentPoint: point3d(text.x, flipY(text.y)),
      },
    )
    entity.textStyle = text.bold || text.fontSize >= 7 ? STYLE_TITLE : STYLE_BODY
  }

  // 业内习惯：图纸空间只放“图框”“图签”两个块引用
  dxf.addInsert(FRAME_BLOCK, point3d(0, 0, 0))
  dxf.addInsert(TITLE_BLOCK, point3d(0, 0, 0))

  return dxf.stringify()
}
