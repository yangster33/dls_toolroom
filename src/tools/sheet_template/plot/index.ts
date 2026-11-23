/**
 * 出图内核唯一出口。
 *
 * 导出面是**固定清单**（9 组 / 43 个名字）：`__tests__/boundary.spec.ts` 逐字比对，
 * 新增导出必须同时改守卫并说明消费方，避免入口长成第二个大 barrel。
 *
 * 工具内其他文件一律 `from './plot'`（相对路径按层级递增），禁止深路径。
 */

// 模板模型类型
export type {
  GridCell,
  GridTrack,
  Margins,
  Orientation,
  PaperSize,
  SheetDocument,
  SheetTemplate,
  TextAlign,
  TextVAlign,
  TitleBlockCell,
  TitleBlockGrid,
  ValidationIssue,
} from './types/model'

// 布局模型类型
export type {
  LayoutCell,
  LayoutLine,
  LayoutRect,
  LayoutShape,
  LayoutText,
  SheetLayout,
} from './types/layout'

// 纸面：幅面 / 边距 / 字高系列
export {
  defaultMargins,
  formatPaper,
  isLandscapeOnlyPaper,
  normalizePaperOrientation,
  paperDimensions,
  recommendedFontSizes,
  snapToSeries,
} from './paper'
export { textStylesFor } from './textStyles'

// 文本与单元格排版
export { measureTextWidth } from './text'
export { resolveCellTypography } from './layout/cellTypography'

// 图签网格 → 绝对坐标
export { gridToAbsoluteCells, resolveTitleBlockCells } from './layout/resolveCells'

// 可见性过滤
export { isGroupVisible } from './visibility'
export type { ViewState } from './visibility'

// 布局装配
export { buildSheetLayout } from './layout'

// 图纸页契约
export { SHEET_PAGE_VERSION, contentAreaOf, toSheetPage } from './contract'
export type { SheetPage } from './contract'

// DXF 写出
export { aciColor, dxfTextHeight, frameLayerFor } from './dxf/dxfStyle'
export { sheetToDxf, sheetToDxfMulti } from './dxf/sheetDxf'
export type { DxfRenderOptions } from './dxf/dxfWriter'
