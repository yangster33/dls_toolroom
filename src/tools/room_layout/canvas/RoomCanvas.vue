<template>
  <div
    ref="rootRef"
    class="room-canvas"
    :class="[`tool-${tool}`, { 'is-drawing': isDrawing, 'is-panning': drag?.type === 'pan' }]"
  >
    <svg
      ref="svgRef"
      class="room-svg"
      :viewBox="viewBox"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="机房平面图编辑画布"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="onPointerLeave"
      @wheel.prevent="onWheel"
      @dblclick="onDoubleClick"
      @contextmenu.prevent
    >
      <!-- prettier-ignore -->
      <CanvasGrid :show-grid="showGrid" :grid-xs="gridXs" :grid-ys="gridYs" :view-rect="viewRect" :is-grid-major="isGridMajor" />

      <CanvasDefs :mask-rect="maskRect" :opening-cutouts="openingCutouts" />

      <RoomLayer v-bind="roomCtx" />
      <AnnotationLayer v-bind="annotationCtx" />
      <ItemLayer v-bind="itemCtx" />
      <OverlayLayer v-bind="overlayCtx" />
    </svg>
  </div>
</template>

<script setup lang="ts">
/* eslint-disable @typescript-eslint/no-unused-vars */
// prettier-ignore
import { RoomLayer, AnnotationLayer, ItemLayer, OverlayLayer, CanvasGrid, CanvasDefs } from './layers/widgets'
// prettier-ignore
import { useCanvasScene, useCanvasView, useCanvasMeasure, useCanvasSelection, useCanvasPreview, useCanvasRays, useCanvasPointer, useCanvasControls, useCanvasLifecycle, useCanvasEdges } from './composables/apis'
import './styles/canvas-base.css'
import './styles/canvas-layers.css'
import { computed, watch } from 'vue'
import type { LayoutScene } from '../model/types'
import { snapAxes, type SnapContext } from '../model/snap'
import { buildSnapContext } from '../model/snapContext'
import { normalizeSnapGrid, renderGridStep } from '../model/grid'
import { createScreenSpace, screenScaleOf } from './screenScale'
import { contentBoxOf, contentOverflows, withAspect } from './viewMath'
import { useViewport } from './useViewport'
import { itemBox, draggedBox } from '../model/multiSelect'
import { boxOf, pairGap } from '../model/clearance'
import { clampOpeningOnWall, MAX_OPENING_WALL_DISTANCE, nearestWallEdge } from '../model/levels'
import { crosshairRays } from '../model/crosshairRays'
import type { Point, Rect } from '../types'
// prettier-ignore
import { pointsAttr, polygonPath, formatLength, formatMm, centerOf, normalizeRect, legendKeyOf, equipmentColor, cableColor, poseTransform, closestOnRect, gapBetween, sameRect, samePoint } from './geometry/primitives'
import { ROOM_CANVAS_DEFAULTS, type RoomCanvasProps } from './props'
import type { DragState, RoomCanvasEmits } from './types'
import { buildCanvasContexts } from './contexts'
import { buildWallDimensions, stairLabel } from './annotations/walls'
import { buildDistanceDimensions } from './annotations/distance'
import { buildAngleArcs, buildAngleLabels } from './annotations/angles'
import { buildOverallDimensions, buildScaleBar } from './annotations/overall'

const props = withDefaults(defineProps<RoomCanvasProps>(), ROOM_CANVAS_DEFAULTS)
const snapGrid = computed(() => normalizeSnapGrid(props.snapGrid))

const emit = defineEmits<RoomCanvasEmits>()

// prettier-ignore
const {
  svgRef, rootRef, drag, draftOutline, typedLength, draftTray, hoverPoint, canvasSize, snapMarker, snapKind, bubble, bubbleTimer,
  press, cancelLongPress, showBubble, flashNudge, snapKindLabel, OPENING_TOOLS, OPENING_TOOL_KINDS, keepouts, columns, activeLevelId, activeOutline, stairs,
  openings, guides, visibleEquipment, isOpeningTool, isPolygonTool, levelWallThickness, wallBandPath, maskRect, openingThickness, roomCentroid, openingFrame, openingCutoutPoints,
  openingCutouts, openingLabelPoint,
} = useCanvasScene(props, emit)
const angleLabels = computed(() => buildAngleLabels(props.scene.outline, screen.value.px))
const angleArcs = computed(() => buildAngleArcs(props.scene.outline, screen.value.px))
const outsideIds = computed(() => {
  const ids = new Set<string>()
  for (const issue of props.scene.issues) {
    if (issue.id.startsWith('cab-out-') || issue.id.startsWith('support-out-')) {
      for (const id of issue.elementIds) ids.add(id)
    }
  }
  for (const check of props.scene.checks) {
    if (check.key === 'tray-outside' && !check.pass) {
      for (const id of check.elementIds) ids.add(id)
    }
  }
  return ids
})

