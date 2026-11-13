<template>
  <div
    class="room-canvas"
    :class="[`tool-${tool}`, { 'is-drawing': isDrawing }]"
    :style="{ aspectRatio: `${baseView.w} / ${baseView.h}` }"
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
          :class="['grid-line', { 'grid-major': x % (gridStep * 5) === 0 }]"
          vector-effect="non-scaling-stroke"
        />
        <line
          v-for="y in gridYs"
          :key="`gy-${y}`"
          :x1="viewRect.x"
          :y1="y"
          :x2="viewRect.x + viewRect.w"
          :y2="y"
          :class="['grid-line', { 'grid-major': y % (gridStep * 5) === 0 }]"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <polygon
        :points="outlinePoints"
        class="room-outline"
        vector-effect="non-scaling-stroke"
      />

      <g v-if="showDimensions" id="layer-dimensions" pointer-events="none">
        <g v-for="edge in wallDimensions" :key="edge.key">
          <line
            :x1="edge.start.x"
            :y1="edge.start.y"
            :x2="edge.end.x"
            :y2="edge.end.y"
            class="dim-line"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="edge.tickStart.x"
            :y1="edge.tickStart.y"
            :x2="edge.tickEnd.x"
            :y2="edge.tickEnd.y"
            class="dim-line"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="edge.endTickStart.x"
            :y1="edge.endTickStart.y"
            :x2="edge.endTickEnd.x"
            :y2="edge.endTickEnd.y"
            class="dim-line"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="edge.text.x"
            :y="edge.text.y"
            :transform="edge.transform"
            class="dim-text"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ edge.label }}
          </text>
        </g>

        <g v-if="!isRectangle" id="overall-dimensions">
          <line
            :x1="overall.widthLine.x1"
            :y1="overall.widthLine.y1"
            :x2="overall.widthLine.x2"
            :y2="overall.widthLine.y2"
            class="dim-line is-major"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="overall.widthText.x"
            :y="overall.widthText.y"
            class="dim-text is-major"
            text-anchor="middle"
          >
            {{ overall.widthLabel }}
          </text>
          <line
            :x1="overall.depthLine.x1"
            :y1="overall.depthLine.y1"
            :x2="overall.depthLine.x2"
            :y2="overall.depthLine.y2"
            class="dim-line is-major"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="overall.depthText.x"
            :y="overall.depthText.y"
            :transform="overall.depthTransform"
            class="dim-text is-major"
            text-anchor="middle"
          >
            {{ overall.depthLabel }}
          </text>
        </g>

        <g id="scale-bar">
          <line
            :x1="scaleBar.x1"
            :y1="scaleBar.y1"
            :x2="scaleBar.x2"
            :y2="scaleBar.y1"
            class="scale-line"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="scaleBar.x1"
            :y1="scaleBar.y1 - 80"
            :x2="scaleBar.x1"
            :y2="scaleBar.y1 + 80"
            class="scale-line"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="scaleBar.x2"
            :y1="scaleBar.y1 - 80"
            :x2="scaleBar.x2"
            :y2="scaleBar.y1 + 80"
            class="scale-line"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="scaleBar.x1"
            :y="scaleBar.y1 - 130"
            class="dim-text is-scale"
          >
            {{ scaleBar.label }}
          </text>
        </g>
      </g>

      <g id="layer-keepouts">
        <g
          v-for="item in keepouts"
          :key="item.id"
          :data-id="item.id"
          :class="['keepout', { 'is-selected': item.id === selection }]"
        >
          <rect
            :x="item.rect.x"
            :y="item.rect.y"
            :width="item.rect.w"
            :height="item.rect.h"
            class="keepout-rect"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels"
            :x="item.rect.x + item.rect.w / 2"
            :y="item.rect.y + item.rect.h / 2"
            class="equipment-label"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ item.label }}
          </text>
        </g>
      </g>

      <g id="layer-rows">
        <g
          v-for="row in scene.rows"
          :key="row.id"
          :data-id="row.id"
          :transform="rowTransform(row)"
          :class="[
            'row-band',
            {
              'is-selected': row.id === selection,
              'is-stale': stale && row.origin === 'auto',
              'is-dragging': drag?.type === 'item' && drag.id === row.id,
            },
          ]"
        >
          <rect
            :x="row.x"
            :y="row.y"
            :width="row.length"
            :height="row.depth"
            class="row-rect"
            vector-effect="non-scaling-stroke"
          />
          <rect
            v-for="slot in row.slots"
            :key="slot.key"
            :x="slot.rect.x"
            :y="slot.rect.y"
            :width="slot.rect.w"
            :height="slot.rect.h"
            :class="['slot', `slot-${slot.state}`]"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels"
            :x="row.x + 30"
            :y="row.y - 90"
            class="row-label"
          >
            {{ row.label }}
          </text>
        </g>
      </g>

      <g id="layer-columns">
        <rect
          v-for="item in columns"
          :key="item.id"
          :data-id="item.id"
          :x="item.rect.x"
          :y="item.rect.y"
          :width="item.rect.w"
          :height="item.rect.h"
          :class="['column-rect', { 'is-selected': item.id === selection }]"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g id="layer-equipment">
        <g
          v-for="item in scene.equipment"
          :key="item.id"
          :data-id="item.id"
          :transform="equipmentTransform(item)"
          :class="[
            'equipment',
            `equipment-${item.kind}`,
            {
              'is-locked': item.locked,
              'is-selected': item.id === selection,
              'is-changed': changedIds.includes(item.id),
              'is-outside': outsideIds.has(item.id),
              'is-stale': stale && item.origin === 'auto',
              'is-dragging': drag?.type === 'item' && drag.id === item.id,
            },
          ]"
        >
          <rect
            :x="item.rect.x"
            :y="item.rect.y"
            :width="item.rect.w"
            :height="item.rect.h"
            :fill="equipmentColor(item.kind)"
            class="equipment-rect"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels && item.kind !== 'feeder'"
            :x="item.rect.x + item.rect.w / 2"
            :y="item.rect.y + item.rect.h / 2"
            class="equipment-label"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ item.label }}
          </text>
          <text
            v-if="showLabels && item.kind === 'feeder'"
            :x="item.rect.x + item.rect.w / 2"
            :y="item.rect.y - 80"
            class="equipment-label feeder-label"
            text-anchor="middle"
          >
            {{ item.label }}
          </text>
          <circle
            v-if="item.locked"
            :cx="item.rect.x + item.rect.w - 70"
            :cy="item.rect.y + 70"
            r="45"
            class="lock-dot"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </g>

      <g v-if="showTrays" id="layer-trays">
        <g
          v-for="tray in scene.trays"
          :key="tray.id"
          :data-id="tray.id"
          :class="[
            'tray',
            `tray-${tray.role}`,
            {
              'is-selected': tray.id === selection,
              'is-stale': stale && tray.origin === 'auto',
              'is-outside': outsideIds.has(tray.id),
            },
          ]"
        >
          <polyline
            :points="pointsAttr(tray.points)"
            fill="none"
            :stroke-width="tray.width"
            stroke-linecap="square"
            stroke-linejoin="round"
            class="tray-line"
          />
          <circle
            v-for="(point, index) in tray.points"
            v-show="tray.id === selection"
            :key="`${tray.id}-point-${index}`"
            :data-tray-point="tray.id"
            :data-tray-index="index"
            :cx="point.x"
            :cy="point.y"
            r="80"
            class="handle tray-handle"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </g>

      <g v-if="showCables" id="layer-cables" opacity="0.55" pointer-events="none">
        <polyline
          v-for="cable in scene.cables"
          :key="cable.id"
          :points="pointsAttr(cable.points)"
          fill="none"
          :stroke="cableColor(cable.kind)"
          stroke-width="24"
          stroke-linejoin="round"
        />
      </g>

      <g v-if="previewOutline" id="layer-preview" pointer-events="none">
        <polygon
          :points="pointsAttr(previewOutline)"
          class="preview-outline"
          vector-effect="non-scaling-stroke"
        />
        <g v-for="edge in previewDims" :key="`preview-${edge.key}`">
          <line
            :x1="edge.start.x"
            :y1="edge.start.y"
            :x2="edge.end.x"
            :y2="edge.end.y"
            class="dim-line is-preview"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="edge.text.x"
            :y="edge.text.y"
            :transform="edge.transform"
            class="dim-text is-preview"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ edge.label }}
          </text>
        </g>
        <circle
          v-if="previewVertex"
          :cx="previewVertex.x"
          :cy="previewVertex.y"
          :r="vertexHitRadius"
          class="preview-handle"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g
        v-if="previewRect"
        id="layer-preview-item"
        pointer-events="none"
        :transform="poseTransform(previewRect.item.angle, previewRect.item.origin)"
      >
        <rect
          :x="previewRect.rect.x"
          :y="previewRect.rect.y"
          :width="previewRect.rect.w"
          :height="previewRect.rect.h"
          class="preview-rect"
          vector-effect="non-scaling-stroke"
        />
        <text
          :x="previewRect.rect.x + previewRect.rect.w / 2"
          :y="previewRect.rect.y - 120"
          class="preview-label"
          text-anchor="middle"
        >
          {{ formatLength(previewRect.rect.w) }} × {{ formatLength(previewRect.rect.h) }}
        </text>
      </g>

      <g v-if="previewTrayPoints" id="layer-preview-tray" pointer-events="none">
        <polyline
          :points="pointsAttr(previewTrayPoints)"
          fill="none"
          class="preview-tray-line"
        />
        <text
          :x="previewTrayPoints[previewTrayPoints.length - 1]!.x"
          :y="previewTrayPoints[previewTrayPoints.length - 1]!.y - 140"
          class="preview-label"
          text-anchor="middle"
        >
          {{ formatLength(previewTrayLength) }}
        </text>
      </g>

      <g id="layer-selection" pointer-events="none">
        <g
          v-if="selectedPose"
          :transform="poseTransform(selectedPose.angle, selectedPose.origin)"
        >
          <rect
            :x="selectedPose.rect.x - 30"
            :y="selectedPose.rect.y - 30"
            :width="selectedPose.rect.w + 60"
            :height="selectedPose.rect.h + 60"
            class="selection-rect"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </g>

      <g v-if="stage === 'room'" id="layer-room-handles">
        <circle
          v-for="(point, index) in doc.room.outline"
          :key="`vertex-hit-${index}`"
          :data-vertex="index"
          :cx="point.x"
          :cy="point.y"
          :r="vertexHitRadius"
          class="vertex-hit"
        />
        <circle
          v-for="(point, index) in doc.room.outline"
          :key="`vertex-${index}`"
          :cx="point.x"
          :cy="point.y"
          :r="90"
          :class="['handle', 'vertex-handle', { 'is-active': activeVertexIndex === index }]"
          pointer-events="none"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g v-if="isDrawing" id="layer-draft" pointer-events="none">
        <polyline
          v-if="draftLinePoints.length >= 2"
          :points="pointsAttr(draftLinePoints)"
          class="draft-line"
          fill="none"
          vector-effect="non-scaling-stroke"
        />
        <text
          v-if="draftSegment"
          :x="draftSegment.text.x"
          :y="draftSegment.text.y"
          :transform="draftSegment.transform"
          class="dim-text live"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ draftSegment.label }} · {{ draftSegment.angle }}
        </text>
        <circle
          v-for="(point, index) in draftOutline"
          :key="`draft-${index}`"
          :cx="point.x"
          :cy="point.y"
          r="90"
          class="handle draft-handle"
          vector-effect="non-scaling-stroke"
        />
      </g>
    </svg>

    <div class="canvas-hint">
      <span v-if="tool === 'draw-room'">
        单击加点，默认正交；按住 Shift 画任意角度；点回起点 / 双击 / Enter 闭合；Backspace 退一点
      </span>
      <span v-else-if="tool === 'draw-tray'">单击画主干，双击 / Enter 结束，Esc 取消</span>
      <span v-else-if="tool.startsWith('place-')">在画布上单击放置；选择工具可拖动已放置项</span>
      <span v-else-if="stage === 'room'">拖动顶点改轮廓；双击顶点删除，双击墙边插点；滚轮缩放</span>
      <span v-else>拖动设备/行带调整位置；滚轮缩放，中键或平移工具拖动画布</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type {
  ColumnItem,
  KeepoutItem,
  LayoutDoc,
  LayoutScene,
  StageKey,
  ToolMode,
} from '../model/types'
import type { Point, Rect } from '../types'

