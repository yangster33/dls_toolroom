/**
 * 网格：吸附粒度与渲染粒度分离。
 *
 * 旧实现里 `gridStep` 由视野宽度分档（5000/1000/500/100），又直接喂给吸附，
 * 等于"缩放一下，拖动吸附的粒度就变了"。这里拆成两个量：
 *
 * - `snapGrid`：用户设定的吸附步长（mm），恒定，与缩放无关，存 localStorage；
 * - `renderGridStep`：`snapGrid × 渲染倍数`，倍数从 {1,2,5,10} 里挑，让屏幕
 *   间距尽量接近 {@link TARGET_GRID_PX}，只影响画网格线。
 *
 * 纯函数，便于单测。
 */

/** 可选的吸附步长（mm）；600 对应机房常用 600 地板砖。 */
export const SNAP_GRID_PRESETS = [50, 100, 200, 300, 600, 1000] as const

export const DEFAULT_SNAP_GRID = 100

/** 网格线目标屏幕间距（px） */
export const TARGET_GRID_PX = 24

/** 渲染倍数候选 */
export const GRID_FACTORS = [1, 2, 5, 10] as const

/**
 * 选渲染倍数：在 `snapGrid × factor` 的屏幕间距里挑最接近目标的档。
 * `pxPerUnit` 是"世界单位 / 屏幕像素"（即 screenScale 的 scale）。
 */
export function pickRenderFactor(
  snapGrid: number,
  pxPerUnit: number,
  targetPx = TARGET_GRID_PX,
): number {
  const grid = Number.isFinite(snapGrid) && snapGrid > 0 ? snapGrid : DEFAULT_SNAP_GRID
  const scale = Number.isFinite(pxPerUnit) && pxPerUnit > 0 ? pxPerUnit : 1
  const target = Number.isFinite(targetPx) && targetPx > 0 ? targetPx : TARGET_GRID_PX
  // 需要的倍数：grid × factor / scale ≈ target  →  factor ≈ target × scale / grid
  const ideal = Math.max(1e-9, (target * scale) / grid)
  let best: number = GRID_FACTORS[0]
  let bestError = Number.POSITIVE_INFINITY
  for (const factor of GRID_FACTORS) {
    // 用对数比而不是线性差：1→2 与 5→10 的视觉权重相同
    const error = Math.abs(Math.log(factor / ideal))
    if (error < bestError) {
      bestError = error
      best = factor
    }
  }
  return best
}

/** 渲染网格步长（mm）：snapGrid 的整数倍。 */
export function renderGridStep(
  snapGrid: number,
  pxPerUnit: number,
  targetPx = TARGET_GRID_PX,
): number {
  const grid = Number.isFinite(snapGrid) && snapGrid > 0 ? snapGrid : DEFAULT_SNAP_GRID
  return Math.max(1, Math.round(grid * pickRenderFactor(grid, pxPerUnit, targetPx)))
}

/** 归一化用户输入的吸附步长。 */
export function normalizeSnapGrid(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return DEFAULT_SNAP_GRID
  return Math.min(5000, Math.max(10, Math.round(numeric)))
}
