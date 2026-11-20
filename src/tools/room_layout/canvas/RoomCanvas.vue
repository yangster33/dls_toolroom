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
      <rect
        :x="viewRect.x"
        :y="viewRect.y"
        :width="viewRect.w"
        :height="viewRect.h"
        fill="#ffffff"
        pointer-events="none"
      />

      <g v-if="showGrid" pointer-events="none">
        <line
          v-for="x in gridXs"
          :key="`gx-${x}`"
          :x1="x"
          :y1="viewRect.y"
          :x2="x"
          :y2="viewRect.y + viewRect.h"
          :class="['grid-line', { 'grid-major': isGridMajor(x) }]"
          vector-effect="non-scaling-stroke"
        />
        <line
          v-for="y in gridYs"
          :key="`gy-${y}`"
          :x1="viewRect.x"
          :y1="y"
          :x2="viewRect.x + viewRect.w"
          :y2="y"
          :class="['grid-line', { 'grid-major': isGridMajor(y) }]"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <defs>
        <mask
          id="room-wall-mask"
          maskUnits="userSpaceOnUse"
          maskContentUnits="userSpaceOnUse"
          :x="maskRect.x"
          :y="maskRect.y"
          :width="maskRect.w"
          :height="maskRect.h"
        >
          <rect
            :x="maskRect.x"
            :y="maskRect.y"
            :width="maskRect.w"
            :height="maskRect.h"
            fill="#ffffff"
          />
          <polygon
            v-for="(cutout, index) in openingCutouts"
            :key="`cutout-${index}`"
            :points="cutout"
            fill="#000000"
          />
        </mask>
      </defs>

      <RoomLayer v-bind="roomCtx" />
      <AnnotationLayer v-bind="annotationCtx" />
      <ItemLayer v-bind="itemCtx" />
      <OverlayLayer v-bind="overlayCtx" />
    </svg>
  </div>
</template>

<script setup lang="ts">
/* eslint-disable @typescript-eslint/no-unused-vars */
import RoomLayer from './layers/RoomLayer.vue'
import AnnotationLayer from './layers/AnnotationLayer.vue'
import ItemLayer from './layers/ItemLayer.vue'
import OverlayLayer from './layers/OverlayLayer.vue'
import './styles/canvas-base.css'
import './styles/canvas-layers.css'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  BBox,
  ColumnItem,
  KeepoutItem,
  LayoutDoc,
  LayoutScene,
  OpeningKind,
  OpeningSide,
  OpeningSwing,
  StageKey,
  ToolMode,
} from '../model/types'
import type { Point, Rect } from '../types'
import {
  activeLevel,
  clampOpeningOnWall,
  MAX_OPENING_WALL_DISTANCE,
  nearestWallEdge,
  openingFromSpan,
  openingsOnLevel,
  projectOnEdge,
  stairsVisibleOn,
  type OpeningPlacement,
  type WallEdge,
} from '../model/levels'
import { snapAxes, type SnapContext, type SnapKind } from '../model/snap'
import { buildSnapContext } from '../model/snapContext'
import { pairGap, boxOf } from '../model/clearance'
import { draggedBox, itemBox } from '../model/multiSelect'
import { rectCenteredAt, visualCenter } from '../model/centerDrag'
import { crosshairRays, type CrosshairRay, type RayDir } from '../model/crosshairRays'
import { bboxOfPoints } from '../model/geom'
import { distanceAlongNormal, edgeFrame, stretchEdge } from '../model/edgeDrag'
import { angleMeasure, arcPolyline, bisector, distanceMeasure } from '../model/measure'
import { decodeSelection, encodeEdge, encodeVertex } from '../model/selection'
import { DEFAULT_SNAP_GRID, normalizeSnapGrid, renderGridStep } from '../model/grid'
import { linearDimension, readableAngle, type DimensionGeometry } from '../model/dimensions'
import type { PlacementSize } from '../ui/usePlacementPrefs'

