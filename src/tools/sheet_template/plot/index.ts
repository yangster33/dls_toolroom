/**
 * 出图内核唯一出口。
 *
 * 导出面是**固定清单**：`__tests__/boundary.spec.ts` 会逐字比对，
 * 新增导出必须同时改守卫并说明消费方，避免入口长成第二个大 barrel。
 */

export type { SheetTemplate, PaperSize, Orientation, TitleBlockCell } from './types/model'
export type {
  SheetLayout,
  LayoutLine,
  LayoutText,
  LayoutRect,
  LayoutShape,
  LayoutCell,
} from './types/layout'

export { buildSheetLayout } from './layout'
export { resolveTitleBlockCells, gridToAbsoluteCells } from './layout/resolveCells'

export { paperDimensions, recommendedFontSizes, formatPaper, defaultMargins } from './paper'

export { isGroupVisible } from './visibility'
export type { ViewState } from './visibility'

export { SHEET_PAGE_VERSION, toSheetPage, contentAreaOf } from './contract'
export type { SheetPage } from './contract'

export { sheetToDxf, sheetToDxfMulti } from './dxf/sheetDxf'
export type { DxfRenderOptions } from './dxf/dxfWriter'
