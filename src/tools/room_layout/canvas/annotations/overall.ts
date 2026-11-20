import type { DimensionGeometry } from '../../model/dimensions'
import { linearDimension } from '../../model/dimensions'
import { formatLength } from '../geometry/primitives'

type CanvasDimension = DimensionGeometry & { major?: boolean; redundant?: boolean }

export function buildOverallDimensions(
  bbox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number },
  px: (value: number) => number,
): CanvasDimension[] {
  if (!(bbox.width > 0) || !(bbox.height > 0)) return []
  const inner = { x: bbox.minX + bbox.width / 2, y: bbox.minY + bbox.height / 2 }
  const gap = px(54)
  return [
    {
      ...linearDimension({
        key: 'overall-width',
        start: { x: bbox.minX, y: bbox.minY },
        end: { x: bbox.maxX, y: bbox.minY },
        offset: gap,
        beyond: px(5),
        arrowSize: px(8),
        textGap: px(10),
        label: formatLength(bbox.width),
        toward: inner,
      }),
      major: true,
    },
    {
      ...linearDimension({
        key: 'overall-depth',
        start: { x: bbox.minX, y: bbox.minY },
        end: { x: bbox.minX, y: bbox.maxY },
        offset: gap,
        beyond: px(5),
        arrowSize: px(8),
        textGap: px(10),
        label: formatLength(bbox.height),
        toward: inner,
      }),
      major: true,
    },
  ]
}

export function buildScaleBar(
  rect: { x: number; y: number; w: number; h: number },
  px: (value: number) => number,
): { x1: number; y1: number; x2: number; tickHalf: number; labelGap: number; label: string } {
  const candidates = [500, 1000, 2000, 5000, 10000, 20000, 50000]
  const target = rect.w / 8
  const length = candidates.reduce((best, candidate) =>
    Math.abs(candidate - target) < Math.abs(best - target) ? candidate : best,
  )
  // 左下角（视图控件上方），右下角留给指北针
  const x1 = rect.x + rect.w * 0.03
  const y1 = rect.y + rect.h * 0.86
  return {
    x1,
    y1,
    x2: x1 + length,
    // 刻度半长与文字偏移按屏幕像素换算，缩放视图时比例尺不跟着变形
    tickHalf: px(4),
    labelGap: px(9),
    label: formatLength(length),
  }
}