const props = defineProps<{
  doc: LayoutDoc
  scene: LayoutScene
  stage: StageKey
  tool: ToolMode
  selection: string | null
  changedIds: string[]
  showGrid: boolean
  showLabels: boolean
  showTrays: boolean
  showCables: boolean
  showDimensions: boolean
  stale: boolean
}>()

const emit = defineEmits<{
  select: [id: string | null]
  'commit-outline': [points: Point[]]
  'commit-vertex': [index: number, point: Point]
  'insert-vertex': [index: number, point: Point]
  'delete-vertex': [index: number]
  'commit-move': [id: string, rect: Rect]
  'commit-tray-point': [id: string, index: number, point: Point]
  'commit-tray': [points: Point[]]
  place: [tool: ToolMode, point: Point]
  cursor: [point: Point]
  'delete-selection': []
}>()

type DragState =
  | { type: 'pan'; startClient: Point; startView: { x: number; y: number } }
  | { type: 'item'; id: string; startWorld: Point; original: Rect; current: Rect }
  | { type: 'vertex'; index: number; current: Point }
  | { type: 'tray-point'; id: string; index: number; current: Point }

const svgRef = ref<SVGSVGElement | null>(null)
const drag = ref<DragState | null>(null)
const draftOutline = ref<Point[]>([])
const draftTray = ref<Point[]>([])
const hoverPoint = ref<Point | null>(null)
const view = reactive({ zoom: 1, panX: 0, panY: 0 })

