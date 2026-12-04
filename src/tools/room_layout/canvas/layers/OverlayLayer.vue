<script setup lang="ts">
import DimensionShape from '../DimensionShape.vue'
import OpeningSymbol from '../OpeningSymbol.vue'
import type { DimensionGeometry } from '../../model/dimensions'
import type { BBox, OpeningKind, OpeningSide, OpeningSwing } from '../../model/types'
import type { Point, Rect } from '../../types'

type CanvasDimension = DimensionGeometry & { major?: boolean; redundant?: boolean }

defineProps<{
  previewOutline: Point[] | null
  previewDims: CanvasDimension[]
  previewVertex: Point | null
  ghostRect: { rect: Rect; rotation: number } | null
  ghostRectTransform: string | undefined
  previewRect: { item: { angle: number; origin: Point }; rect: Rect } | null
  openingPreview: {
    kind: OpeningKind
    point: Point
    angle: number
    width: number
    swing?: OpeningSwing
    side?: OpeningSide
    valid: boolean
  } | null
  previewOpeningLabel: Point
  openingThickness: number
  openingFrame: (point: Point, angle: number) => { sign: number }
  previewTrayPoints: Point[] | null
  previewTrayLength: number
  selectedBoxes: Array<{ id: string; box: BBox; primary: boolean }>
  selectedPose: { rect: Rect; angle: number; origin: Point } | null
  selectedIds: string[]
  groupDragBox: BBox | null
  boxRect: Rect | null
  stage: string
  outlineEdges: Array<{ index: number; start: Point; end: Point }>
  edgeHitWidth: number
  edgeCursor: (index: number) => string
  highlightEdgeIndex: number
  activeOutline: Point[]
  vertexHitRadius: number
  activeVertexIndex: number
  selectedVertexIndex: number
  northCompass: { cx: number; cy: number; radius: number; angle: number; labelGap: number }
  northNeedles: { north: string; south: string }
  labelFontSize: number
  labelHaloWidth: number
  onNorthPick: () => void
  isDrawing: boolean
  draftLinePoints: Point[]
  draftSegment: { text: Point; transform: string; label: string; angle: string } | null
  showDimensions: boolean
  draftOutline: Point[]
  tool: string
  cursorRays: Array<{ dir: string; from: Point; to: Point }>
  cursorRayTicks: Array<{ dir: string; x1: number; y1: number; x2: number; y2: number }>
  hoverPoint: Point | null
  screen: { px: (value: number) => number }
  cursorRayLabels: Array<{ dir: string; x: number; y: number; anchor: string; text: string }>
  formatLength: (value: number) => string
  poseTransform: (angle: number, origin: Point) => string | undefined
  pointsAttr: (points: Point[]) => string
  dash: (visible: number, gap: number) => string
}>()
</script>