import { createScreenSpace, screenScaleOf } from './screenScale'
import { contentBoxOf, contentOverflows, withAspect, type ViewBoxRect } from './viewMath'
import { useViewport } from './useViewport'
import { buildDistanceDimensions } from './annotations/distance'
import { buildAngleArcs, buildAngleLabels } from './annotations/angles'
import { buildOverallDimensions, buildScaleBar } from './annotations/overall'
import { useCanvasRays } from './composables/useCanvasRays'
import { useCanvasPointer } from './composables/useCanvasPointer'
import { useCanvasControls } from './composables/useCanvasControls'
import { useCanvasScene } from './composables/useCanvasScene'
import { useCanvasView } from './composables/useCanvasView'
import { useCanvasMeasure } from './composables/useCanvasMeasure'
import { useCanvasSelection } from './composables/useCanvasSelection'
import { useCanvasPreview } from './composables/useCanvasPreview'
import { buildCanvasContexts } from './contexts'
import {
  pointsAttr,
  formatLength,
  sameRect,
  samePoint,
  polygonPath,
  legendKeyOf,
  equipmentColor,
  cableColor,
  centerOf,
  poseTransform,
  normalizeRect,
} from './geometry/primitives'

const props = withDefaults(
  defineProps<{
    doc: LayoutDoc
    scene: LayoutScene
    stage: StageKey
    tool: ToolMode
    selection: string | null
    /** 多选集合（含主选中）；缺省按 `selection` 单值处理 */
    selectionIds?: string[]
    changedIds: string[]
    showGrid: boolean
    showLabels: boolean
    showRows: boolean
    showEquipment: boolean
    /** 机柜是否显示（配套步骤只看配套） */
    showCabinets?: boolean
    /** 图例点击后的高亮请求（nonce 变化即重播动画） */
    flash?: { key: string; nonce: number } | null
    showTrays: boolean
    showCables: boolean
    showDimensions: boolean
    /** 静电地板图层开关（默认开） */
    showFloor?: boolean
    stale: boolean
    /** 当前编辑楼层 */
    levelId?: string
    /** 当前工具的放置参数（尺寸/角度/洞宽） */
    placement?: PlacementSize | null
    /** 吸附开关 */
    snap?: boolean
    /** 角度标注开关 */
    showAngles?: boolean
    /** 辅助线图层开关 */
    showGuides?: boolean
    /** 正交绘制（默认关，按住 Shift 临时自由） */
    ortho?: boolean
    /** 吸附网格步长（mm），与缩放解耦；缺省 100 */
    snapGrid?: number
  }>(),
  {
    showRows: true,
    showEquipment: true,
    showCabinets: true,
    flash: null,
    showFloor: true,
    snap: true,
    showAngles: false,
    showGuides: true,
    ortho: false,
    snapGrid: DEFAULT_SNAP_GRID,
    selectionIds: () => [],
  },
)

const snapGrid = computed(() => normalizeSnapGrid(props.snapGrid))

interface OpeningPlacementPayload {
  kind: OpeningKind
  point: Point
  angle: number
  wallEdgeIndex: number
  width: number
}

const emit = defineEmits<{
  select: [id: string | null]
  /** Ctrl 单击：在集合里切换去留 */
  'toggle-select': [id: string]
  /** Shift 单击：并入集合 */
  'add-select': [id: string]
  /** 框选：世界坐标矩形 */
  'select-box': [rect: Rect]
  /** 多选拖动松手：整组位移 */
  'commit-move-many': [ids: string[], dx: number, dy: number]
  /** 格式刷：点中的目标 */
  'brush-target': [id: string]
  'commit-outline': [points: Point[]]
  'commit-vertex': [index: number, point: Point]
  'commit-edge': [payload: { index: number; outline: Point[] }]
  'insert-vertex': [index: number, point: Point]
  'delete-vertex': [index: number]
  'commit-move': [id: string, rect: Rect]
  'commit-tray-point': [id: string, index: number, point: Point]
  'commit-tray': [points: Point[]]
  'commit-ac-pipe': [points: Point[]]
  'place-opening': [payload: OpeningPlacementPayload]
  'commit-opening': [id: string, point: Point, angle: number, wallEdgeIndex: number]
  place: [tool: ToolMode, point: Point]
  'place-rect': [tool: ToolMode, rect: Rect]
  'place-rejected': [message: string]
  'commit-merge': [points: Point[]]
  'commit-cut': [points: Point[]]
  'commit-floor-cut': [points: Point[]]
  'commit-floor-area': [points: Point[]]
  'commit-guide': [points: Point[]]
  cursor: [point: Point]
  'delete-selection': []
  /** 内容越出当前视图（供状态栏提示"适应"） */
  overflow: [value: boolean]
  /** 点了指北针（父组件弹角度调节） */
  'pick-north': []
}>()