const EQUIPMENT_COLORS: Record<string, string> = {
  cabinet: '#dbe7f3',
  power: '#f7c873',
  battery: '#9ad0c2',
  ac: '#b9c2ff',
  column: '#8b8b8b',
  feeder: '#e07a5f',
}

const CABLE_COLORS: Record<string, string> = {
  ac: '#e63946',
  dc: '#1d3557',
  fiber: '#2a9d8f',
  signal: '#8e44ad',
}

const keepouts = computed(() =>
  props.doc.items.filter((item): item is KeepoutItem => item.kind === 'keepout'),
)
const columns = computed(() =>
  props.doc.items.filter((item): item is ColumnItem => item.kind === 'column'),
)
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

const baseView = computed(() => {
  const bbox = props.scene.bbox
  const width = Math.max(2000, bbox.width || 12000)
  const height = Math.max(2000, bbox.height || 8000)
  const margin = Math.max(600, Math.min(width, height) * 0.08)
  return {
    x: (bbox.width ? bbox.minX : 0) - margin,
    y: (bbox.height ? bbox.minY : 0) - margin,
    w: width + margin * 2,
    h: height + margin * 2,
  }
})

const viewRect = computed(() => {
  const base = baseView.value
  const w = base.w / view.zoom
  const h = base.h / view.zoom
  return {
    x: base.x + (base.w - w) / 2 + view.panX,
    y: base.y + (base.h - h) / 2 + view.panY,
    w,
    h,
  }
})