<template>
  <g v-if="previewOutline" id="layer-preview" pointer-events="none">
    <polygon
      :points="pointsAttr(previewOutline)"
      class="preview-outline"
      :style="{ strokeDasharray: dash(8, 5) }"
      vector-effect="non-scaling-stroke"
    />
    <DimensionShape
      v-for="dim in previewDims"
      :key="dim.key"
      :dim="dim"
      tone="preview"
      :font-size="labelFontSize"
      :halo-width="labelHaloWidth"
    />
    <circle
      v-if="previewVertex"
      :cx="previewVertex.x"
      :cy="previewVertex.y"
      :r="vertexHitRadius"
      class="preview-handle"
      vector-effect="non-scaling-stroke"
    />
  </g>

  <g v-if="ghostRect" id="layer-ghost-rect" pointer-events="none">
    <g :transform="ghostRectTransform">
      <rect
        :x="ghostRect.rect.x"
        :y="ghostRect.rect.y"
        :width="ghostRect.rect.w"
        :height="ghostRect.rect.h"
        class="preview-rect"
        :style="{ strokeDasharray: dash(8, 5) }"
        vector-effect="non-scaling-stroke"
      />
      <text
        :x="ghostRect.rect.x + ghostRect.rect.w / 2"
        :y="ghostRect.rect.y - 120"
        class="preview-label"
        text-anchor="middle"
      >
        {{ formatLength(ghostRect.rect.w) }} × {{ formatLength(ghostRect.rect.h) }}
      </text>
    </g>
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
      :style="{ strokeDasharray: dash(8, 5) }"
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

  <g v-if="openingPreview" id="layer-preview-opening" pointer-events="none">
    <OpeningSymbol
      :kind="openingPreview.kind"
      :point="openingPreview.point"
      :angle="openingPreview.angle"
      :width="openingPreview.width"
      :thickness="openingThickness"
      :swing="openingPreview.swing"
      :side="openingPreview.side"
      :sign="openingFrame(openingPreview.point, openingPreview.angle).sign"
      preview
      :invalid="!openingPreview.valid"
    />
    <text
      :x="previewOpeningLabel.x"
      :y="previewOpeningLabel.y"
      :class="['preview-label', { 'is-invalid': !openingPreview.valid }]"
      text-anchor="middle"
      dominant-baseline="middle"
    >
      {{ formatLength(openingPreview.width) }}{{ openingPreview.valid ? '' : ' · 不可放' }}
    </text>
  </g>

  <g v-if="previewTrayPoints" id="layer-preview-tray" pointer-events="none">
    <polyline
      :points="pointsAttr(previewTrayPoints)"
      fill="none"
      class="preview-tray-line"
      :style="{ strokeDasharray: dash(10, 6) }"
      vector-effect="non-scaling-stroke"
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
    <!-- 多选：每个选中项一个外接虚线框（主选中实线加粗） -->
    <rect
      v-for="extent in selectedBoxes"
      :key="`sel-${extent.id}`"
      :x="extent.box.minX - 30"
      :y="extent.box.minY - 30"
      :width="extent.box.width + 60"
      :height="extent.box.height + 60"
      :class="['selection-rect', { 'is-primary': extent.primary }]"
      :style="extent.primary ? undefined : { strokeDasharray: dash(8, 5) }"
      vector-effect="non-scaling-stroke"
    />
    <g v-if="selectedPose" :transform="poseTransform(selectedPose.angle, selectedPose.origin)">
      <rect
        v-if="selectedIds.length <= 1"
        :x="selectedPose.rect.x - 30"
        :y="selectedPose.rect.y - 30"
        :width="selectedPose.rect.w + 60"
        :height="selectedPose.rect.h + 60"
        class="selection-rect"
        :style="{ strokeDasharray: dash(8, 5) }"
        vector-effect="non-scaling-stroke"
      />
    </g>
    <!-- 多选整组拖动：跟随指针的联合预览框 -->
    <rect
      v-if="groupDragBox"
      :x="groupDragBox.minX - 30"
      :y="groupDragBox.minY - 30"
      :width="groupDragBox.width + 60"
      :height="groupDragBox.height + 60"
      class="selection-rect is-group"
      :style="{ strokeDasharray: dash(12, 6) }"
      vector-effect="non-scaling-stroke"
    />
    <!-- 框选矩形 -->
    <rect
      v-if="boxRect"
      :x="boxRect.x"
      :y="boxRect.y"
      :width="boxRect.w"
      :height="boxRect.h"
      class="select-box"
      vector-effect="non-scaling-stroke"
    />
  </g>

  <g v-if="stage === 'room'" id="layer-room-handles">
    <!-- 边命中层：透明粗线，放在顶点下面，保证顶点优先命中 -->
    <line
      v-for="edge in outlineEdges"
      :key="`edge-hit-${edge.index}`"
      :data-edge="edge.index"
      :x1="edge.start.x"
      :y1="edge.start.y"
      :x2="edge.end.x"
      :y2="edge.end.y"
      :style="{ strokeWidth: edgeHitWidth, cursor: edgeCursor(edge.index) }"
      class="edge-hit"
    />
    <line
      v-if="highlightEdgeIndex >= 0"
      :x1="outlineEdges[highlightEdgeIndex]?.start.x"
      :y1="outlineEdges[highlightEdgeIndex]?.start.y"
      :x2="outlineEdges[highlightEdgeIndex]?.end.x"
      :y2="outlineEdges[highlightEdgeIndex]?.end.y"
      class="edge-active"
      pointer-events="none"
      vector-effect="non-scaling-stroke"
    />
    <circle
      v-for="(point, index) in activeOutline"
      :key="`vertex-hit-${index}`"
      :data-vertex="index"
      :cx="point.x"
      :cy="point.y"
      :r="vertexHitRadius"
      class="vertex-hit"
    />
    <circle
      v-for="(point, index) in activeOutline"
      :key="`vertex-${index}`"
      :cx="point.x"
      :cy="point.y"
      :r="90"
      :class="[
        'handle',
        'vertex-handle',
        {
          'is-active': activeVertexIndex === index,
          'is-selected': selectedVertexIndex === index,
        },
      ]"
      pointer-events="none"
      vector-effect="non-scaling-stroke"
    />
  </g>

  <g id="layer-north">
    <circle
      :cx="northCompass.cx"
      :cy="northCompass.cy"
      :r="northCompass.radius"
      class="north-ring"
      pointer-events="all"
      @pointerdown.stop="onNorthPick"
      vector-effect="non-scaling-stroke"
    />
    <g
      :transform="`rotate(${northCompass.angle} ${northCompass.cx} ${northCompass.cy})`"
      pointer-events="none"
    >
      <polygon :points="northNeedles.north" class="north-needle" />
      <polygon :points="northNeedles.south" class="north-needle-back" />
    </g>
    <text
      :x="northCompass.cx"
      :y="northCompass.cy - northCompass.radius - northCompass.labelGap"
      class="north-label"
      :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
      text-anchor="middle"
      dominant-baseline="auto"
      pointer-events="none"
    >
      N
    </text>
  </g>

  <g v-if="isDrawing" id="layer-draft" pointer-events="none">
    <polyline
      v-if="draftLinePoints.length >= 2"
      :points="pointsAttr(draftLinePoints)"
      class="draft-line"
      fill="none"
      :style="{ strokeDasharray: dash(6, 4) }"
      vector-effect="non-scaling-stroke"
    />
    <text
      v-if="draftSegment && showDimensions"
      :x="draftSegment.text.x"
      :y="draftSegment.text.y"
      :transform="draftSegment.transform"
      class="dim-text live"
      :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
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
  <g v-if="hoverPoint && tool !== 'pan'" id="layer-crosshair" pointer-events="none">
    <line
      v-for="ray in cursorRays"
      :key="`ray-${ray.dir}`"
      :data-dir="ray.dir"
      :x1="ray.from.x"
      :y1="ray.from.y"
      :x2="ray.to.x"
      :y2="ray.to.y"
      class="crosshair-ray"
      vector-effect="non-scaling-stroke"
    />
    <!-- 射线末端：被墙/实体挡住的那个点，画一道短 tick 当作测点 -->
    <line
      v-for="tick in cursorRayTicks"
      :key="`tick-${tick.dir}`"
      :x1="tick.x1"
      :y1="tick.y1"
      :x2="tick.x2"
      :y2="tick.y2"
      class="crosshair-tick"
      vector-effect="non-scaling-stroke"
    />
    <!-- 光标处始终有一个小十字：即使被实体包住也看得见光标 -->
    <line
      :x1="hoverPoint.x - screen.px(11)"
      :y1="hoverPoint.y"
      :x2="hoverPoint.x + screen.px(11)"
      :y2="hoverPoint.y"
      class="crosshair-arm"
      vector-effect="non-scaling-stroke"
    />
    <line
      :x1="hoverPoint.x"
      :y1="hoverPoint.y - screen.px(11)"
      :x2="hoverPoint.x"
      :y2="hoverPoint.y + screen.px(11)"
      class="crosshair-arm"
      vector-effect="non-scaling-stroke"
    />
    <circle :cx="hoverPoint.x" :cy="hoverPoint.y" :r="screen.px(2.2)" class="crosshair-dot" />
    <!-- 距离读数就在十字光标射线上：每根射线到遮挡物的净距 -->
    <text
      v-for="label in cursorRayLabels"
      :key="`label-${label.dir}`"
      :x="label.x"
      :y="label.y"
      :text-anchor="label.anchor"
      class="crosshair-label"
      dominant-baseline="middle"
      :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
    >
      {{ label.text }}
    </text>
  </g>
</template>
