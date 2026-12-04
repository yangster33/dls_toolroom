/**
 * 屏幕尺度层：把"屏幕像素"换算成世界单位，供画布内屏幕恒定型图元使用。
 *
 * 实测结论（Chromium 147，用三种 ViewBox 倍率逐像素量虚线段长，见
 * `plan/2026-11-17-tool28-canvas-scale-and-geometry-plan.md` §1.1）：
 *
 * - `vector-effect="non-scaling-stroke"` 只把 **线宽** 固定在屏幕空间；
 * - 带 nss 的元素，`stroke-dasharray` 按 **屏幕像素** 解释（8 / 8 / 8 恒定）；
 * - 不带 nss 的元素，`stroke-dasharray` 按 **世界单位** 解释（8 / 16 / 32 随缩放变长）。
 *
 * 因此本文件给出两条互斥的换算路径：
 *
 * - nss 元素 → 虚线用 {@link dashScreen}（屏幕常量，禁止再乘 scale）；
 * - 非 nss 元素 → 几何尺寸用 {@link ScreenSpace.px}（世界单位，随缩放补偿）。
 *
 * 曾经把两条路径叠在一起（nss + dash × scale），得到反向补偿：缩小视图时段长
 * 可达上百像素，比柱边/楼梯边还长，整条边渲染成实线；放大时段长缩到 2 px，
 * 看着像点线。这正是"预览图放大是虚线、缩小是实线"的根因。
 */

/** 画布未测量时的兜底倍数，避免 `viewW / max(1, 0)` 把虚线炸成整条实线。 */
export const FALLBACK_SCREEN_SCALE = 1

/** `scale` 下限：再小就意味着 1 屏幕像素跨越 50 mm，没有实际意义。 */
export const MIN_SCREEN_SCALE = 0.02

export interface ScreenSpace {
  /** 世界单位 / 屏幕像素 */
  readonly scale: number
  /** 画布是否已量到有效宽度 */
  readonly canvasMeasured: boolean
  /** 屏幕像素 → 世界单位 */
  px(value: number): number
  /** 屏幕恒定的虚线（配合 `non-scaling-stroke`） */
  dash(visible: number, gap: number): string
  /** 屏幕恒定的命中带宽（世界单位，用于透明粗线命中） */
  hit(width: number): number
}

/** 与缩放无关的虚线字面量：只给 `non-scaling-stroke` 元素用。 */
export function dashScreen(visible: number, gap: number): string {
  const safeVisible = Number.isFinite(visible) ? Math.max(0.1, visible) : 1
  const safeGap = Number.isFinite(gap) ? Math.max(0, gap) : 0
  return `${round(safeVisible)} ${round(safeGap)}`
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * 由视图宽（世界单位）与画布像素宽求 `scale`。
 * 画布未测量（宽高为 0，例如初次渲染、面板折叠）时返回兜底值。
 */
export function screenScaleOf(
  viewWidth: number,
  canvasWidth: number,
): {
  scale: number
  canvasMeasured: boolean
} {
  const width = Number.isFinite(viewWidth) ? Math.max(1, viewWidth) : 1
  const canvas = Number.isFinite(canvasWidth) ? canvasWidth : 0
  if (canvas <= 0) return { scale: FALLBACK_SCREEN_SCALE, canvasMeasured: false }
  return { scale: Math.min(1e6, Math.max(MIN_SCREEN_SCALE, width / canvas)), canvasMeasured: true }
}

export function createScreenSpace(scale: number, canvasMeasured = true): ScreenSpace {
  const safeScale = Number.isFinite(scale)
    ? Math.min(1e6, Math.max(MIN_SCREEN_SCALE, scale))
    : FALLBACK_SCREEN_SCALE
  return {
    scale: safeScale,
    canvasMeasured,
    px(value: number): number {
      return Number.isFinite(value) ? value * safeScale : 0
    },
    dash(visible: number, gap: number): string {
      return dashScreen(visible, gap)
    },
    hit(width: number): number {
      return Number.isFinite(width) ? Math.max(1, width) * safeScale : safeScale
    },
  }
}