const viewBox = computed(() => {
  const rect = viewRect.value
  return `${rect.x.toFixed(1)} ${rect.y.toFixed(1)} ${rect.w.toFixed(1)} ${rect.h.toFixed(1)}`
})

const outlinePoints = computed(() => pointsAttr(props.doc.room.outline))
const isDrawing = computed(() => draftOutline.value.length > 0 || draftTray.value.length > 0)
const draftLinePoints = computed(() => {
  const points = draftOutline.value.length ? draftOutline.value : draftTray.value
  if (!points.length || !hoverPoint.value) return points
  return [...points, hoverPoint.value]
})

const gridStep = computed(() => {
  const width = viewRect.value.w
  if (width > 40000) return 5000
  if (width > 18000) return 1000
  if (width > 8000) return 500
  return 100
})

const gridXs = computed(() => {
  const step = gridStep.value
  const rect = viewRect.value
  const result: number[] = []
  const start = Math.ceil(rect.x / step) * step
  for (let x = start; x <= rect.x + rect.w && result.length < 400; x += step) result.push(x)
  return result
})

const gridYs = computed(() => {
  const step = gridStep.value
  const rect = viewRect.value
  const result: number[] = []
  const start = Math.ceil(rect.y / step) * step
  for (let y = start; y <= rect.y + rect.h && result.length < 400; y += step) result.push(y)
  return result
})

const activeVertexIndex = computed(() =>
  drag.value?.type === 'vertex' ? drag.value.index : -1,
)

