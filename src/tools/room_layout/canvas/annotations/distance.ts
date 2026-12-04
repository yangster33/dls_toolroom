import type { DimensionGeometry } from '../../model/dimensions'
import type { BBox, LayoutScene } from '../../model/types'
import type { Point, Rect } from '../../types'
import { directionOf, linearDimension } from '../../model/dimensions'
import { nearestWallEdge } from '../../model/levels'
import { formatMm, closestOnRect, sameRect, gapBetween } from '../geometry/primitives'
export function buildDistanceDimensions(input: {
  showDimensions: boolean
  scene: LayoutScene
  roomCenter: Point
  selection: string | null
  selectedIds: string[]
  drag: { type: string; id?: string } | null
  tool: string
  findPose: (id: string, tag?: string) => { rect: Rect; angle: number; origin: Point } | null
  findRect: (id: string) => Rect | null
  boxOf: (rect: Rect, angle: number) => BBox
  columns: Array<{ rect: Rect }>
  pairGap: (
    a: { id: string; rect: Rect; rotation: number },
    b: { id: string; rect: Rect; rotation: number },
  ) => { x: number; y: number }
  px: (value: number) => number
  openingPreview: { point: Point; angle: number; width: number; valid: boolean } | null
  previewRect: { item: { angle: number; origin: Point }; rect: Rect } | null
  ghostRect: { rect: Rect; rotation: number } | null
  previewTrayPoints: Point[] | null
  selectedPose: { rect: Rect; angle: number; origin: Point } | null
  subjectBox: { box: BBox; exclude: Set<string> } | null
}): DimensionGeometry[] {
  const {
    showDimensions,
    scene,
    roomCenter,
    selection,
    selectedIds,
    drag,
    findPose,
    findRect,
    boxOf,
    pairGap,
    columns,
    px,
    openingPreview,
    subjectBox,
  } = input
  if (!showDimensions) return []
  const dims: DimensionGeometry[] = []
  const outline = scene.outline
  const centroid = roomCenter

  const pushWallRun = (
    key: string,
    start: Point,
    end: Point,
    label: string,
    layer: number,
    toward: Point,
  ): void => {
    if (Math.hypot(end.x - start.x, end.y - start.y) < 50) return
    dims.push(
      linearDimension({
        key,
        start,
        end,
        offset: px(16 + layer * 14),
        beyond: px(3),
        arrowSize: px(5.5),
        textGap: px(7),
        label,
        toward,
      }),
    )
  }

  // 1) 门窗预览：沿墙的墙角/洞口净距
  const preview = openingPreview
  if (preview) {
    const edge = nearestWallEdge(outline, preview.point)
    if (edge) {
      const edgeStart = outline[edge.index]!
      const edgeEnd = outline[(edge.index + 1) % outline.length]!
      const dir = directionOf(edgeStart, edgeEnd)
      const along = (offsetMm: number): Point => ({
        x: edge.point.x + dir.x * offsetMm,
        y: edge.point.y + dir.y * offsetMm,
      })
      const half = preview.width / 2
      const centerAlong = edge.t * edge.length
      const leftPoint = along(-half)
      const rightPoint = along(half)
      const leftRun = centerAlong - half
      const rightRun = (1 - edge.t) * edge.length - half
      pushWallRun(
        'dist-open-left',
        edgeStart,
        leftPoint,
        `距左角 ${formatMm(leftRun)}`,
        0,
        centroid,
      )
      pushWallRun(
        'dist-open-right',
        rightPoint,
        edgeEnd,
        `距右角 ${formatMm(rightRun)}`,
        1,
        centroid,
      )

      let nearest: { gap: number; start: Point; end: Point; side: -1 | 1 } | null = null
      for (const other of scene.openings) {
        const otherEdge = nearestWallEdge(outline, other.point)
        if (!otherEdge || otherEdge.index !== edge.index) continue
        const otherLeft = otherEdge.t * edge.length - other.width / 2
        const otherRight = otherEdge.t * edge.length + other.width / 2
        const currentLeft = centerAlong - half
        const currentRight = centerAlong + half
        if (otherRight <= currentLeft) {
          const gap = currentLeft - otherRight
          if (!nearest || gap < nearest.gap) {
            nearest = { gap, start: along(otherRight - centerAlong), end: leftPoint, side: -1 }
          }
        } else if (otherLeft >= currentRight) {
          const gap = otherLeft - currentRight
          if (!nearest || gap < nearest.gap) {
            nearest = { gap, start: rightPoint, end: along(otherLeft - centerAlong), side: 1 }
          }
        }
      }
      if (nearest) {
        pushWallRun(
          'dist-open-neighbor',
          nearest.start,
          nearest.end,
          `距洞口 ${formatMm(nearest.gap)}`,
          2,
          centroid,
        )
      }
    }
  }

  // 2) 放置预览的墙距改由实时净距标尺（蓝色四向）负责，这里不再重复画

  // 2.5) 双选：X / Y 净距 + 中心距（与校核同用 pairGap / boxOf 口径）
  if (selectedIds.length === 2) {
    const [first, second] = selectedIds
    const poseA = first ? findPose(first) : null
    const poseB = second ? findPose(second) : null
    if (poseA && poseB) {
      const boxA = boxOf(poseA.rect, poseA.angle)
      const boxB = boxOf(poseB.rect, poseB.angle)
      const centerA = { x: (boxA.minX + boxA.maxX) / 2, y: (boxA.minY + boxA.maxY) / 2 }
      const centerB = { x: (boxB.minX + boxB.maxX) / 2, y: (boxB.minY + boxB.maxY) / 2 }
      const gap = pairGap(
        { id: first!, rect: poseA.rect, rotation: poseA.angle },
        { id: second!, rect: poseB.rect, rotation: poseB.angle },
      )
      const centerLine = { x: (centerA.x + centerB.x) / 2, y: (centerA.y + centerB.y) / 2 }
      if (gap.x > 0.5) {
        const aLeft = boxA.maxX <= boxB.minX
        const left = aLeft ? boxA : boxB
        const right = aLeft ? boxB : boxA
        const overlapLow = Math.max(boxA.minY, boxB.minY)
        const overlapHigh = Math.min(boxA.maxY, boxB.maxY)
        const y = overlapLow <= overlapHigh ? (overlapLow + overlapHigh) / 2 : centerLine.y
        dims.push(
          linearDimension({
            key: 'pair-gap-x',
            start: { x: left.maxX, y },
            end: { x: right.minX, y },
            offset: px(18),
            beyond: px(3),
            arrowSize: px(5),
            textGap: px(7),
            label: `水平净距 ${formatMm(gap.x)}`,
            toward: centerLine,
          }),
        )
      }
      if (gap.y > 0.5) {
        const aTop = boxA.maxY <= boxB.minY
        const top = aTop ? boxA : boxB
        const bottom = aTop ? boxB : boxA
        const overlapLow = Math.max(boxA.minX, boxB.minX)
        const overlapHigh = Math.min(boxA.maxX, boxB.maxX)
        const x = overlapLow <= overlapHigh ? (overlapLow + overlapHigh) / 2 : centerLine.x
        dims.push(
          linearDimension({
            key: 'pair-gap-y',
            start: { x, y: top.maxY },
            end: { x, y: bottom.minY },
            offset: px(18),
            beyond: px(3),
            arrowSize: px(5),
            textGap: px(7),
            label: `垂直净距 ${formatMm(gap.y)}`,
            toward: centerLine,
          }),
        )
      }
      const centerDistance = Math.hypot(centerB.x - centerA.x, centerB.y - centerA.y)
      if (centerDistance > 1) {
        dims.push(
          linearDimension({
            key: 'pair-center',
            start: centerA,
            end: centerB,
            offset: px(26),
            beyond: px(2),
            arrowSize: px(4.5),
            textGap: px(7),
            label: `中心距 ${formatMm(centerDistance)}`,
            toward: centerLine,
          }),
        )
      }
    }
  }

  // 3) 选中项：到最近墙 + 到最近邻居净距（拖动/放置中由红色/蓝色实时标尺接管）
  const selectedRect =
    selection && !subjectBox && drag?.type !== 'vertex' && drag?.type !== 'edge'
      ? findRect(selection)
      : null
  if (selectedRect) {
    const center = {
      x: selectedRect.x + selectedRect.w / 2,
      y: selectedRect.y + selectedRect.h / 2,
    }
    const edge = nearestWallEdge(outline, center)
    if (edge) {
      dims.push(
        linearDimension({
          key: 'dist-selected-wall',
          start: edge.point,
          end: closestOnRect(selectedRect, edge.point),
          offset: px(16),
          beyond: px(3),
          arrowSize: px(5.5),
          textGap: px(7),
          label: `距墙 ${formatMm(edge.distance)}`,
          toward: center,
        }),
      )
    }
    let nearestNeighbor: { gap: number; from: Point; to: Point } | null = null
    const others: Rect[] = [
      ...scene.equipment.map((item) => item.rect),
      ...scene.rows.map((row) => ({ x: row.x, y: row.y, w: row.length, h: row.depth })),
      ...columns.map((item) => item.rect),
    ]
    for (const other of others) {
      if (sameRect(other, selectedRect)) continue
      const gap = gapBetween(selectedRect, other)
      if (!gap || gap.gap < 1) continue
      if (!nearestNeighbor || gap.gap < nearestNeighbor.gap) nearestNeighbor = gap
    }
    if (nearestNeighbor && nearestNeighbor.gap <= 6000) {
      dims.push(
        linearDimension({
          key: 'dist-selected-gap',
          start: nearestNeighbor.from,
          end: nearestNeighbor.to,
          offset: px(14),
          beyond: px(2),
          arrowSize: px(4.5),
          textGap: px(6),
          label: `净距 ${formatMm(nearestNeighbor.gap)}`,
          toward: center,
        }),
      )
    }
  }

  return dims.slice(0, 12)
}
