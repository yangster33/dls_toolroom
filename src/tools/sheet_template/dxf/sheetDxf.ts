/**
 * DXF 导出入口：单图幅（块引用）与多图幅并排。
 *
 * 使用 @tarikjabiri/dxf（MIT）：单位 mm，AC1021（R2007+，UTF-8），
 * 中文文字样式 simhei.ttf。
 */
import { point3d } from '@tarikjabiri/dxf'
import { buildSheetLayout } from '../model/layout'
import type { SheetTemplate } from '../model/types/model'
import {
  FRAME_BLOCK,
  FRAME_LAYER,
  TITLE_BLOCK,
  TITLE_LAYER,
  belongsToTitleBlock,
  frameLayerFor,
} from './dxfStyle'
import {
  createSheetWriter,
  layerSelector,
  writeLayoutEntities,
  type DxfRenderOptions,
} from './dxfWriter'

export { frameLayerFor } from './dxfStyle'
export type { DxfRenderOptions } from './dxfWriter'

export function sheetToDxf(template: SheetTemplate, options: DxfRenderOptions = {}): string {
  const layout = buildSheetLayout(template)
  const flipY = (y: number): number => layout.paper.h - y
  const dxf = createSheetWriter(layout.paper.w, layout.paper.h)
  dxf.addLayer(FRAME_LAYER, 7, 'Continuous')
  dxf.addLayer(TITLE_LAYER, 7, 'Continuous')

  const frameBlock = dxf.addBlock(FRAME_BLOCK)
  const titleBlock = dxf.addBlock(TITLE_BLOCK)
  const inTitleBlock = (group: string | undefined): boolean => belongsToTitleBlock(group)
  const toPoint = (x: number, y: number) => point3d(x, flipY(y))

  writeLayoutEntities(frameBlock, layout, {
    options,
    layerFor: () => FRAME_LAYER,
    toPoint,
    filter: (group) => !inTitleBlock(group),
  })
  writeLayoutEntities(titleBlock, layout, {
    options,
    layerFor: () => TITLE_LAYER,
    toPoint,
    filter: inTitleBlock,
  })

  // 业内习惯：图纸空间只放“图框”“图签”两个块引用
  dxf.addInsert(FRAME_BLOCK, point3d(0, 0, 0))
  dxf.addInsert(TITLE_BLOCK, point3d(0, 0, 0))
  return dxf.stringify()
}

export interface DxfBatchOptions extends DxfRenderOptions {
  /** 图幅间距，mm，默认 20 */
  gap?: number
}

/**
 * 多图幅并排导出：一张 DXF 内从左到右排列全部图框。
 * - 每张纸的图框/分区放独立图层 `SHEET-FRAME-<幅面>-<H/V>`；
 * - 所有图签的线、边框、文字统一放 `SHEET-TITLE`；
 * - 底边对齐，图幅间距固定，便于在 CAD 里整体查看。
 */
export function sheetToDxfMulti(templates: SheetTemplate[], options: DxfBatchOptions = {}): string {
  if (!templates.length) throw new Error('至少选择一个图幅')
  const gap = Math.max(0, options.gap ?? 20)
  const sheets = templates.map((template) => ({
    template,
    layout: buildSheetLayout(template),
    layerName: frameLayerFor(template),
  }))
  const totalWidth =
    sheets.reduce((sum, sheet) => sum + sheet.layout.paper.w, 0) + gap * (sheets.length - 1)
  const maxHeight = Math.max(...sheets.map((sheet) => sheet.layout.paper.h))

  const dxf = createSheetWriter(totalWidth, maxHeight)
  dxf.addLayer(TITLE_LAYER, 7, 'Continuous')
  const addedLayers = new Set<string>([TITLE_LAYER])
  let offsetX = 0

  for (const sheet of sheets) {
    const { layout, layerName } = sheet
    if (!addedLayers.has(layerName)) {
      dxf.addLayer(layerName, 7, 'Continuous')
      addedLayers.add(layerName)
    }
    writeLayoutEntities(dxf, layout, {
      options,
      layerFor: layerSelector(TITLE_LAYER, layerName),
      toPoint: (x, y) => point3d(offsetX + x, layout.paper.h - y),
    })
    offsetX += layout.paper.w + gap
  }

  return dxf.stringify()
}