// prettier-ignore
const {
  canvasAspect, contentBox, contentBoxFromScene, baseView, viewport, viewRect, contentOverflow, screen, scale, wallBandVisible, viewBox, outlinePoints,
  floorRings, floorCutRings, floorPath, isDrawing, draftLinePoints, gridStep, GRID_MAJOR_MODULE, isGridMajor, gridXs, gridYs, panX, panY,
} = useCanvasView(props, emit, {
  canvasSize,
  levelWallThickness,
  activeOutline,
  draftOutline,
  draftTray,
  hoverPoint,
  pointsAttr,
  polygonPath,
  contentBoxOf,
  contentOverflows,
  withAspect,
  useViewport,
  createScreenSpace,
  screenScaleOf,
  renderGridStep,
  snapGrid,
})
const activeVertexIndex = computed(() => (drag.value?.type === 'vertex' ? drag.value.index : -1))

/* ---------------- 尺子 / 量角器 ---------------- */

/** 已点的测量点（世界坐标，会话级，不进文档） */
const { measurePoints, measureLimit, measureResult, measurePreview, measureGeometry } =
  useCanvasMeasure(props, { screen, hoverPoint, formatLength })
// prettier-ignore
const { outlineEdges, edgeHitWidth, activeEdgeIndex, selectedPart, selectedVertexIndex, highlightEdgeIndex, edgeStretch, edgeCursor } = useCanvasEdges(props, { activeOutline, drag, screen })
// prettier-ignore
const wallDimensions = computed(() => buildWallDimensions(activeOutline.value, screen.value.px, formatLength))
/** 与总尺寸重合的边（外轮廓的水平/垂直边）不再重复标注，避免同一数字画两遍 */
const visibleWallDimensions = computed(() => wallDimensions.value.filter((dim) => !dim.redundant))

/** 总尺寸（宽/深）：放在分段标注之外的一层，避免与墙分段尺寸打架。 */
const overallDimensions = computed(() => buildOverallDimensions(props.scene.bbox, screen.value.px))
/** 标注文字统一按屏幕字号，缩放时不会忽大忽小 */
const labelFontSize = computed(() => screen.value.px(11))
const labelHaloWidth = computed(() => screen.value.px(3))

const scaleBar = computed(() => buildScaleBar(viewRect.value, screen.value.px))
const northAngle = computed(() => {
  const raw = props.doc.northAngle
  return typeof raw === 'number' && Number.isFinite(raw) ? ((raw % 360) + 360) % 360 : 0
})

const northCompass = computed(() => {
  const rect = viewRect.value
  const radius = screen.value.px(15)
  return {
    cx: rect.x + rect.w * 0.93,
    cy: rect.y + rect.h * 0.85,
    radius,
    labelGap: screen.value.px(5),
    angle: northAngle.value,
  }
})

/** 指针两半：北尖 + 南尾（局部坐标，渲染时整体旋转） */
const northNeedles = computed(() => {
  const { cx, cy, radius } = northCompass.value
  const wing = radius * 0.3
  return {
    north: `${cx},${cy - radius * 0.95} ${cx + wing},${cy} ${cx - wing},${cy}`,
    south: `${cx},${cy + radius * 0.62} ${cx + wing},${cy} ${cx - wing},${cy}`,
  }
})

function onNorthPick(): void {
  emit('pick-north')
}

