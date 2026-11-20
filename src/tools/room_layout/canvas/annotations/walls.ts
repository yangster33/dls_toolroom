import type { DimensionGeometry } from '../../model/dimensions'
import { linearDimension } from '../../model/dimensions'
import type { Point } from '../../types'
import { bboxOfPoints } from '../../model/geom'

type CanvasDimension = DimensionGeometry & { major?: boolean; redundant?: boolean }

export function buildWallDimensions(
  outline: Point[],
  px: (value: number) => number,
  formatLength: (value: number) => string,
): CanvasDimension[] {
  if (outline.length < 2) return []
  const centroid = {
    x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
    y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length,
  }
  const bounds = bboxOfPoints(outline)
  return outline.map((startPoint, index) => {
    const endPoint = outline[(index + 1) % outline.length]!
    const mid = { x: (startPoint.x + endPoint.x) / 2, y: (startPoint.y + endPoint.y) / 2 }
    const horizontal = Math.abs(endPoint.y - startPoint.y) < 1
    const vertical = Math.abs(endPoint.x - startPoint.x) < 1
    const length = Math.hypot(endPoint.x - startPoint.x, endPoint.y - startPoint.y)
    const redundant =
      (horizontal &&
        Math.abs(length - bounds.width) < 1 &&
        (Math.abs(startPoint.y - bounds.minY) < 1 || Math.abs(startPoint.y - bounds.maxY) < 1)) ||
      (vertical &&
        Math.abs(length - bounds.height) < 1 &&
        (Math.abs(startPoint.x - bounds.minX) < 1 || Math.abs(startPoint.x - bounds.maxX) < 1))
    return {
      ...linearDimension({
        key: `dim-${index}`,
        start: startPoint,
        end: endPoint,
        offset: px(20),
        beyond: px(4),
        arrowSize: px(7),
        textGap: px(8),
        label: formatLength(length),
        toward: { x: mid.x + (centroid.x - mid.x), y: mid.y + (centroid.y - mid.y) },
      }),
      redundant,
    }
  })
}

export function stairLabel(
  stair: { label: string; fromLevelId: string; toLevelId: string },
  levels: Array<{ id: string; name: string }>,
): string {
  const from = levels.find((level) => level.id === stair.fromLevelId)
  const to = levels.find((level) => level.id === stair.toLevelId)
  return `${stair.label} ${from?.name ?? ''}→${to?.name ?? ''}`.trim()
}