function formatLength(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(2)} m`
  return `${Math.round(value)} mm`
}

const isRectangle = computed(() => {
  const outline = props.doc.room.outline
  if (outline.length !== 4) return false
  return outline.every((point, index) => {
    const next = outline[(index + 1) % outline.length]!
    return Math.abs(point.x - next.x) < 1 || Math.abs(point.y - next.y) < 1
  })
})

const wallDimensions = computed(() => buildWallDimensions(props.doc.room.outline))

const overall = computed(() => {
  const bbox = props.scene.bbox
  const width = Math.max(1, bbox.width)
  const height = Math.max(1, bbox.height)
  const topY = bbox.minY - 500
  const leftX = bbox.minX - 500
  const widthText = { x: bbox.minX + width / 2, y: topY - 100 }
  const depthText = { x: leftX - 100, y: bbox.minY + height / 2 }
  return {
    widthLine: { x1: bbox.minX, y1: topY, x2: bbox.maxX, y2: topY },
    widthText,
    widthLabel: formatLength(width),
    depthLine: { x1: leftX, y1: bbox.minY, x2: leftX, y2: bbox.maxY },
    depthText,
    depthTransform: `rotate(-90 ${depthText.x} ${depthText.y})`,
    depthLabel: formatLength(height),
  }
})

const scaleBar = computed(() => {
  const rect = viewRect.value
  const candidates = [500, 1000, 2000, 5000, 10000, 20000, 50000]
  const target = rect.w / 8
  const length = candidates.reduce((best, candidate) =>
    Math.abs(candidate - target) < Math.abs(best - target) ? candidate : best,
  )
  const x1 = rect.x + rect.w * 0.03
  const y1 = rect.y + rect.h * 0.95
  return { x1, y1, x2: x1 + length, label: formatLength(length) }
})

const draftSegment = computed(() => {
  if (props.tool !== 'draw-room') return null
  const last = draftOutline.value[draftOutline.value.length - 1]
  if (!last || !hoverPoint.value) return null
  const dx = hoverPoint.value.x - last.x
  const dy = hoverPoint.value.y - last.y
  const length = Math.hypot(dx, dy)
  if (length < 1) return null
  const mid = { x: (last.x + hoverPoint.value.x) / 2, y: (last.y + hoverPoint.value.y) / 2 }
  const nx = dy / length
  const ny = -dx / length
  const text = { x: mid.x + nx * 260, y: mid.y + ny * 260 }
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI
  if (angle > 90 || angle < -90) angle += 180
  return {
    text,
    transform: `rotate(${angle.toFixed(1)} ${text.x} ${text.y})`,
    label: formatLength(length),
    angle: `${Math.abs(Math.round((Math.atan2(dy, dx) * 180) / Math.PI))}°`,
  }
})

interface Pose {
  rect: Rect
  angle: number
  origin: Point
}

function centerOf(rect: Rect): Point {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
}

function findPose(id: string): Pose | null {
  const equipment = props.scene.equipment.find((item) => item.id === id)
  if (equipment) {
    return { rect: equipment.rect, angle: equipment.rotation, origin: centerOf(equipment.rect) }
  }
  const row = props.scene.rows.find((item) => item.id === id)
  if (row) {
    return {
      rect: { x: row.x, y: row.y, w: row.length, h: row.depth },
      angle: row.angle,
      origin: { x: row.x, y: row.y },
    }
  }
  const manual = props.doc.items.find((item) => item.id === id)
  if (manual && (manual.kind === 'column' || manual.kind === 'keepout')) {
    return { rect: manual.rect, angle: 0, origin: centerOf(manual.rect) }
  }
  return null
}

const selectedPose = computed<Pose | null>(() => {
  if (!props.selection) return null
  if (drag.value?.type === 'item' && drag.value.id === props.selection) {
    const pose = findPose(props.selection)
    if (!pose) return null
    const dx = drag.value.current.x - pose.rect.x
    const dy = drag.value.current.y - pose.rect.y
    return {
      rect: drag.value.current,
      angle: pose.angle,
      origin: { x: pose.origin.x + dx, y: pose.origin.y + dy },
    }
  }
  return findPose(props.selection)
})

const rowTransform = (row: { x: number; y: number; angle: number }): string | undefined =>
  Math.abs(row.angle) < 1e-6 ? undefined : `rotate(${row.angle} ${row.x} ${row.y})`

const equipmentTransform = (item: { rect: Rect; rotation: number }): string | undefined =>
  poseTransform(item.rotation, centerOf(item.rect))

function poseTransform(angle: number, origin: Point): string | undefined {
  if (Math.abs(angle) < 1e-6) return undefined
  return `rotate(${angle} ${origin.x} ${origin.y})`
}

const vertexHitRadius = computed(() => Math.max(120, viewRect.value.w / 60))

const previewOutline = computed<Point[] | null>(() => {
  if (drag.value?.type !== 'vertex') return null
  const outline = props.doc.room.outline.map((point) => ({ ...point }))
  outline[drag.value.index] = { ...drag.value.current }
  return outline
})

const previewDims = computed(() =>
  previewOutline.value ? buildWallDimensions(previewOutline.value) : [],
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
  const points = tray.points.map((point) => ({ ...point }))
  points[drag.value.index] = { ...drag.value.current }
  return points
})

const previewVertex = computed<Point | null>(() =>
  drag.value?.type === 'vertex' ? drag.value.current : null,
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
  props.doc.room.outline.forEach((vertex, index) => {
    const distance = Math.hypot(vertex.x - point.x, vertex.y - point.y)
    if (!best || distance < best.distance) best = { index, distance }
  })
  return best
}

function buildWallDimensions(outline: Point[]) {
  if (outline.length < 2) return []
  const centroid = {
    x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
    y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length,
  }
  return outline.map((startPoint, index) => {
    const endPoint = outline[(index + 1) % outline.length]!
    const dx = endPoint.x - startPoint.x
    const dy = endPoint.y - startPoint.y
    const length = Math.hypot(dx, dy)
    const mid = { x: (startPoint.x + endPoint.x) / 2, y: (startPoint.y + endPoint.y) / 2 }
    let nx = dy / (length || 1)
    let ny = -dx / (length || 1)
    if ((mid.x - centroid.x) * nx + (mid.y - centroid.y) * ny < 0) {
      nx = -nx
      ny = -ny
    }
    const offset = 240
    const start = { x: startPoint.x + nx * offset, y: startPoint.y + ny * offset }
    const end = { x: endPoint.x + nx * offset, y: endPoint.y + ny * offset }
    const tick = 90
    const text = { x: mid.x + nx * (offset + 220), y: mid.y + ny * (offset + 220) }
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI
    if (angle > 90 || angle < -90) angle += 180
    return {
      key: `dim-${index}`,
      start,
      end,
      tickStart: { x: start.x - nx * tick, y: start.y - ny * tick },
      tickEnd: { x: start.x + nx * tick, y: start.y + ny * tick },
      endTickStart: { x: end.x - nx * tick, y: end.y - ny * tick },
      endTickEnd: { x: end.x + nx * tick, y: end.y + ny * tick },
      text,
      transform: `rotate(${angle.toFixed(1)} ${text.x} ${text.y})`,
      label: formatLength(length),
    }
  })
}

function pointsAttr(points: Point[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(' ')
}

function equipmentColor(kind: string): string {
  return EQUIPMENT_COLORS[kind] ?? '#e5e7eb'
}

function cableColor(kind: string): string {
  return CABLE_COLORS[kind] ?? '#64748b'
}

function findRect(id: string): Rect | null {
  const equipment = props.scene.equipment.find((item) => item.id === id)
  if (equipment) return equipment.rect
  const row = props.scene.rows.find((item) => item.id === id)
  if (row) return { x: row.x, y: row.y, w: row.length, h: row.depth }
  const manual = props.doc.items.find((item) => item.id === id)
  if (manual && (manual.kind === 'column' || manual.kind === 'keepout')) return manual.rect
  return null
}

function findTray(id: string) {
  return props.scene.trays.find((tray) => tray.id === id)
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}

function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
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

function snap(point: Point, event?: PointerEvent | MouseEvent): Point {
  if (event?.shiftKey) {
    return { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }
  }
  const threshold = viewRect.value.w / 200
  for (const vertex of props.doc.room.outline) {
    if (Math.hypot(vertex.x - point.x, vertex.y - point.y) <= threshold) {
      return { x: vertex.x, y: vertex.y }
    }
  }
  return { x: Math.round(point.x / 100) * 100, y: Math.round(point.y / 100) * 100 }
}

function nearestEdge(point: Point): { index: number; point: Point; distance: number } | null {
  const outline = props.doc.room.outline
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
    emit('commit-outline', draftOutline.value.map((point) => ({ ...point })))
  }
  draftOutline.value = []
}

function closeTray(): void {
  if (draftTray.value.length >= 2) {
    emit('commit-tray', draftTray.value.map((point) => ({ ...point })))
  }
  draftTray.value = []
}

function onPointerDown(event: PointerEvent): void {
  const element = event.target as Element | null
  const trayPoint = element?.closest('[data-tray-point]')
  const vertex = element?.closest('[data-vertex]')
  const item = element?.closest('[data-id]')

  if (event.button === 1 || props.tool === 'pan') {
    drag.value = {
      type: 'pan',
      startClient: { x: event.clientX, y: event.clientY },
      startView: { x: view.panX, y: view.panY },
    }
    svgRef.value?.setPointerCapture(event.pointerId)
    event.preventDefault()
    return
  }

  if (trayPoint && props.tool === 'select') {
    const trayId = trayPoint.getAttribute('data-tray-point')
    const index = Number(trayPoint.getAttribute('data-tray-index'))
    const tray = trayId ? findTray(trayId) : undefined
    if (trayId && tray && Number.isFinite(index) && tray.points[index]) {
      drag.value = { type: 'tray-point', id: trayId, index, current: { ...tray.points[index]! } }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
  }

  if (vertex && props.tool === 'select' && props.stage === 'room') {
    const index = Number(vertex.getAttribute('data-vertex'))
    const point = props.doc.room.outline[index]
    if (point) {
      drag.value = { type: 'vertex', index, current: { ...point } }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
  }

  if (item && props.tool === 'select') {
    const id = item.getAttribute('data-id')
    if (!id) return
    emit('select', id)
    const rect = findRect(id)
    if (rect) {
      drag.value = {
        type: 'item',
        id,
        startWorld: worldFromEvent(event),
        original: { ...rect },
        current: { ...rect },
      }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
    }
    return
  }

  const rawPoint = snap(worldFromEvent(event), event)
  const point =
    props.tool === 'draw-room' ? constrainDraftPoint(rawPoint, event.shiftKey) : rawPoint
  if (props.tool === 'draw-room') {
    if (draftOutline.value.length >= 3 && isNearFirst(rawPoint)) {
      closeOutline()
      return
    }
    draftOutline.value = [...draftOutline.value, point]
    return
  }
  if (props.tool === 'draw-tray') {
    draftTray.value = [...draftTray.value, point]
    return
  }
  if (props.tool.startsWith('place-')) {
    emit('place', props.tool, point)
    return
  }
  emit('select', null)
}

function onPointerMove(event: PointerEvent): void {
  const world = worldFromEvent(event)
  const preview =
    props.tool === 'draw-room' && draftOutline.value.length
      ? constrainDraftPoint(snap(world, event), event.shiftKey)
      : world
  emit('cursor', preview)
  hoverPoint.value = preview
  const state = drag.value
  if (!state) return

  if (state.type === 'pan') {
    const scale = viewRect.value.w / Math.max(1, svgRef.value?.getBoundingClientRect().width ?? 1)
    view.panX = state.startView.x + (event.clientX - state.startClient.x) * scale
    view.panY = state.startView.y + (event.clientY - state.startClient.y) * scale
    return
  }
  if (state.type === 'item') {
    const point = snap(world, event)
    const dx = point.x - state.startWorld.x
    const dy = point.y - state.startWorld.y
    state.current = { ...state.original, x: state.original.x + dx, y: state.original.y + dy }
    return
  }
  if (state.type === 'vertex') {
    state.current = snap(world, event)
    return
  }
  if (state.type === 'tray-point') {
    state.current = snap(world, event)
  }
}

function onPointerUp(event: PointerEvent): void {
  const state = drag.value
  drag.value = null
  try {
    svgRef.value?.releasePointerCapture(event.pointerId)
  } catch {
    // 指针已释放或未捕获时忽略
  }
  if (!state) return
  if (state.type === 'item') {
    if (!sameRect(state.original, state.current)) emit('commit-move', state.id, state.current)
  } else if (state.type === 'vertex') {
    const original = props.doc.room.outline[state.index]
    if (original && !samePoint(original, state.current)) {
      emit('commit-vertex', state.index, state.current)
    }
  } else if (state.type === 'tray-point') {
    const tray = findTray(state.id)
    const original = tray?.points[state.index]
    if (original && !samePoint(original, state.current)) {
      emit('commit-tray-point', state.id, state.index, state.current)
    }
  }
}

function onPointerLeave(): void {
  hoverPoint.value = null
}

function onDoubleClick(event: MouseEvent): void {
  if (props.tool === 'draw-room') {
    closeOutline()
    return
  }
  if (props.tool === 'draw-tray') {
    closeTray()
    return
  }
  if (props.tool !== 'select' || props.stage !== 'room') return
  const world = worldFromEvent(event)
  const vertex = nearestVertex(world)
  if (vertex && vertex.distance <= vertexHitRadius.value) {
    emit('delete-vertex', vertex.index)
    return
  }
  const edge = nearestEdge(world)
  if (!edge || edge.distance > viewRect.value.w / 100) return
  const endpoints = [
    props.doc.room.outline[edge.index]!,
    props.doc.room.outline[(edge.index + 1) % props.doc.room.outline.length]!,
  ]
  if (endpoints.some((endpoint) => Math.hypot(endpoint.x - edge.point.x, endpoint.y - edge.point.y) < 300)) {
    return
  }
  emit('insert-vertex', edge.index, snap(edge.point, event))
}

function onWheel(event: WheelEvent): void {
  const factor = Math.exp(-event.deltaY * 0.0012)
  view.zoom = Math.min(8, Math.max(0.15, view.zoom * factor))
}

function fit(): void {
  view.zoom = 1
  view.panX = 0
  view.panY = 0
}

function zoomBy(factor: number): void {
  view.zoom = Math.min(8, Math.max(0.15, view.zoom * factor))
}

function onKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'Escape') {
    draftOutline.value = []
    draftTray.value = []
    drag.value = null
    return
  }
  if (event.key === 'Enter') {
    if (props.tool === 'draw-room') closeOutline()
    if (props.tool === 'draw-tray') closeTray()
    return
  }
  if (event.key === 'Backspace' && props.tool === 'draw-room' && draftOutline.value.length) {
    draftOutline.value = draftOutline.value.slice(0, -1)
    event.preventDefault()
    return
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    emit('delete-selection')
  }
}

watch(
  () => props.tool,
  () => {
    draftOutline.value = []
    draftTray.value = []
    drag.value = null
  },
)

onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))

defineExpose({ fit, zoomBy })
</script>

<style scoped>
.room-canvas {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: auto;
  min-height: 360px;
  max-height: 760px;
  overflow: hidden;
  border: 1px solid var(--color-base-300);
  border-radius: 0.35rem;
  background: #ffffff;
}

.room-svg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  touch-action: none;
  user-select: none;
  cursor: default;
}

.tool-pan .room-svg {
  cursor: grab;
}

.tool-draw-room .room-svg,
.tool-draw-tray .room-svg,
.tool-place-cabinet .room-svg,
.tool-place-row .room-svg,
.tool-place-power .room-svg,
.tool-place-battery .room-svg,
.tool-place-ac .room-svg,
.tool-place-feeder .room-svg,
.tool-place-column .room-svg,
.tool-place-keepout .room-svg {
  cursor: crosshair;
}

.grid-line {
  stroke: #e5e7eb;
  stroke-width: 0.6;
}

.grid-major {
  stroke: #d1d5db;
  stroke-width: 0.9;
}

.room-outline {
  fill: #fbfaf6;
  stroke: #374151;
  stroke-width: 2.5;
}

.dim-line {
  stroke: #64748b;
  stroke-width: 0.8;
  opacity: 0.8;
}

.dim-line.is-major {
  stroke: #334155;
  stroke-width: 1;
  opacity: 0.9;
}

.dim-text {
  font-size: 240px;
  font-weight: 600;
  fill: #475569;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 56px;
  stroke-linejoin: round;
  pointer-events: none;
}

.dim-text.is-major {
  font-size: 280px;
  fill: #1f2937;
}

.dim-text.live {
  fill: #2563eb;
}

.dim-text.is-scale {
  font-size: 220px;
  fill: #334155;
}

.scale-line {
  stroke: #334155;
  stroke-width: 1.2;
  opacity: 0.85;
}

.keepout-rect {
  fill: #f3f4f6;
  stroke: #9ca3af;
  stroke-width: 1;
  stroke-dasharray: 6 4;
}

.row-rect {
  fill: transparent;
  stroke: #94a3b8;
  stroke-width: 1;
  stroke-dasharray: 5 4;
}

.row-band.is-selected .row-rect {
  stroke: #2563eb;
  stroke-width: 2;
}

.row-label {
  font-size: 180px;
  font-weight: 700;
  fill: #64748b;
  pointer-events: none;
}

.slot {
  stroke: #cbd5e1;
  stroke-width: 0.5;
}

.slot-free {
  fill: transparent;
}

.slot-blocked {
  fill: #e5e7eb;
}

.slot-locked {
  fill: #bfdbfe;
}

.slot-auto {
  fill: transparent;
}

.column-rect {
  fill: #8b8b8b;
  stroke: #4b5563;
  stroke-width: 1.5;
}

.column-rect.is-selected {
  stroke: #2563eb;
}

.equipment-rect {
  stroke: #374151;
  stroke-width: 1.1;
}

.row-band.is-stale,
.equipment.is-stale,
.tray.is-stale {
  opacity: 0.5;
}

.row-band.is-dragging,
.equipment.is-dragging {
  opacity: 0.35;
}

.equipment.is-locked .equipment-rect {
  stroke-width: 2;
}

.equipment.is-selected .equipment-rect {
  stroke: #2563eb;
  stroke-width: 2.6;
}

.equipment.is-outside .equipment-rect {
  stroke: #dc2626;
  stroke-width: 2.6;
}

.equipment.is-changed .equipment-rect {
  animation: changed-pulse 0.8s ease-in-out 2;
}

.equipment-label {
  font-size: 150px;
  fill: #111827;
  pointer-events: none;
}

.feeder-label {
  fill: #b91c1c;
  font-size: 130px;
}

.lock-dot {
  fill: #2563eb;
  stroke: #ffffff;
  stroke-width: 1;
}

.tray-line {
  stroke: #b08968;
  opacity: 0.8;
}

.tray.is-selected .tray-line {
  stroke: #2563eb;
  opacity: 1;
}

.tray.is-outside .tray-line {
  stroke: #dc2626;
}

.selection-rect {
  fill: none;
  stroke: #2563eb;
  stroke-width: 2;
  stroke-dasharray: 8 5;
}

.vertex-hit {
  fill: transparent;
  pointer-events: all;
  cursor: grab;
}

.preview-outline {
  fill: rgba(37, 99, 235, 0.08);
  stroke: #2563eb;
  stroke-width: 1.8;
  stroke-dasharray: 8 5;
}

.preview-handle {
  fill: rgba(37, 99, 235, 0.18);
  stroke: #1d4ed8;
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}

.preview-rect {
  fill: rgba(37, 99, 235, 0.12);
  stroke: #2563eb;
  stroke-width: 1.8;
  stroke-dasharray: 8 5;
}

.preview-label {
  fill: #1d4ed8;
  font-size: 220px;
  font-weight: 600;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 60px;
}

.preview-tray-line {
  stroke: #2563eb;
  stroke-width: 120;
  stroke-dasharray: 10 6;
}

.dim-line.is-preview {
  stroke: #2563eb;
  stroke-dasharray: 7 5;
}

.dim-text.is-preview {
  fill: #1d4ed8;
}

.handle {
  fill: #ffffff;
  stroke: #2563eb;
  stroke-width: 1.5;
  cursor: pointer;
}

.vertex-handle {
  fill: #ffffff;
}

.vertex-handle:hover,
.vertex-handle.is-active {
  fill: #2563eb;
}

.tray-handle {
  fill: #ffffff;
}

.draft-line {
  stroke: #2563eb;
  stroke-width: 2;
  stroke-dasharray: 6 4;
}

.draft-handle {
  fill: #dbeafe;
}

.canvas-hint {
  position: absolute;
  left: 0.6rem;
  bottom: 0.5rem;
  max-width: calc(100% - 1.2rem);
  padding: 0.2rem 0.45rem;
  font-size: 10px;
  color: #64748b;
  background: rgb(255 255 255 / 0.86);
  border: 1px solid #e5e7eb;
  border-radius: 0.25rem;
  pointer-events: none;
}

@keyframes changed-pulse {
  0%,
  100% {
    fill-opacity: 1;
  }
  50% {
    fill-opacity: 0.35;
  }
}
</style>