const draftSegment = computed(() => {
  // 画墙 / 合并面 / 挖洞按多边形绘制；辅助线是两点线段，也同样给实时读数
  const isGuide = props.tool === 'draw-guide'
  if (!isPolygonTool.value && !isGuide) return null
  const anchor = isGuide
    ? draftTray.value[draftTray.value.length - 1]
    : draftOutline.value[draftOutline.value.length - 1]
  if (!anchor || !hoverPoint.value) return null
  const dx = hoverPoint.value.x - anchor.x
  const dy = hoverPoint.value.y - anchor.y
  const length = Math.hypot(dx, dy)
  if (length < 1) return null
  const mid = { x: (anchor.x + hoverPoint.value.x) / 2, y: (anchor.y + hoverPoint.value.y) / 2 }
  const nx = dy / length
  const ny = -dx / length
  const gap = screen.value.px(11)
  const text = { x: mid.x + nx * gap, y: mid.y + ny * gap }
  const raw = (Math.atan2(dy, dx) * 180) / Math.PI
  const readable = ((raw % 360) + 360) % 360
  let rotate = raw
  if (rotate > 90 || rotate < -90) rotate += 180
  return {
    text,
    transform: `rotate(${rotate.toFixed(1)} ${text.x} ${text.y})`,
    label: formatLength(length),
    angle: `${readable.toFixed(1)}°`,
  }
})

interface Pose {
  rect: Rect
  angle: number
  origin: Point
}

// prettier-ignore
const {
  findPose, selectedPose, selectedIds, isSelected, selectedBoxes, groupDragBox, boxRect, rowTransform, equipmentTransform, vertexHitRadius,
} = useCanvasSelection(props, {
  drag,
  activeOutline,
  scene: props.scene,
  screen,
  centerOf,
  itemBox,
  draggedBox,
  boxOf,
  activeLevelId,
  viewRect,
})
// prettier-ignore
const {
  previewOutline, previewDims, previewRect, previewTrayPoints, previewVertex, openingPreview, previewOpeningLabel, RECT_TOOLS, isRectTool, ghostRect, ghostRectTransform, subjectBox,
  previewTrayLength,
} = useCanvasPreview(props, {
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
  px: screen.value.px,
  formatLength,
})

const { cursorRays, cursorRayTicks, cursorRayLabels } = useCanvasRays({
  boxOf,
  columns,
  computed,
  crosshairRays,
  drag,
  hoverPoint,
  props,
  scale,
  screen,
  stairs,
  subjectBox,
  viewRect,
  visibleEquipment,
})
const distanceDimensions = computed(() =>
  buildDistanceDimensions({
    showDimensions: props.showDimensions,
    scene: props.scene,
    roomCenter: roomCentroid(),
    selection: props.selection,
    selectedIds: selectedIds.value,
    drag: drag.value,
    tool: props.tool,
    findPose,
    findRect,
    boxOf,
    pairGap,
    columns: columns.value,
    px: screen.value.px,
    openingPreview: openingPreview.value,
    previewRect: previewRect.value,
    ghostRect: ghostRect.value,
    previewTrayPoints: previewTrayPoints.value,
    selectedPose: selectedPose.value,
    subjectBox: subjectBox(),
  }),
)

function nearestVertex(point: Point): { index: number; distance: number } | null {
  let best: { index: number; distance: number } | null = null
  activeOutline.value.forEach((vertex, index) => {
    const distance = Math.hypot(vertex.x - point.x, vertex.y - point.y)
    if (!best || distance < best.distance) best = { index, distance }
  })
  return best
}

function findRect(id: string): Rect | null {
  const equipment = props.scene.equipment.find((item) => item.id === id)
  if (equipment) return equipment.rect
  const row = props.scene.rows.find((item) => item.id === id)
  if (row) return { x: row.x, y: row.y, w: row.length, h: row.depth }
  const stair = props.scene.stairs.find((item) => item.id === id)
  if (stair) return stair.rect
  const manual = props.doc.items.find((item) => item.id === id)
  if (manual && (manual.kind === 'column' || manual.kind === 'keepout')) return manual.rect
  return null
}

function findTray(id: string) {
  return props.scene.trays.find((tray) => tray.id === id)
}