type DragState =
  | { type: 'pan'; startClient: Point; startView: { x: number; y: number } }
  | {
      type: 'item'
      id: string
      /** 按下点（世界坐标）：只用来判断"点选"还是"真拖"，不作为位移基准 */
      pressWorld: Point
      /** 拖拽锚点 = 图元的视觉中心，跟手的是它 */
      anchor: Point
      original: Rect
      current: Rect
      /** 越过起步阈值后才开始按中心跟手，避免单击选中时图元闪一下 */
      armed: boolean
    }
  | { type: 'group'; ids: string[]; startWorld: Point; delta: { x: number; y: number } }
  | { type: 'box'; start: Point; current: Point }
  | { type: 'vertex'; index: number; current: Point }
  | { type: 'edge'; index: number; distance: number }
  | { type: 'tray-point'; id: string; index: number; current: Point }
  | { type: 'opening'; id: string; current: Point; angle: number; wallEdgeIndex: number }
  | { type: 'draw-item'; tool: ToolMode; start: Point; current: Point }
  | {
      type: 'draw-opening'
      kind: OpeningKind
      edge: WallEdge
      startT: number
      currentT: number
      placement: OpeningPlacement
    }

const {
  svgRef,
  rootRef,
  drag,
  draftOutline,
  typedLength,
  draftTray,
  hoverPoint,
  canvasSize,
  snapMarker,
  snapKind,
  bubble,
  bubbleTimer,
  press,
  cancelLongPress,
  showBubble,
  flashNudge,
  snapKindLabel,
  OPENING_TOOLS,
  OPENING_TOOL_KINDS,
  keepouts,
  columns,
  activeLevelId,
  activeOutline,
  stairs,
  openings,
  guides,
  visibleEquipment,
  isOpeningTool,
  isPolygonTool,
  levelWallThickness,
  wallBandPath,
  maskRect,
  openingThickness,
  roomCentroid,
  openingFrame,
  openingCutoutPoints,
  openingCutouts,
  openingLabelPoint,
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

const {
  canvasAspect,
  contentBox,
  contentBoxFromScene,
  baseView,
  viewport,
  viewRect,
  contentOverflow,
  screen,
  scale,
  wallBandVisible,
  viewBox,
  outlinePoints,
  floorRings,
  floorCutRings,
  floorPath,
  isDrawing,
  draftLinePoints,
  gridStep,
  GRID_MAJOR_MODULE,
  isGridMajor,
  gridXs,
  gridYs,
  panX,
  panY,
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
const outlineEdges = computed(() =>
  activeOutline.value.map((start, index) => ({
    index,
    start,
    end: activeOutline.value[(index + 1) % activeOutline.value.length]!,
  })),
)

const edgeHitWidth = computed(() => screen.value.px(10))

const activeEdgeIndex = computed(() => (drag.value?.type === 'edge' ? drag.value.index : -1))

/** 选中/拖动中的构件（顶点优先），用于高亮 */
const selectedPart = computed(() => decodeSelection(props.selection))
const selectedVertexIndex = computed(() => {
  if (drag.value?.type === 'vertex') return drag.value.index
  return selectedPart.value?.kind === 'vertex' ? selectedPart.value.index : -1
})
const highlightEdgeIndex = computed(() => {
  if (activeEdgeIndex.value >= 0) return activeEdgeIndex.value
  return selectedPart.value?.kind === 'edge' ? selectedPart.value.index : -1
})

/** 拖边的实时结果：ok 才画预览，不 ok 时松手会提示原因 */
const edgeStretch = computed(() => {
  if (drag.value?.type !== 'edge') return null
  return stretchEdge(activeOutline.value, drag.value.index, drag.value.distance)
})

/** 边方向决定拖拽光标 */
function edgeCursor(index: number): string {
  const frame = edgeFrame(activeOutline.value, index)
  if (!frame) return 'move'
  const angle = ((Math.atan2(frame.dir.y, frame.dir.x) * 180) / Math.PI + 180) % 180
  if (angle < 22.5 || angle >= 157.5) return 'ns-resize'
  if (angle < 67.5) return 'nwse-resize'
  if (angle < 112.5) return 'ew-resize'
  return 'nesw-resize'
}

type CanvasDimension = DimensionGeometry & { major?: boolean; redundant?: boolean }

const wallDimensions = computed(() => buildWallDimensions(activeOutline.value))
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

const {
  findPose,
  selectedPose,
  selectedIds,
  isSelected,
  selectedBoxes,
  groupDragBox,
  boxRect,
  rowTransform,
  equipmentTransform,
  vertexHitRadius,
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
const {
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
})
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
let resizeObserver: ResizeObserver | null = null

function measureCanvas(): void {
  const element = rootRef.value
  if (!element) return
  canvasSize.value = {
    w: element.clientWidth,
    h: element.clientHeight,
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  measureCanvas()
  freezeBase()
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    // 只重新量尺寸：基准由 withAspect 按新宽高比扩展，zoom/pan 与内容中心都不动
    resizeObserver = new ResizeObserver(() => measureCanvas())
    resizeObserver.observe(rootRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  resizeObserver?.disconnect()
  resizeObserver = null
})

defineExpose({ fit, zoomBy, flashNudge })

function dash(visible: number, gap: number): string {
  return screen.value.dash(visible, gap)
}

function stairLabel(stair: { label: string; fromLevelId: string; toLevelId: string }): string {
  const from = props.doc.levels.find((level) => level.id === stair.fromLevelId)
  const to = props.doc.levels.find((level) => level.id === stair.toLevelId)
  return `${stair.label} ${from?.name ?? ''}→${to?.name ?? ''}`.trim()
}

function buildWallDimensions(outline: Point[]): CanvasDimension[] {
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
        offset: screen.value.px(20),
        beyond: screen.value.px(4),
        arrowSize: screen.value.px(7),
        textGap: screen.value.px(8),
        label: formatLength(length),
        toward: { x: mid.x + (centroid.x - mid.x), y: mid.y + (centroid.y - mid.y) },
      }),
      redundant,
    }
  })
}

