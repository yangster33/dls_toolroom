import type { Point } from '../../types'
import { angleMeasure, arcPolyline, bisector } from '../../model/measure'
import { readableAngle } from '../../model/dimensions'
import { pointsAttr } from '../geometry/primitives'

export interface AngleLabel {
  key: string
  text: Point
  transform: string
  label: string
}

export function buildAngleLabels(outline: Point[], px: (value: number) => number): AngleLabel[] {
  if (outline.length < 2) return []
  const centroid = {
    x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
    y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length,
  }
  const items: Array<{ key: string; text: Point; transform: string; label: string }> = []

  // 边方位角：沿外法线屏幕 12 px 处，文字随边旋转
  outline.forEach((start, index) => {
    const end = outline[(index + 1) % outline.length]!
    const dx = end.x - start.x
    const dy = end.y - start.y
    const length = Math.hypot(dx, dy)
    if (length < 1) return
    let normalX = dy / length
    let normalY = -dx / length
    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
    if ((mid.x - centroid.x) * normalX + (mid.y - centroid.y) * normalY < 0) {
      normalX = -normalX
      normalY = -normalY
    }
    const gap = px(12)
    const text = { x: mid.x + normalX * gap, y: mid.y + normalY * gap }
    const raw = (Math.atan2(dy, dx) * 180) / Math.PI
    items.push({
      key: `edge-angle-${index}`,
      text,
      transform: `rotate(${readableAngle(raw).toFixed(1)} ${text.x} ${text.y})`,
      label: `${((raw + 360) % 360).toFixed(1)}°`,
    })
  })

  // 顶点内角：文字放在角平分线上，圆弧由 angleArcs 负责
  outline.forEach((vertex, index) => {
    const previous = outline[(index - 1 + outline.length) % outline.length]!
    const next = outline[(index + 1) % outline.length]!
    const measured = angleMeasure(previous, vertex, next)
    if (measured.armA < 1 || measured.armC < 1) return
    const dir = bisector(measured.fromDeg, measured.toDeg)
    const gap = px(30)
    const text = { x: vertex.x + dir.x * gap, y: vertex.y + dir.y * gap }
    items.push({
      key: `vertex-angle-${index}`,
      text,
      transform: `rotate(${readableAngle((measured.fromDeg + measured.toDeg) / 2).toFixed(1)} ${text.x} ${text.y})`,
      label: `${measured.angle.toFixed(1)}°`,
    })
  })

  return items
}

export function buildAngleArcs(
  outline: Point[],
  px: (value: number) => number,
): Array<{ key: string; points: string }> {
  if (outline.length < 3) return []
  const radius = px(18)
  const arcs: Array<{ key: string; points: string }> = []
  outline.forEach((vertex, index) => {
    const previous = outline[(index - 1 + outline.length) % outline.length]!
    const next = outline[(index + 1) % outline.length]!
    const measured = angleMeasure(previous, vertex, next)
    if (measured.armA < 1 || measured.armC < 1) return
    arcs.push({
      key: `angle-arc-${index}`,
      points: pointsAttr(arcPolyline(vertex.x, vertex.y, radius, measured.fromDeg, measured.toDeg)),
    })
  })
  return arcs
}