function worldFromEvent(event: PointerEvent | WheelEvent | MouseEvent): Point {
  const svg = svgRef.value
  if (!svg) return { x: 0, y: 0 }
  const matrix = svg.getScreenCTM()
  if (matrix) {
    const point = svg.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    const transformed = point.matrixTransform(matrix.inverse())
    return { x: transformed.x, y: transformed.y }
  }
  const rect = svg.getBoundingClientRect()
  const box = viewRect.value
  return {
    x: box.x + ((event.clientX - rect.left) / Math.max(1, rect.width)) * box.w,
    y: box.y + ((event.clientY - rect.top) / Math.max(1, rect.height)) * box.h,
  }
}

/**
 * 吸附只认**画布上看得见**的东西。
 *
 * 第 4 步之前的机柜、关掉的设备图层、关掉的行带都还在 scene 里但不渲染；
 * 拿它们当靶子，光标会贴到"看不见的线"上——和射线被看不见的东西挡住是同一类错。
 */
function visibleScene(): LayoutScene {
  const equipment = props.showEquipment ? visibleEquipment.value : []
  const rows = props.showRows ? props.scene.rows : []
  if (equipment === props.scene.equipment && rows === props.scene.rows) return props.scene
  return { ...props.scene, equipment, rows }
}

/**
 * 正在拖动的东西不参与吸附：拖动预览不回写文档，它在吸附上下文里一直停在起点。
 * 中心跟手时光标正好落在自己的中线上，不剔除就会被自己吸住、怎么拖都不动。
 */
const NO_DRAG_IDS: ReadonlySet<string> = new Set()
const snapExclude = computed<ReadonlySet<string>>(() => {
  const state = drag.value
  if (state?.type === 'item') return new Set([state.id])
  if (state?.type === 'group') return new Set(state.ids)
  return NO_DRAG_IDS
})

function snapContext(): SnapContext {
  // 以 scene 为准：自动生成的配套/机柜也在里面，否则"已布放的配套"吸不到
  return buildSnapContext(props.doc, visibleScene(), activeLevelId.value, {
    exclude: snapExclude.value,
  })
}

function snapAt(point: Point, event?: { shiftKey?: boolean; altKey?: boolean }): Point {
  if (event?.shiftKey) {
    snapMarker.value = null
    snapKind.value = null
    return { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }
  }
  const enabled = props.snap !== false && !event?.altKey
  if (!enabled) {
    snapMarker.value = null
    snapKind.value = null
    return { x: Math.round(point.x), y: Math.round(point.y) }
  }
  const radius = Math.max(1, screen.value.px(10))
  const result = snapAxes(snapContext(), point, {
    enabled: true,
    radius,
    // 吸附步长与缩放解耦：始终是用户设定的 snapGrid
    gridStep: snapGrid.value,
  })
  snapMarker.value = result.point
  const kindX = result.x.kind
  const kindY = result.y.kind
  // 标签取"更像对齐线"的那一侧，便于用户知道吸到的是什么
  snapKind.value = kindX && kindX !== 'grid' ? kindX : kindY && kindY !== 'grid' ? kindY : 'grid'
  return result.point
}

function nearestEdge(point: Point): { index: number; point: Point; distance: number } | null {
  const outline = activeOutline.value
  let best: { index: number; point: Point; distance: number } | null = null
  for (let index = 0; index < outline.length; index += 1) {
    const start = outline[index]!
    const end = outline[(index + 1) % outline.length]!
    const dx = end.x - start.x
    const dy = end.y - start.y
    const lengthSquared = dx * dx + dy * dy
    if (lengthSquared < 1e-6) continue
    const t = Math.min(
      1,
      Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
    )
    const projected = { x: start.x + t * dx, y: start.y + t * dy }
    const distance = Math.hypot(point.x - projected.x, point.y - projected.y)
    if (!best || distance < best.distance) best = { index, point: projected, distance }
  }
  return best
}

function constrainDraftPoint(point: Point, free: boolean): Point {
  const last = draftOutline.value[draftOutline.value.length - 1]
  if (!last || free) return point
  const dx = Math.abs(point.x - last.x)
  const dy = Math.abs(point.y - last.y)
  return dx >= dy ? { x: point.x, y: last.y } : { x: last.x, y: point.y }
}

function isNearFirst(point: Point): boolean {
  const first = draftOutline.value[0]
  if (!first) return false
  return Math.hypot(first.x - point.x, first.y - point.y) <= viewRect.value.w / 80
}