const { roomCtx, annotationCtx, itemCtx, overlayCtx } = buildCanvasContexts({
  activeVertexIndex,
  angleArcs,
  angleLabels,
  dash,
  distanceDimensions,
  draftSegment,
  edgeCursor,
  edgeHitWidth,
  highlightEdgeIndex,
  labelFontSize,
  labelHaloWidth,
  northCompass,
  northNeedles,
  onNorthPick,
  outlineEdges,
  outsideIds,
  overallDimensions,
  previewTrayLength,
  props,
  scaleBar,
  selectedVertexIndex,
  stairLabel,
  visibleWallDimensions,
  outlinePoints,
  wallBandVisible,
  wallBandPath,
  levelWallThickness,
  pointsAttr,
  floorRings,
  floorPath,
  floorCutRings,
  isSelected,
  guides,
  stairs,
  openingThickness,
  openingFrame,
  openings,
  openingLabelPoint,
  measurePoints,
  measurePreview,
  measureGeometry,
  screen,
  snapMarker,
  snapKindLabel,
  typedLength,
  hoverPoint,
  bubble,
  keepouts,
  columns,
  visibleEquipment,
  drag,
  rowTransform,
  equipmentTransform,
  legendKeyOf,
  equipmentColor,
  cableColor,
  previewOutline,
  previewDims,
  previewVertex,
  ghostRect,
  ghostRectTransform,
  previewRect,
  openingPreview,
  previewOpeningLabel,
  previewTrayPoints,
  selectedBoxes,
  selectedPose,
  selectedIds,
  groupDragBox,
  boxRect,
  activeOutline,
  vertexHitRadius,
  isDrawing,
  draftLinePoints,
  draftOutline,
  cursorRays,
  cursorRayTicks,
  cursorRayLabels,
  formatLength,
  poseTransform,
})
</script>
