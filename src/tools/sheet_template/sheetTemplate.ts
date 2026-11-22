/**
 * 图框图签公共 API 出口（过渡 shim）。
 *
 * 实现在 `model/` 下按域拆分：
 * - `model/types/`：JSON 契约与布局输出类型；
 * - `model/paper.ts`：幅面 / 边距 / 推荐字高 / 横版归一；
 * - `model/grid/`：网格模型、行列操作、尺寸；
 * - `model/presets/`：三套预设、模板工厂、预设识别；
 * - `model/layout/`：图框层 / 图签层 / 装配；
 * - `model/validate/`：语义校验；
 * - `model/text.ts` / `model/serialize.ts`：文字度量、深拷贝。
 *
 * 页面、DXF、测试继续从 `sheetTemplate` 引用，B9 删除本文件后改为直接引用 `model/*`。
 */
export type * from './model/types/model'
export type * from './model/types/layout'
export {
  FONT_SIZE_TABLE,
  PAPER_SIZES,
  TEXT_HEIGHT_SERIES,
  defaultMargins,
  formatPaper,
  isLandscapeOnlyPaper,
  normalizePaperOrientation,
  paperDimensions,
  recommendedFontSizes,
  snapToSeries,
} from './model/paper'
export { measureTextWidth, wrapText } from './model/text'
export { cloneTemplate } from './model/serialize'
export {
  autoFitGridColumns,
  autoFitGridRows,
  deleteGridColumn,
  deleteGridRow,
  equalizeGridColumns,
  equalizeGridRows,
  gridFromAbsolute,
  gridToAbsoluteCells,
  insertGridColumn,
  insertGridRow,
  mergeGridCells,
  migrateToGrid,
  normalizeGrid,
  resolveTitleBlockCells,
  splitGridCell,
  syncCellsFromGrid,
  type GridRange,
  type MergeResult,
} from './model/grid'
export {
  createDefaultDocument,
  createTemplate,
  matchTemplateKind,
  type TemplateKind,
  type TemplatePresetKind,
} from './model/presets'
export { buildSheetLayout } from './model/layout'
export { validateTemplate } from './model/validate'
