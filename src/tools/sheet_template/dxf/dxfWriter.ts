/**
 * 把一份布局的线 / 文字写进 DXF（writer 或 block 皆可）。
 *
 * 预览与导出共用同一份 `buildSheetLayout` 结果；这里只负责坐标翻转、
 * 图层选择、可见性过滤与文字样式。
 */
import { DxfWriter, Units, point3d } from '@tarikjabiri/dxf'
import type { SheetLayout } from '../plot/types/layout'
import { isGroupVisible, type ViewState } from '../plot/visibility'
import {
  STYLE_BODY,
  STYLE_TITLE,
  aciColor,
  belongsToTitleBlock,
  dxfTextHeight,
  horizontalAlignment,
  verticalAlignment,
} from './dxfStyle'

export interface DxfRenderOptions {
  viewState?: ViewState
  /** 全局字高倍率，默认 1 */
  textScale?: number
  /** 是否按预览的视觉字高校准，默认 true */
  calibrateTextHeight?: boolean
}

export type EntityTarget = Pick<DxfWriter, 'addLine' | 'addText'>
type Point = ReturnType<typeof point3d>

export interface WriteLayoutContext {
  options: DxfRenderOptions
  /** 线 / 文字所属图层（图签统一进 SHEET-TITLE） */
  layerFor: (group: string | undefined) => string
  /** 预览坐标 → DXF 坐标（含 Y 翻转与多图幅平移） */
  toPoint: (x: number, y: number) => Point
  /** 只写满足条件的实体（单图幅分「图框块 / 图签块」时用） */
  filter?: (group: string | undefined) => boolean
}

/** 写出布局中所有可见的线与文字。 */
export function writeLayoutEntities(
  target: EntityTarget,
  layout: SheetLayout,
  context: WriteLayoutContext,
): void {
  const { options, layerFor, toPoint, filter } = context
  for (const line of layout.lines) {
    if (!isGroupVisible(options.viewState, line.group)) continue
    if (filter && !filter(line.group)) continue
    target.addLine(toPoint(line.x1, line.y1), toPoint(line.x2, line.y2), {
      layerName: layerFor(line.group),
      lineType: line.dash ? 'DASHED' : 'Continuous',
      colorNumber: aciColor(line.color),
    })
  }
  for (const text of layout.texts) {
    if (!isGroupVisible(options.viewState, text.group)) continue
    if (filter && !filter(text.group)) continue
    const point = toPoint(text.x, text.y)
    const entity = target.addText(point, dxfTextHeight(text, options), text.text, {
      layerName: layerFor(text.group),
      colorNumber: aciColor(text.color),
      horizontalAlignment: horizontalAlignment(text),
      verticalAlignment: verticalAlignment(text),
      secondAlignmentPoint: point,
    })
    entity.textStyle = text.bold || text.fontSize >= 7 ? STYLE_TITLE : STYLE_BODY
  }
}

/** 统一的 writer 初始化：单位、范围、虚线线型与两套文字样式。 */
export function createSheetWriter(width: number, height: number): DxfWriter {
  const dxf = new DxfWriter()
  dxf.setUnits(Units.Millimeters)
  dxf.setVariable('$EXTMIN', { 10: 0, 20: 0, 30: 0 })
  dxf.setVariable('$EXTMAX', { 10: width, 20: height, 30: 0 })
  dxf.addLType('DASHED', '__ __ __', [4, -2])
  for (const name of [STYLE_TITLE, STYLE_BODY]) {
    const style = dxf.tables.addStyle(name)
    style.fontFileName = 'simhei.ttf'
    style.widthFactor = 1
  }
  return dxf
}

/** 图签实体统一进 SHEET-TITLE，其余进图框层。 */
export function layerSelector(titleLayer: string, frameLayer: string) {
  return (group: string | undefined): string =>
    belongsToTitleBlock(group) ? titleLayer : frameLayer
}
