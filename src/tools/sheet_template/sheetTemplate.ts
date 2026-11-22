/**
 * 图框图签：预设数据、模板工厂、布局引擎与语义校验。
 *
 * 纯模型层已按域拆到 `model/`：
 * - `model/types/`：JSON 契约与布局输出类型；
 * - `model/paper.ts`：幅面 / 边距 / 推荐字高；
 * - `model/grid/`：图签网格模型、行列操作与尺寸；
 * - `model/text.ts`：文字度量与换行；
 * - `model/serialize.ts`：稳定字符串与深拷贝。
 *
 * 本文件保留对外公共 API（re-export），供页面 / DXF / 测试继续从 `sheetTemplate` 引用；
 * B3 会继续把预设与布局拆开，最终这里只剩 re-export。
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

import {
  defaultMargins,
  isLandscapeOnlyPaper,
  paperDimensions,
  recommendedFontSizes,
} from './model/paper'
import { measureTextWidth, wrapText } from './model/text'
import { stableStringify } from './model/serialize'
import { gridFromAbsolute, gridToAbsoluteCells, resolveTitleBlockCells } from './model/grid'
import type {
  Orientation,
  PaperSize,
  SheetDocument,
  SheetTemplate,
  TextStyle,
  TextAlign,
  TitleBlockCell,
  ValidationIssue,
} from './model/types/model'
import type {
  LayoutCell,
  LayoutLine,
  LayoutRect,
  LayoutShape,
  LayoutText,
  SheetLayout,
} from './model/types/layout'

const DEFAULT_THEME: SheetTemplate['theme'] = {
  paper: '#ffffff',
  ink: '#1f2328',
  muted: '#6b747d',
  frame: '#1f2328',
  titleBlock: '#ffffff',
  accent: '#2f6fb0',
  grid: '#e2e6ea',
}

const DEFAULT_TEXT_STYLES: Record<string, TextStyle> = {
  title: { fontSize: 7, lineHeight: 1.2, bold: true, widthFactor: 1 },
  body: { fontSize: 5, lineHeight: 1.2, bold: false, widthFactor: 1 },
  note: { fontSize: 3.5, lineHeight: 1.2, bold: false, widthFactor: 1 },
  label: { fontSize: 3.5, lineHeight: 1.1, bold: false, widthFactor: 1 },
  zone: { fontSize: 3.5, lineHeight: 1.1, bold: false, widthFactor: 1 },
}

function textStylesFor(size: PaperSize): Record<string, TextStyle> {
  const f = recommendedFontSizes(size)
  return {
    title: { ...DEFAULT_TEXT_STYLES.title!, fontSize: f.title },
    body: { ...DEFAULT_TEXT_STYLES.body!, fontSize: f.body },
    note: { ...DEFAULT_TEXT_STYLES.note!, fontSize: f.note },
    label: { ...DEFAULT_TEXT_STYLES.label!, fontSize: f.note },
    zone: { ...DEFAULT_TEXT_STYLES.zone!, fontSize: f.note },
  }
}

/** 常用 GB 风格图签（180×56），单元格坐标可继续编辑。 */
function gbTitleBlockCells(): TitleBlockCell[] {
  const cells: TitleBlockCell[] = [
    // 更改区（上左）
    {
      id: 'chg-mark',
      label: '标记',
      x: 0,
      y: 0,
      w: 14,
      h: 7,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-count',
      label: '处数',
      x: 14,
      y: 0,
      w: 14,
      h: 7,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-zone',
      label: '分区',
      x: 28,
      y: 0,
      w: 14,
      h: 7,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-doc',
      label: '更改文件号',
      x: 42,
      y: 0,
      w: 28,
      h: 7,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-sign',
      label: '签名',
      x: 70,
      y: 0,
      w: 14,
      h: 7,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-date',
      label: '年、月、日',
      x: 84,
      y: 0,
      w: 16,
      h: 7,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-mark-v',
      x: 0,
      y: 7,
      w: 14,
      h: 8,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-count-v',
      x: 14,
      y: 7,
      w: 14,
      h: 8,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-zone-v',
      x: 28,
      y: 7,
      w: 14,
      h: 8,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-doc-v',
      x: 42,
      y: 7,
      w: 28,
      h: 8,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-sign-v',
      x: 70,
      y: 7,
      w: 14,
      h: 8,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'chg-date-v',
      x: 84,
      y: 7,
      w: 16,
      h: 8,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },

    // 签字区
    {
      id: 'sign-design',
      label: '设计',
      x: 0,
      y: 15,
      w: 20,
      h: 8,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-check',
      label: '审核',
      x: 20,
      y: 15,
      w: 20,
      h: 8,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-process',
      label: '工艺',
      x: 40,
      y: 15,
      w: 20,
      h: 8,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-standard',
      label: '标准化',
      x: 60,
      y: 15,
      w: 20,
      h: 8,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-approve',
      label: '批准',
      x: 80,
      y: 15,
      w: 20,
      h: 8,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-design-v',
      text: 'DLS',
      x: 0,
      y: 23,
      w: 20,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-check-v',
      text: '—',
      x: 20,
      y: 23,
      w: 20,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-process-v',
      text: '—',
      x: 40,
      y: 23,
      w: 20,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-standard-v',
      text: '—',
      x: 60,
      y: 23,
      w: 20,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'sign-approve-v',
      text: '—',
      x: 80,
      y: 23,
      w: 20,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },

    // 其他区
    {
      id: 'material-label',
      label: '材料',
      x: 0,
      y: 32,
      w: 50,
      h: 8,
      textStyle: 'label',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'material-value',
      text: '—',
      x: 0,
      y: 32,
      w: 50,
      h: 8,
      textStyle: 'body',
      align: 'right',
      valign: 'middle',
    },
    {
      id: 'scale-label',
      label: '比例',
      x: 50,
      y: 32,
      w: 50,
      h: 8,
      textStyle: 'label',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'scale-value',
      text: '1:50',
      x: 50,
      y: 32,
      w: 50,
      h: 8,
      textStyle: 'body',
      align: 'right',
      valign: 'middle',
    },
    {
      id: 'sheet-total-label',
      label: '共 张',
      x: 0,
      y: 40,
      w: 25,
      h: 8,
      textStyle: 'label',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'sheet-total-value',
      text: '1',
      x: 0,
      y: 40,
      w: 25,
      h: 8,
      textStyle: 'body',
      align: 'right',
      valign: 'middle',
    },
    {
      id: 'sheet-no-label',
      label: '第 张',
      x: 25,
      y: 40,
      w: 25,
      h: 8,
      textStyle: 'label',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'sheet-no-value',
      text: '1',
      x: 25,
      y: 40,
      w: 25,
      h: 8,
      textStyle: 'body',
      align: 'right',
      valign: 'middle',
    },
    {
      id: 'revision-label',
      label: '版本',
      x: 50,
      y: 40,
      w: 50,
      h: 8,
      textStyle: 'label',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'revision-value',
      text: 'A',
      x: 50,
      y: 40,
      w: 50,
      h: 8,
      textStyle: 'body',
      align: 'right',
      valign: 'middle',
    },
    {
      id: 'company-label',
      label: '单位名称',
      x: 0,
      y: 48,
      w: 20,
      h: 8,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'company-value',
      text: 'DLS Toolroom',
      x: 20,
      y: 48,
      w: 80,
      h: 8,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },

    // 名称及代号区（右侧）
    {
      id: 'name-label',
      label: '名称',
      x: 100,
      y: 0,
      w: 18,
      h: 10,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'name-value',
      text: '机房设备布置平面图',
      x: 118,
      y: 0,
      w: 62,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'code-label',
      label: '代号',
      x: 100,
      y: 10,
      w: 18,
      h: 10,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'code-value',
      text: 'DLS-RL-001',
      x: 118,
      y: 10,
      w: 62,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'project-label',
      label: '工程名称',
      x: 100,
      y: 20,
      w: 18,
      h: 10,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'project-value',
      text: '某通信机房配套工程',
      x: 118,
      y: 20,
      w: 62,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'date-label',
      label: '日期',
      x: 100,
      y: 30,
      w: 18,
      h: 10,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'date-value',
      text: '2026-11-08',
      x: 118,
      y: 30,
      w: 62,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'company-right-label',
      label: '单位',
      x: 100,
      y: 40,
      w: 18,
      h: 16,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'company-right-value',
      text: 'DLS Toolroom',
      x: 118,
      y: 40,
      w: 62,
      h: 16,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
  ]
  return cells
}

function simpleTitleBlockCells(): TitleBlockCell[] {
  return [
    {
      id: 's-project-label',
      label: '工程名称',
      x: 0,
      y: 0,
      w: 30,
      h: 14,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-project-value',
      text: '某通信机房配套工程',
      x: 30,
      y: 0,
      w: 150,
      h: 14,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-name-label',
      label: '图名',
      x: 0,
      y: 14,
      w: 30,
      h: 14,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-name-value',
      text: '机房设备布置平面图',
      x: 30,
      y: 14,
      w: 150,
      h: 14,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-no-label',
      label: '图号',
      x: 0,
      y: 28,
      w: 30,
      h: 10,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-no-value',
      text: 'DLS-RL-001',
      x: 30,
      y: 28,
      w: 70,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-scale-label',
      label: '比例',
      x: 100,
      y: 28,
      w: 20,
      h: 10,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-scale-value',
      text: '1:50',
      x: 120,
      y: 28,
      w: 60,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-date-label',
      label: '日期',
      x: 0,
      y: 38,
      w: 30,
      h: 9,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-date-value',
      text: '2026-11-08',
      x: 30,
      y: 38,
      w: 70,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-rev-label',
      label: '版本',
      x: 100,
      y: 38,
      w: 20,
      h: 9,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-rev-value',
      text: 'A',
      x: 120,
      y: 38,
      w: 60,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-design-label',
      label: '设计',
      x: 0,
      y: 47,
      w: 20,
      h: 9,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-design-value',
      text: 'DLS',
      x: 20,
      y: 47,
      w: 40,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-check-label',
      label: '审核',
      x: 60,
      y: 47,
      w: 20,
      h: 9,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-check-value',
      text: '—',
      x: 80,
      y: 47,
      w: 40,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-company-label',
      label: '单位',
      x: 120,
      y: 47,
      w: 20,
      h: 9,
      textStyle: 'label',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 's-company-value',
      text: 'DLS Toolroom',
      x: 140,
      y: 47,
      w: 40,
      h: 9,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
  ]
}

function minimalTitleBlockCells(): TitleBlockCell[] {
  return [
    {
      id: 'm-name',
      text: '机房设备布置平面图',
      x: 0,
      y: 0,
      w: 120,
      h: 20,
      textStyle: 'title',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'm-no',
      label: '图号',
      text: 'DLS-RL-001',
      x: 120,
      y: 0,
      w: 60,
      h: 20,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'm-project',
      text: '某通信机房配套工程',
      x: 0,
      y: 20,
      w: 120,
      h: 14,
      textStyle: 'body',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'm-scale',
      label: '比例',
      text: '1:50',
      x: 120,
      y: 20,
      w: 30,
      h: 14,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'm-date',
      label: '日期',
      text: '2026-11-08',
      x: 150,
      y: 20,
      w: 30,
      h: 14,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'm-company',
      text: 'DLS Toolroom',
      x: 0,
      y: 34,
      w: 180,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
  ]
}

export function createTemplate(
  kind: 'gb' | 'simple' | 'minimal' = 'gb',
  size: PaperSize = 'A2',
  orientation: Orientation = 'landscape',
): SheetTemplate {
  const effectiveOrientation: Orientation = isLandscapeOnlyPaper(size) ? 'landscape' : orientation
  const dims = paperDimensions(size, effectiveOrientation)
  const margins = defaultMargins(size, 'left')
  const textStyles = textStylesFor(size)
  const cells =
    kind === 'gb'
      ? gbTitleBlockCells()
      : kind === 'simple'
        ? simpleTitleBlockCells()
        : minimalTitleBlockCells()
  const grid = gridFromAbsolute(cells, 180, 56)
  return {
    schemaVersion: 2,
    id: `${kind}-${size.toLowerCase()}-${effectiveOrientation}`,
    name:
      kind === 'gb'
        ? `GB 风格图签 ${size}`
        : kind === 'simple'
          ? `简洁图签 ${size}`
          : `极简图签 ${size}`,
    description:
      kind === 'gb'
        ? '参考 GB/T 14689 / GB/T 10609.1 常用格式，单元格可编辑'
        : '企业/项目常用简化图签，可自由调整',
    paper: { size, orientation: effectiveOrientation, width: dims.width, height: dims.height },
    margins,
    bindingEdge: 'left',
    frame: {
      lineWidth: 0.7,
      innerOffset: 0,
      centeringMarks: true,
      zoneMarking: true,
      zoneColumns: 0,
      zoneRows: 0,
    },
    titleBlock: {
      width: 180,
      height: 56,
      position: 'bottom-right',
      layoutMode: 'grid',
      grid,
      cells: gridToAbsoluteCells(grid),
    },
    styles: {
      fontFamily: "'Microsoft YaHei', 'Noto Sans SC', 'PingFang SC', sans-serif",
      textStyles,
    },
    theme: { ...DEFAULT_THEME },
  }
}

export function createDefaultDocument(kind: 'gb' | 'simple' | 'minimal' = 'gb'): SheetDocument {
  return {
    schemaVersion: 2,
    template: createTemplate(kind),
  }
}

export type TemplatePresetKind = 'gb' | 'simple' | 'minimal'
export type TemplateKind = TemplatePresetKind | 'custom'

/** 按图签结构与字体样式判断当前属于哪个预设；改过任意一处即为 custom。 */
export function matchTemplateKind(template: SheetTemplate): TemplateKind {
  const current = stableStringify({
    titleBlock: template.titleBlock,
    styles: template.styles,
  })
  for (const kind of ['gb', 'simple', 'minimal'] as const) {
    const preset = createTemplate(kind, template.paper.size, template.paper.orientation)
    if (stableStringify({ titleBlock: preset.titleBlock, styles: preset.styles }) === current) {
      return kind
    }
  }
  return 'custom'
}

function normalizeRect(x: number, y: number, w: number, h: number): LayoutRect {
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) }
}

function resolveTitleBlockRect(template: SheetTemplate, frame: LayoutRect): LayoutRect {
  const tb = template.titleBlock
  const width = Math.min(tb.width, frame.w)
  const height = Math.min(tb.height, frame.h)
  let x = frame.x + frame.w - width
  let y = frame.y + frame.h - height
  if (tb.position === 'bottom-left') x = frame.x
  if (tb.position === 'top-right') y = frame.y
  if (tb.position === 'top-left') {
    x = frame.x
    y = frame.y
  }
  return normalizeRect(x, y, width, height)
}

function titleBlockScale(
  template: SheetTemplate,
  titleBlock: LayoutRect,
): { sx: number; sy: number } {
  return {
    sx: template.titleBlock.width > 0 ? Math.min(1, titleBlock.w / template.titleBlock.width) : 1,
    sy: template.titleBlock.height > 0 ? Math.min(1, titleBlock.h / template.titleBlock.height) : 1,
  }
}

function zoneCount(size: PaperSize, orientation: Orientation): { cols: number; rows: number } {
  if (size === 'A0' || size === 'A1')
    return orientation === 'landscape' ? { cols: 8, rows: 6 } : { cols: 6, rows: 8 }
  if (size === 'A2' || size === 'A3' || size === 'A3+1' || size === 'A3+1/2')
    return orientation === 'landscape' ? { cols: 6, rows: 4 } : { cols: 4, rows: 6 }
  return orientation === 'landscape' ? { cols: 4, rows: 3 } : { cols: 3, rows: 4 }
}

/**
 * 生成可直接渲染/导出的布局模型（单位 mm）。
 */
export function buildSheetLayout(template: SheetTemplate): SheetLayout {
  const paper = normalizeRect(0, 0, template.paper.width, template.paper.height)
  const { margins } = template
  const frame = normalizeRect(
    margins.left,
    margins.top,
    Math.max(0, paper.w - margins.left - margins.right),
    Math.max(0, paper.h - margins.top - margins.bottom),
  )
  const titleBlock = resolveTitleBlockRect(template, frame)
  const { sx, sy } = titleBlockScale(template, titleBlock)
  const textScale = Math.min(sx, sy)
  const shapes: LayoutShape[] = []
  const lines: LayoutLine[] = []
  const texts: LayoutText[] = []
  const cells: LayoutCell[] = []
  const ink = template.theme.ink
  const frameColor = template.theme.frame
  const muted = template.theme.muted
  const frameStandard = 'GB/T 14689-2008'
  const titleStandard = 'GB/T 10609.1-2008'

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
  lines.push({
    x1: 0,
    y1: 0,
    x2: paper.w,
    y2: 0,
    width: 0.2,
    color: template.theme.grid,
    semanticId: 'paper.border.top',
    name: '纸张边界',
    group: 'paper',
    layer: 'frame',
  })
  lines.push({
    x1: paper.w,
    y1: 0,
    x2: paper.w,
    y2: paper.h,
    width: 0.2,
    color: template.theme.grid,
    semanticId: 'paper.border.right',
    name: '纸张边界',
    group: 'paper',
    layer: 'frame',
  })
  lines.push({
    x1: paper.w,
    y1: paper.h,
    x2: 0,
    y2: paper.h,
    width: 0.2,
    color: template.theme.grid,
    semanticId: 'paper.border.bottom',
    name: '纸张边界',
    group: 'paper',
    layer: 'frame',
  })
  lines.push({
    x1: 0,
    y1: paper.h,
    x2: 0,
    y2: 0,
    width: 0.2,
    color: template.theme.grid,
    semanticId: 'paper.border.left',
    name: '纸张边界',
    group: 'paper',
    layer: 'frame',
  })

  // 图框
  const fw = Math.max(0.1, template.frame.lineWidth)
  lines.push({
    x1: frame.x,
    y1: frame.y,
    x2: frame.x + frame.w,
    y2: frame.y,
    width: fw,
    color: frameColor,
    semanticId: 'frame.top',
    name: '图框线',
    standard: frameStandard,
    group: 'frame.line',
    layer: 'frame',
  })
  lines.push({
    x1: frame.x + frame.w,
    y1: frame.y,
    x2: frame.x + frame.w,
    y2: frame.y + frame.h,
    width: fw,
    color: frameColor,
    semanticId: 'frame.right',
    name: '图框线',
    standard: frameStandard,
    group: 'frame.line',
    layer: 'frame',
  })
  lines.push({
    x1: frame.x + frame.w,
    y1: frame.y + frame.h,
    x2: frame.x,
    y2: frame.y + frame.h,
    width: fw,
    color: frameColor,
    semanticId: 'frame.bottom',
    name: '图框线',
    standard: frameStandard,
    group: 'frame.line',
    layer: 'frame',
  })
  lines.push({
    x1: frame.x,
    y1: frame.y + frame.h,
    x2: frame.x,
    y2: frame.y,
    width: fw,
    color: frameColor,
    semanticId: 'frame.left',
    name: '图框线',
    standard: frameStandard,
    group: 'frame.line',
    layer: 'frame',
  })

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

  // 图签外框
  lines.push({
    x1: titleBlock.x,
    y1: titleBlock.y,
    x2: titleBlock.x + titleBlock.w,
    y2: titleBlock.y,
    width: 0.5,
    color: frameColor,
    semanticId: 'titleBlock.border.top',
    name: '图签外框',
    standard: titleStandard,
    group: 'titleBlock.border',
    layer: 'title',
  })
  lines.push({
    x1: titleBlock.x + titleBlock.w,
    y1: titleBlock.y,
    x2: titleBlock.x + titleBlock.w,
    y2: titleBlock.y + titleBlock.h,
    width: 0.5,
    color: frameColor,
    semanticId: 'titleBlock.border.right',
    name: '图签外框',
    standard: titleStandard,
    group: 'titleBlock.border',
    layer: 'title',
  })
  lines.push({
    x1: titleBlock.x + titleBlock.w,
    y1: titleBlock.y + titleBlock.h,
    x2: titleBlock.x,
    y2: titleBlock.y + titleBlock.h,
    width: 0.5,
    color: frameColor,
    semanticId: 'titleBlock.border.bottom',
    name: '图签外框',
    standard: titleStandard,
    group: 'titleBlock.border',
    layer: 'title',
  })
  lines.push({
    x1: titleBlock.x,
    y1: titleBlock.y + titleBlock.h,
    x2: titleBlock.x,
    y2: titleBlock.y,
    width: 0.5,
    color: frameColor,
    semanticId: 'titleBlock.border.left',
    name: '图签外框',
    standard: titleStandard,
    group: 'titleBlock.border',
    layer: 'title',
  })

  for (const cell of resolveTitleBlockCells(template)) {
    const x = titleBlock.x + cell.x * sx
    const y = titleBlock.y + cell.y * sy
    const w = cell.w * sx
    const h = cell.h * sy
    const border = cell.border !== false
    if (border) {
      lines.push({
        x1: x,
        y1: y,
        x2: x + w,
        y2: y,
        width: 0.3,
        color: frameColor,
        semanticId: `titleBlock.cell.${cell.id}.border.top`,
        name: '单元格边框',
        standard: titleStandard,
        group: 'titleBlock.cellBorder',
        layer: 'title',
      })
      lines.push({
        x1: x + w,
        y1: y,
        x2: x + w,
        y2: y + h,
        width: 0.3,
        color: frameColor,
        semanticId: `titleBlock.cell.${cell.id}.border.right`,
        name: '单元格边框',
        standard: titleStandard,
        group: 'titleBlock.cellBorder',
        layer: 'title',
      })
      lines.push({
        x1: x + w,
        y1: y + h,
        x2: x,
        y2: y + h,
        width: 0.3,
        color: frameColor,
        semanticId: `titleBlock.cell.${cell.id}.border.bottom`,
        name: '单元格边框',
        standard: titleStandard,
        group: 'titleBlock.cellBorder',
        layer: 'title',
      })
      lines.push({
        x1: x,
        y1: y + h,
        x2: x,
        y2: y,
        width: 0.3,
        color: frameColor,
        semanticId: `titleBlock.cell.${cell.id}.border.left`,
        name: '单元格边框',
        standard: titleStandard,
        group: 'titleBlock.cellBorder',
        layer: 'title',
      })
    }
    const style =
      template.styles.textStyles[cell.textStyle ?? 'body'] ?? template.styles.textStyles.body!
    const fontFamily = cell.fontFamily ?? template.styles.fontFamily
    const fontSize = (cell.fontSize ?? style.fontSize) * textScale
    const bold = cell.bold ?? style.bold
    const align = cell.align ?? 'center'
    const valign = cell.valign ?? 'middle'
    const labelAlign = cell.labelAlign ?? align
    const valueAlign = cell.valueAlign ?? align
    const showLabel = cell.showLabel !== false && Boolean(cell.label)
    const value = cell.text ?? ''
    const hasBoth = showLabel && Boolean(value)
    const textXFor = (alignment: TextAlign): number =>
      alignment === 'left' ? x + 1.5 : alignment === 'right' ? x + w - 1.5 : x + w / 2
    const anchorFor = (alignment: TextAlign): TextAlign =>
      alignment === 'left' ? 'left' : alignment === 'right' ? 'right' : 'center'
    const labelTextX = textXFor(labelAlign)
    const valueTextX = textXFor(valueAlign)
    const labelAnchor = anchorFor(labelAlign)
    const valueAnchor = anchorFor(valueAlign)
    const linesOfText = wrapText(value, fontSize, Math.max(1, w - 3), fontFamily)
    const baseLabelFont =
      (template.styles.textStyles.label?.fontSize ?? Math.min(style.fontSize, 3.5)) * textScale
    const labelTextWidth = cell.label ? measureTextWidth(cell.label, baseLabelFont, fontFamily) : 0
    const labelFont =
      labelTextWidth > w - 3 && labelTextWidth > 0
        ? Math.max(1.8, (baseLabelFont * (w - 3)) / labelTextWidth)
        : baseLabelFont
    const labelWidth = cell.label ? measureTextWidth(cell.label, labelFont, fontFamily) : 0
    const valueWidth = measureTextWidth(value, fontSize, fontFamily)
    const inlineLabelAnchor: TextAlign = labelAnchor === valueAnchor ? 'left' : labelAnchor
    const inlineValueAnchor: TextAlign = labelAnchor === valueAnchor ? 'right' : valueAnchor
    const inlineLabelX = labelAnchor === valueAnchor ? x + 1.5 : labelTextX
    const inlineValueX = labelAnchor === valueAnchor ? x + w - 1.5 : valueTextX
    const canInline =
      hasBoth &&
      linesOfText.length === 1 &&
      h < labelFont + fontSize + 3.5 &&
      labelWidth + valueWidth + 4 <= w
    if (canInline) {
      texts.push({
        x: inlineLabelX,
        y: y + h / 2,
        text: cell.label!,
        fontSize: labelFont,
        fontFamily,
        anchor: inlineLabelAnchor,
        baseline: 'middle',
        bold: false,
        color: muted,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.label`,
        name: '单元格标签',
        standard: titleStandard,
        group: 'titleBlock.label',
        layer: 'text',
      })
      texts.push({
        x: inlineValueX,
        y: y + h / 2,
        text: value,
        fontSize,
        fontFamily,
        anchor: inlineValueAnchor,
        baseline: 'middle',
        bold,
        color: ink,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.value`,
        name: '用户文字',
        standard: titleStandard,
        group: 'titleBlock.value',
        layer: 'text',
      })
    } else if (hasBoth) {
      texts.push({
        x: labelTextX,
        y: y + 1.5,
        text: cell.label!,
        fontSize: labelFont,
        fontFamily,
        anchor: labelAnchor,
        baseline: 'top',
        bold: false,
        color: muted,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.label`,
        name: '单元格标签',
        standard: titleStandard,
        group: 'titleBlock.label',
        layer: 'text',
      })
      const valueCenterY = y + labelFont + (h - labelFont) / 2
      const startY = valueCenterY + (linesOfText.length > 1 ? -fontSize * 0.2 : 0)
      linesOfText.forEach((line, index) => {
        texts.push({
          x: valueTextX,
          y: startY + index * fontSize * style.lineHeight,
          text: line,
          fontSize,
          fontFamily,
          anchor: valueAnchor,
          baseline: 'middle',
          bold,
          color: ink,
          cellId: cell.id,
          semanticId: `titleBlock.cell.${cell.id}.value`,
          name: '用户文字',
          standard: titleStandard,
          group: 'titleBlock.value',
          layer: 'text',
        })
      })
    } else if (showLabel && !value) {
      texts.push({
        x: labelTextX,
        y: y + h / 2,
        text: cell.label!,
        fontSize: labelFont,
        fontFamily,
        anchor: labelAnchor,
        baseline: 'middle',
        bold: false,
        color: muted,
        cellId: cell.id,
        semanticId: `titleBlock.cell.${cell.id}.label`,
        name: '单元格标签',
        standard: titleStandard,
        group: 'titleBlock.label',
        layer: 'text',
      })
    } else {
      const startY = y + h / 2 - ((linesOfText.length - 1) * fontSize * style.lineHeight) / 2
      linesOfText.forEach((line, index) => {
        texts.push({
          x: valueTextX,
          y: startY + index * fontSize * style.lineHeight,
          text: line,
          fontSize,
          fontFamily,
          anchor: valueAnchor,
          baseline: 'middle',
          bold,
          color: ink,
          cellId: cell.id,
          semanticId: `titleBlock.cell.${cell.id}.value`,
          name: '用户文字',
          standard: titleStandard,
          group: 'titleBlock.value',
          layer: 'text',
        })
      })
    }
    cells.push({
      id: cell.id,
      x,
      y,
      w,
      h,
      label: cell.label,
      text: cell.text,
      textStyle: cell.textStyle,
      fontFamily,
      fontSize: cell.fontSize,
      bold: cell.bold,
      align,
      valign,
      border,
      gridRow: cell.gridRow,
      gridCol: cell.gridCol,
      gridRowSpan: cell.gridRowSpan,
      gridColSpan: cell.gridColSpan,
    })
  }

  return {
    paper,
    frame,
    titleBlock,
    shapes,
    lines,
    texts,
    cells,
    fontSizes: recommendedFontSizes(template.paper.size),
  }
}

export function validateTemplate(template: SheetTemplate): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const dims = template.paper
  if (dims.width <= 0 || dims.height <= 0) {
    issues.push({ severity: 'error', message: '纸张尺寸必须大于 0', path: 'paper' })
  }
  if (template.margins.left + template.margins.right >= dims.width) {
    issues.push({ severity: 'error', message: '左右边距之和超过纸张宽度', path: 'margins' })
  }
  if (template.margins.top + template.margins.bottom >= dims.height) {
    issues.push({ severity: 'error', message: '上下边距之和超过纸张高度', path: 'margins' })
  }
  const frameW = dims.width - template.margins.left - template.margins.right
  const frameH = dims.height - template.margins.top - template.margins.bottom
  if (template.titleBlock.width > frameW + 0.01) {
    issues.push({
      severity: 'warning',
      message: `图签宽度 ${template.titleBlock.width}mm 超过图框宽度 ${frameW.toFixed(1)}mm，将按图框缩放`,
      path: 'titleBlock.width',
    })
  }
  if (template.titleBlock.height > frameH + 0.01) {
    issues.push({
      severity: 'warning',
      message: `图签高度 ${template.titleBlock.height}mm 超过图框高度 ${frameH.toFixed(1)}mm，将按图框缩放`,
      path: 'titleBlock.height',
    })
  }
  const ids = new Set<string>()
  const minFont = recommendedFontSizes(template.paper.size).min
  const resolvedCells = resolveTitleBlockCells(template)
  for (const cell of resolvedCells) {
    if (ids.has(cell.id)) {
      issues.push({ severity: 'error', message: `单元格 ID 重复：${cell.id}`, cellId: cell.id })
    }
    ids.add(cell.id)
    if (
      cell.x < -0.01 ||
      cell.y < -0.01 ||
      cell.x + cell.w > template.titleBlock.width + 0.01 ||
      cell.y + cell.h > template.titleBlock.height + 0.01
    ) {
      issues.push({
        severity: 'warning',
        message: `单元格“${cell.label ?? cell.id}”超出图签范围`,
        cellId: cell.id,
      })
    }
    if (cell.w <= 0 || cell.h <= 0) {
      issues.push({
        severity: 'error',
        message: `单元格“${cell.label ?? cell.id}”宽高必须大于 0`,
        cellId: cell.id,
      })
    }
    const style =
      template.styles.textStyles[cell.textStyle ?? 'body'] ?? template.styles.textStyles.body!
    const fontSize = cell.fontSize ?? style.fontSize
    if (fontSize < minFont - 0.01) {
      issues.push({
        severity: 'warning',
        message: `单元格“${cell.label ?? cell.id}”字高 ${fontSize}mm 低于 ${template.paper.size} 建议最小值 ${minFont}mm`,
        cellId: cell.id,
      })
    }
    const text = cell.text ?? cell.label ?? ''
    if (
      text &&
      measureTextWidth(text, fontSize, cell.fontFamily ?? template.styles.fontFamily) > cell.w - 2
    ) {
      issues.push({
        severity: 'warning',
        message: `单元格“${cell.label ?? cell.id}”文字可能溢出`,
        cellId: cell.id,
      })
    }
  }
  if (template.titleBlock.layoutMode === 'grid') {
    const grid = template.titleBlock.grid
    if (!grid || !grid.columns.length || !grid.rows.length) {
      issues.push({ severity: 'error', message: '网格模式下缺少行列定义', path: 'titleBlock.grid' })
    } else {
      const totalW = grid.columns.reduce((sum, track) => sum + track.size, 0)
      const totalH = grid.rows.reduce((sum, track) => sum + track.size, 0)
      if (Math.abs(totalW - template.titleBlock.width) > 0.5) {
        issues.push({
          severity: 'warning',
          message: `网格列宽合计 ${totalW.toFixed(1)}mm 与图签宽度 ${template.titleBlock.width}mm 不一致`,
          path: 'titleBlock.grid.columns',
        })
      }
      if (Math.abs(totalH - template.titleBlock.height) > 0.5) {
        issues.push({
          severity: 'warning',
          message: `网格行高合计 ${totalH.toFixed(1)}mm 与图签高度 ${template.titleBlock.height}mm 不一致`,
          path: 'titleBlock.grid.rows',
        })
      }
      for (const cell of grid.cells) {
        if (
          cell.row < 0 ||
          cell.col < 0 ||
          cell.row + cell.rowSpan > grid.rows.length ||
          cell.col + cell.colSpan > grid.columns.length
        ) {
          issues.push({
            severity: 'warning',
            message: `网格单元格“${cell.label ?? cell.id}”超出网格范围`,
            cellId: cell.id,
          })
        }
        if (cell.rowSpan <= 0 || cell.colSpan <= 0) {
          issues.push({
            severity: 'error',
            message: `网格单元格“${cell.label ?? cell.id}”行列跨度必须大于 0`,
            cellId: cell.id,
          })
        }
      }
      for (let i = 0; i < grid.cells.length; i += 1) {
        for (let j = i + 1; j < grid.cells.length; j += 1) {
          const a = grid.cells[i]!
          const b = grid.cells[j]!
          const overlap =
            a.row < b.row + b.rowSpan &&
            a.row + a.rowSpan > b.row &&
            a.col < b.col + b.colSpan &&
            a.col + a.colSpan > b.col
          if (overlap) {
            issues.push({
              severity: 'error',
              message: `网格单元格“${a.label ?? a.id}”与“${b.label ?? b.id}”重叠`,
              cellId: a.id,
            })
          }
        }
      }
    }
  }
  return issues
}

/** 把加长图幅强制归一到横版，兼容旧草稿或外部 JSON。 */
export function normalizePaperOrientation(template: SheetTemplate): void {
  if (!isLandscapeOnlyPaper(template.paper.size)) return
  const dims = paperDimensions(template.paper.size, 'landscape')
  template.paper.orientation = 'landscape'
  template.paper.width = dims.width
  template.paper.height = dims.height
}
