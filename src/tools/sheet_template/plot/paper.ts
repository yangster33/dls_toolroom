/**
 * 幅面、边距与推荐字高：GB/T 14689 幅面表、装订边、GB/T 14691 字高系列。
 *
 * 纯函数 + 常量，不依赖 vue；上层模板工厂与布局引擎共用同一份数据。
 */
import type {
  BindingEdge,
  FontSizeSet,
  Margins,
  Orientation,
  PaperSize,
  PaperSpec,
  SheetTemplate,
} from './types/model'

/** ISO 216 / GB/T 14689 基本幅面，竖向；A3+1、A3+1/2 为工程加长横版。 */
export const PAPER_SIZES: Record<Exclude<PaperSize, 'custom'>, PaperSpec> = {
  A0: { portrait: [841, 1189] },
  A1: { portrait: [594, 841] },
  A2: { portrait: [420, 594] },
  A3: { portrait: [297, 420] },
  A4: { portrait: [210, 297] },
  A5: { portrait: [148, 210] },
  'A3+1': { portrait: [297, 840], landscape: [840, 297], landscapeOnly: true },
  'A3+1/2': { portrait: [297, 630], landscape: [630, 297], landscapeOnly: true },
}

/** 加长幅面只有横版，避免 UI / JSON 出现竖版歧义。 */
export function isLandscapeOnlyPaper(size: PaperSize): boolean {
  return size === 'A3+1' || size === 'A3+1/2'
}

/** GB/T 14691 常用字高系列，mm。 */
export const TEXT_HEIGHT_SERIES: readonly number[] = [1.8, 2.5, 3.5, 5, 7, 10, 14, 20]

/**
 * 图幅 → 建议字高（工程默认值，可在模板中覆盖）。
 * 最终以 GB/T 14691 和企业标准为准。
 */
export const FONT_SIZE_TABLE: Record<Exclude<PaperSize, 'custom'>, FontSizeSet> = {
  A0: { title: 10, body: 7, note: 5, min: 3.5 },
  A1: { title: 7, body: 5, note: 3.5, min: 2.5 },
  A2: { title: 7, body: 5, note: 3.5, min: 2.5 },
  A3: { title: 5, body: 3.5, note: 2.5, min: 1.8 },
  A4: { title: 5, body: 3.5, note: 2.5, min: 1.8 },
  A5: { title: 3.5, body: 2.5, note: 1.8, min: 1.8 },
  'A3+1': { title: 5, body: 3.5, note: 2.5, min: 1.8 },
  'A3+1/2': { title: 5, body: 3.5, note: 2.5, min: 1.8 },
}

export function paperDimensions(
  size: PaperSize,
  orientation: Orientation,
  custom?: { width: number; height: number },
): { width: number; height: number } {
  if (size === 'custom') {
    const w = custom?.width ?? 420
    const h = custom?.height ?? 297
    return orientation === 'landscape'
      ? { width: Math.max(w, h), height: Math.min(w, h) }
      : { width: Math.min(w, h), height: Math.max(w, h) }
  }
  const spec = PAPER_SIZES[size]
  if (spec.landscapeOnly && spec.landscape) {
    return { width: spec.landscape[0], height: spec.landscape[1] }
  }
  const [w, h] = spec.portrait
  return orientation === 'landscape' ? { width: h, height: w } : { width: w, height: h }
}

export function defaultMargins(
  size: PaperSize,
  bindingEdge: BindingEdge = 'left',
  binding = 25,
): Margins {
  const other = size === 'A4' || size === 'A5' ? 5 : 10
  return {
    binding,
    top: other,
    right: bindingEdge === 'right' ? binding : other,
    bottom: other,
    left: bindingEdge === 'left' ? binding : other,
  }
}

export function recommendedFontSizes(size: PaperSize): FontSizeSet {
  if (size === 'custom') return { title: 7, body: 5, note: 3.5, min: 2.5 }
  return { ...FONT_SIZE_TABLE[size] }
}

export function snapToSeries(value: number): number {
  return TEXT_HEIGHT_SERIES.reduce((best, candidate) =>
    Math.abs(candidate - value) < Math.abs(best - value) ? candidate : best,
  )
}

export function formatPaper(
  size: PaperSize,
  orientation: Orientation,
  width: number,
  height: number,
): string {
  return `${size} ${orientation === 'landscape' ? '横版' : '竖版'} ${width}×${height}mm`
}

/** 把加长图幅强制归一到横版，兼容旧草稿或外部 JSON。 */
export function normalizePaperOrientation(template: SheetTemplate): void {
  if (!isLandscapeOnlyPaper(template.paper.size)) return
  const dims = paperDimensions(template.paper.size, 'landscape')
  template.paper.orientation = 'landscape'
  template.paper.width = dims.width
  template.paper.height = dims.height
}