function closeOutline(): void {
  if (draftOutline.value.length >= 3) {
    const points = draftOutline.value.map((point) => ({ ...point }))
    if (props.tool === 'draw-room-merge') emit('commit-merge', points)
    else if (props.tool === 'draw-room-cut') emit('commit-cut', points)
    else if (props.tool === 'draw-floor-cut') emit('commit-floor-cut', points)
    else if (props.tool === 'draw-floor-area') emit('commit-floor-area', points)
    else emit('commit-outline', points)
  }
  draftOutline.value = []
}

function closeTray(): void {
  if (draftTray.value.length >= 2) {
    emit(
      'commit-tray',
      draftTray.value.map((point) => ({ ...point })),
    )
  }
  draftTray.value = []
}

function closeAcPipe(): void {
  if (draftTray.value.length >= 2) {
    emit(
      'commit-ac-pipe',
      draftTray.value.map((point) => ({ ...point })),
    )
  }
  draftTray.value = []
}

const { onPointerDown, onPointerMove, onPointerUp, onPointerLeave, onDoubleClick, onWheel } =
  useCanvasPointer({
    OPENING_TOOL_KINDS,
    activeOutline,
    cancelLongPress,
    closeAcPipe,
    closeOutline,
    closeTray,
    constrainDraftPoint,
    draftOutline,
    draftTray,
    drag,
    emit,
    findPose,
    findRect,
    findTray,
    hoverPoint,
    isNearFirst,
    isOpeningTool,
    isPolygonTool,
    isRectTool,
    measureLimit,
    measurePoints,
    nearestEdge,
    nearestVertex,
    openings,
    panX,
    panY,
    press,
    props,
    screen,
    selectedIds,
    showBubble,
    snapAt,
    snapGrid,
    snapKind,
    snapMarker,
    svgRef,
    vertexHitRadius,
    viewRect,
    viewport,
    worldFromEvent,
  })
watch(
  () => props.levelId,
  () => freezeBase(),
)

const { freezeBase, fit, zoomBy, commitTypedSegment, onKeyDown } = useCanvasControls({
  closeAcPipe,
  closeOutline,
  closeTray,
  contentBox,
  contentBoxFromScene,
  draftOutline,
  draftTray,
  drag,
  emit,
  hoverPoint,
  isPolygonTool,
  measurePoints,
  props,
  snapMarker,
  svgRef,
  typedLength,
  viewport,
})

function measureCanvas(): void {
  const element = rootRef.value
  if (!element) return
  canvasSize.value = {
    w: element.clientWidth,
    h: element.clientHeight,
  }
}

useCanvasLifecycle({ onKeyDown, measureCanvas, freezeBase, rootRef })
defineExpose({ fit, zoomBy, flashNudge })

const dash = (visible: number, gap: number): string => screen.value.dash(visible, gap)

// prettier-ignore
const { roomCtx, annotationCtx, itemCtx, overlayCtx } = buildCanvasContexts({
  activeVertexIndex, angleArcs, angleLabels, dash, distanceDimensions, draftSegment, edgeCursor, edgeHitWidth,
  highlightEdgeIndex, labelFontSize, labelHaloWidth, northCompass, northNeedles, onNorthPick, outlineEdges, outsideIds,
  overallDimensions, previewTrayLength, props, scaleBar, selectedVertexIndex, stairLabel, visibleWallDimensions, outlinePoints,
  wallBandVisible, wallBandPath, levelWallThickness, pointsAttr, floorRings, floorPath, floorCutRings, isSelected,
  guides, stairs, openingThickness, openingFrame, openings, openingLabelPoint, measurePoints, measurePreview,
  measureGeometry, screen, snapMarker, snapKindLabel, typedLength, hoverPoint, bubble, keepouts,
  columns, visibleEquipment, drag, rowTransform, equipmentTransform, legendKeyOf, equipmentColor, cableColor,
  previewOutline, previewDims, previewVertex, ghostRect, ghostRectTransform, previewRect, openingPreview, previewOpeningLabel,
  previewTrayPoints, selectedBoxes, selectedPose, selectedIds, groupDragBox, boxRect, activeOutline, vertexHitRadius,
  isDrawing, draftLinePoints, draftOutline, cursorRays, cursorRayTicks, cursorRayLabels, formatLength, poseTransform,
})
</script>
