/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 放置/绘制预览：轮廓、幽灵框、门窗预览。 */
import { computed } from 'vue'
import type { BBox, OpeningKind, OpeningSide, OpeningSwing, ToolMode } from '../../model/types'
import type { Point, Rect } from '../../types'
import { clampOpeningOnWall, MAX_OPENING_WALL_DISTANCE, nearestWallEdge } from '../../model/levels'
import { normalizeRect } from '../geometry/primitives'
import { boxOf } from '../../model/clearance'
import { draggedBox } from '../../model/multiSelect'

type Pose = { rect: Rect; angle: number; origin: Point }

export function useCanvasPreview(props: any, d: Record<string, any>) {
  const {
    drag,
    activeOutline,
    activeLevelId,
    edgeStretch,
    buildWallDimensions,
    hoverPoint,
    snapAt,
    normalizeRect,
    openingFrame,
    findPose,
    findTray,
    isOpeningTool,
    OPENING_TOOL_KINDS,
    openingThickness,
    nearestWallEdge,
    clampOpeningOnWall,
    MAX_OPENING_WALL_DISTANCE,
    px,
    formatLength,
  } = d
  const previewOutline = computed<Point[] | null>(() => {
    if (drag.value?.type === 'vertex') {
      const outline = activeOutline.value.map((point: any) => ({ ...point }))
      outline[drag.value.index] = { ...drag.value.current }
      return outline
    }
    if (drag.value?.type === 'edge') {
      return edgeStretch.value?.ok ? edgeStretch.value.outline : null
    }
    return null
  })

  const previewDims = computed(() =>
    previewOutline.value ? buildWallDimensions(previewOutline.value, px, formatLength) : [],
  )

  const previewRect = computed<{ item: Pose; rect: Rect } | null>(() => {
    if (drag.value?.type !== 'item') return null
    const pose = findPose(drag.value.id)
    if (!pose) return null
    const dx = drag.value.current.x - pose.rect.x
    const dy = drag.value.current.y - pose.rect.y
    return {
      item: {
        rect: pose.rect,
        angle: pose.angle,
        origin: { x: pose.origin.x + dx, y: pose.origin.y + dy },
      },
      rect: drag.value.current,
    }
  })

  const previewTrayPoints = computed<Point[] | null>(() => {
    if (drag.value?.type !== 'tray-point') return null
    const tray = findTray(drag.value.id)
    if (!tray) return null
    const points = tray.points.map((point: any) => ({ ...point }))
    points[drag.value.index] = { ...drag.value.current }
    return points
  })

  const previewVertex = computed<Point | null>(() =>
    drag.value?.type === 'vertex' ? drag.value.current : null,
  )

  const openingPreview = computed<{
    point: Point
    angle: number
    width: number
    valid: boolean
    kind: OpeningKind
    swing: OpeningSwing
    side: OpeningSide
  } | null>(() => {
    const state = drag.value
    if (state?.type === 'opening') {
      const opening = props.doc.openings.find((item: any) => item.id === state.id)
      if (!opening) return null
      return {
        point: state.current,
        angle: state.angle,
        width: opening.width,
        valid: true,
        kind: opening.openingKind,
        swing: opening.swing ?? 'left',
        side: opening.side ?? 'in',
      }
    }
    if (state?.type === 'draw-opening') {
      const placement = state.placement
      return {
        point: placement.point,
        angle: placement.angle,
        width: placement.width,
        valid: placement.valid,
        kind: state.kind,
        swing: 'left',
        side: 'in',
      }
    }
    if (!isOpeningTool.value || !hoverPoint.value || !props.placement) return null
    const edge = nearestWallEdge(activeOutline.value, snapAt(hoverPoint.value))
    if (!edge) return null
    const placement = clampOpeningOnWall(activeOutline.value, edge, props.placement.width)
    return {
      point: placement.point,
      angle: placement.angle,
      width: placement.width,
      valid: placement.valid && edge.distance <= MAX_OPENING_WALL_DISTANCE,
      kind: OPENING_TOOL_KINDS[props.tool] ?? 'door-single',
      swing: 'left',
      side: 'in',
    }
  })

  const previewOpeningLabel = computed<Point>(() => {
    const preview = openingPreview.value
    if (!preview) return { x: 0, y: 0 }
    const { normal, sign } = openingFrame(preview.point, preview.angle)
    const offset = openingThickness.value + 220
    return {
      x: preview.point.x - normal.x * sign * offset,
      y: preview.point.y - normal.y * sign * offset,
    }
  })
  const RECT_TOOLS: ToolMode[] = [
    'place-column',
    'place-keepout',
    'place-stair',
    'place-power',
    'place-battery',
    'place-ac',
    'place-generator',
    'place-ground-bar',
  ]
  const isRectTool = computed(() => RECT_TOOLS.includes(props.tool))

  const ghostRect = computed<{ rect: Rect; rotation: number } | null>(() => {
    const state = drag.value
    if (state?.type === 'draw-item') {
      return { rect: normalizeRect(state.start, state.current), rotation: 0 }
    }
    if (!isRectTool.value || !hoverPoint.value || !props.placement) return null
    const point = snapAt(hoverPoint.value)
    const size = props.placement
    // 不再二次取整：`snapAt` 已经做了"对齐线优先、网格兜底"，
    // 再按网格四舍五入会把吸到的对齐线（可能是 1050 这类非整百值）又推走。
    const centerX = point.x
    const centerY = point.y
    return {
      rect: {
        x: centerX - size.w / 2,
        y: centerY - size.h / 2,
        w: size.w,
        h: size.h,
      },
      rotation: size.rotation,
    }
  })

  const ghostRectTransform = computed(() => {
    const ghost = ghostRect.value
    if (!ghost || Math.abs(ghost.rotation) < 1e-6) return undefined
    const cx = ghost.rect.x + ghost.rect.w / 2
    const cy = ghost.rect.y + ghost.rect.h / 2
    return `rotate(${ghost.rotation} ${cx} ${cy})`
  })

  /* ---------------- 十字光标射线（被墙/实体挡住就停） ---------------- */

  /** 正在拖动/放置的对象自身：射线从它的边界出发，不从预览框内部穿过去 */

  function subjectBox(): { box: BBox; exclude: Set<string> } | null {
    const state = drag.value
    if (state?.type === 'item') {
      return {
        box: boxOf(state.current, findPose(state.id)?.angle ?? 0),
        exclude: new Set([state.id]),
      }
    }
    if (state?.type === 'group') {
      const box = draggedBox(
        props.doc,
        props.scene,
        state.ids,
        state.delta.x,
        state.delta.y,
        activeLevelId.value,
      )
      return box ? { box, exclude: new Set(state.ids) } : null
    }
    if (state?.type === 'draw-item') {
      return { box: boxOf(normalizeRect(state.start, state.current)), exclude: new Set() }
    }
    const ghost = ghostRect.value
    if (ghost && isRectTool.value)
      return { box: boxOf(ghost.rect, ghost.rotation), exclude: new Set() }
    return null
  }

  const previewTrayLength = computed(() => {
    const points = previewTrayPoints.value
    if (!points) return 0
    let length = 0
    for (let index = 1; index < points.length; index += 1) {
      length += Math.hypot(
        points[index]!.x - points[index - 1]!.x,
        points[index]!.y - points[index - 1]!.y,
      )
    }
    return length
  })

  return {
    subjectBox,
    previewTrayLength,
    previewOutline,
    previewDims,
    previewRect,
    previewTrayPoints,
    previewVertex,
    openingPreview,
    previewOpeningLabel,
    RECT_TOOLS,
    isRectTool,
    ghostRect,
    ghostRectTransform,
  }
}
