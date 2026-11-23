/**
 * 图签网格域出口：模型转换、行列操作、尺寸调整。
 *
 * 只做 re-export，不放实现；不建更大的 barrel，其他模块按需直接引用具体文件。
 */
export {
  gridFromAbsolute,
  migrateToGrid,
  syncCellsFromGrid,
  trackId,
} from './gridModel'
export { gridToAbsoluteCells, resolveTitleBlockCells } from '../../plot/layout/resolveCells'
export {
  deleteGridColumn,
  deleteGridRow,
  insertGridColumn,
  insertGridRow,
  mergeGridCells,
  splitGridCell,
  type GridRange,
  type MergeResult,
} from './gridOps'
export {
  autoFitGridColumns,
  autoFitGridRows,
  equalizeGridColumns,
  equalizeGridRows,
  normalizeGrid,
} from './gridSizing'
