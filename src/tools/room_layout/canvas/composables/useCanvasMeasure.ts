/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 尺子/量角器：已点、实时预览与图层几何。 */
import { computed, ref } from 'vue'
import type { Point } from '../../types'
import { angleMeasure, arcPolyline, bisector, distanceMeasure } from '../../model/measure'
import { formatLength } from '../geometry/primitives'

export function useCanvasMeasure(props: any, d: Record<string, any>) {
  const { screen, hoverPoint, formatLength } = d
  const measurePoints = ref<Point[]>([])

  const measureLimit = computed(() => (props.tool === 'measure' ? 2 : 3))

  const measureResult = computed(() => {
    const points = measurePoints.value
    if (props.tool === 'measure' && points.length >= 2) {
      const [a, b] = points as [Point, Point]
      return { kind: 'distance' as const, ...distanceMeasure(a, b), points: [a, b] as Point[] }
    }
    if (props.tool === 'measure-angle' && points.length >= 3) {
      const [a, vertex, c] = points as [Point, Point, Point]
      return {
        kind: 'angle' as const,
        ...angleMeasure(a, vertex, c),
        points: [a, vertex, c] as Point[],
      }
    }
    return null
  })

  /** 还没点完时的实时读数：尺子第一点后量长度，量角器第二点后量夹角 */
  const measurePreview = computed(() => {
    const points = measurePoints.value
    const hover = hoverPoint.value
    if (!hover || points.length === 0) return null

    const readLength = (a: Point, b: Point) => {
      const measured = distanceMeasure(a, b)
      const length = measured.length || 1
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
      const gap = screen.value.px(12)
      return {
        rays: [{ start: a, end: b }],
        arc: null as Point[] | null,
        label: `${formatLength(measured.length)} · ${measured.angle.toFixed(1)}°`,
        labelAt: { x: mid.x + normal.x * gap, y: mid.y + normal.y * gap },
      }
    }

    if (props.tool === 'measure' && points.length === 1) {
      return readLength(points[0]!, hover)
    }
    if (props.tool === 'measure-angle') {
      if (points.length === 1) return readLength(points[0]!, hover)
      if (points.length === 2) {
        const [a, vertex] = points as [Point, Point]
        const measured = angleMeasure(a, vertex, hover)
        const radius = screen.value.px(20)
        const dir = bisector(measured.fromDeg, measured.toDeg)
        return {
          rays: [
            { start: vertex, end: a },
            { start: vertex, end: hover },
          ],
          arc: arcPolyline(vertex.x, vertex.y, radius, measured.fromDeg, measured.toDeg),
          label: `${measured.angle.toFixed(1)}°`,
          labelAt: {
            x: vertex.x + dir.x * screen.value.px(30),
            y: vertex.y + dir.y * screen.value.px(30),
          },
        }
      }
    }
    return null
  })

  /** 测量图层几何：射线、弧、文字位置（屏幕尺度） */
  const measureGeometry = computed(() => {
    const result = measureResult.value
    if (!result) return null
    if (result.kind === 'distance') {
      const [a, b] = result.points as [Point, Point]
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const length = result.length || 1
      const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
      return {
        kind: 'distance' as const,
        rays: [{ start: a, end: b }],
        arc: null as Point[] | null,
        label: `${formatLength(result.length)} · ${result.angle.toFixed(1)}°`,
        labelAt: {
          x: mid.x + normal.x * screen.value.px(12),
          y: mid.y + normal.y * screen.value.px(12),
        },
      }
    }
    const [a, vertex, c] = result.points as [Point, Point, Point]
    const radius = screen.value.px(20)
    const dir = bisector(result.fromDeg, result.toDeg)
    return {
      kind: 'angle' as const,
      rays: [
        { start: vertex, end: a },
        { start: vertex, end: c },
      ],
      arc: arcPolyline(vertex.x, vertex.y, radius, result.fromDeg, result.toDeg),
      label: `${result.angle.toFixed(1)}°`,
      labelAt: {
        x: vertex.x + dir.x * screen.value.px(30),
        y: vertex.y + dir.y * screen.value.px(30),
      },
    }
  })

  /** 房间每条边（起点/终点/序号），供边命中层与拖拽使用 */

  return {
    measurePoints,
    measureLimit,
    measureResult,
    measurePreview,
    measureGeometry,
  }
}

