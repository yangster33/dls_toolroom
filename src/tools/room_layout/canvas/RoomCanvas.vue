<template>
  <div
    ref="rootRef"
    class="room-canvas"
    :class="[
      `tool-${tool}`,
      { 'is-drawing': isDrawing, 'is-panning': drag?.type === 'pan' },
    ]"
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

      <g id="layer-room">
        <polygon :points="outlinePoints" class="room-fill" pointer-events="none" />
        <path
          v-if="wallBandVisible"
          :d="wallBandPath"
          class="room-wall"
          fill-rule="evenodd"
          :mask="'url(#room-wall-mask)'"
          pointer-events="none"
        />
        <polygon
          v-else
          :points="outlinePoints"
          class="room-wall-thin"
          :style="{ strokeWidth: levelWallThickness }"
          fill="none"
          pointer-events="none"
        />
        <polygon
          v-for="(hole, index) in scene.holes"
          :key="`hole-fill-${index}`"
          :points="pointsAttr(hole)"
          class="room-hole-fill"
          pointer-events="none"
        />
        <polygon
          :points="outlinePoints"
          class="room-inner-line"
          fill="none"
          pointer-events="none"
        />
        <polygon
          v-for="(hole, index) in scene.holes"
          :key="`hole-inner-${index}`"
          :points="pointsAttr(hole)"
          class="room-inner-line"
          fill="none"
          pointer-events="none"
        />
      </g>

      <g v-if="showGuides" id="layer-guides">
        <line
          v-for="guide in guides"
          :key="guide.id"
          :data-guide="guide.id"
          :data-id="guide.id"
          :x1="guide.points[0].x"
          :y1="guide.points[0].y"
          :x2="guide.points[1].x"
          :y2="guide.points[1].y"
          :class="['guide-line', { 'is-selected': guide.id === selection }]"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g id="layer-stairs">
        <g
          v-for="stair in stairs"
          :key="stair.id"
          :data-id="stair.id"
          :class="['stair', { 'is-selected': stair.id === selection }]"
        >
          <rect
            :x="stair.rect.x"
            :y="stair.rect.y"
            :width="stair.rect.w"
            :height="stair.rect.h"
            class="stair-rect"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="stair.rect.x"
            :y1="stair.rect.y"
            :x2="stair.rect.x + stair.rect.w"
            :y2="stair.rect.y + stair.rect.h"
            class="stair-line"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels"
            :x="stair.rect.x + stair.rect.w / 2"
            :y="stair.rect.y + stair.rect.h / 2"
            class="stair-label"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ stairLabel(stair) }}
          </text>
        </g>
      </g>

      <g id="layer-openings">
        <g
          v-for="opening in openings"
          :key="opening.id"
          :data-opening="opening.id"
          :data-id="opening.id"
          :class="[
            'opening',
            `opening-${opening.openingKind}`,
            { 'is-selected': opening.id === selection },
          ]"
          :transform="`rotate(${opening.angle} ${opening.point.x} ${opening.point.y})`"
        >
          <rect
            :x="opening.point.x - opening.width / 2"
            :y="opening.point.y + openingRectOffset(opening)"
            :width="opening.width"
            :height="openingThickness"
            class="opening-marker"
            :style="
              opening.openingKind === 'feeder-window'
                ? { strokeDasharray: dash(8, 4) }
                : undefined
            "
            vector-effect="non-scaling-stroke"
          />
          <circle :cx="opening.point.x" :cy="opening.point.y" r="160" class="opening-hit" />
        </g>
        <text
          v-for="opening in openings"
          v-show="showLabels"
          :key="`opening-label-${opening.id}`"
          :x="openingLabelPoint(opening).x"
          :y="openingLabelPoint(opening).y"
          class="opening-label"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ opening.label }}
        </text>
      </g>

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
          <text :x="scaleBar.x1" :y="scaleBar.y1 - 130" class="dim-text is-scale">
            {{ scaleBar.label }}
          </text>
        </g>
      </g>

      <g v-if="showAngles" id="layer-angles" pointer-events="none">
        <text
          v-for="item in angleLabels"
          :key="item.key"
          :x="item.text.x"
          :y="item.text.y"
          :transform="item.transform"
          class="angle-text"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ item.label }}
        </text>
      </g>

      <g v-if="distanceLabels.length" id="layer-distances" pointer-events="none">
        <text
          v-for="item in distanceLabels"
          :key="item.key"
          :x="item.text.x"
          :y="item.text.y"
          class="distance-text"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ item.label }}
        </text>
      </g>

      <g v-if="snapMarker" id="layer-snap" pointer-events="none">
        <rect
          :x="snapMarker.x - 60"
          :y="snapMarker.y - 60"
          width="120"
          height="120"
          class="snap-box"
          vector-effect="non-scaling-stroke"
        />
        <text
          :x="snapMarker.x + 90"
          :y="snapMarker.y - 90"
          class="snap-label"
          dominant-baseline="middle"
        >
          {{ snapKindLabel }}
        </text>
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
            :style="{ strokeDasharray: dash(6, 4) }"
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

      <g v-if="showRows" id="layer-rows">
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
            :style="{ strokeDasharray: dash(5, 4) }"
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
          <text v-if="showLabels" :x="row.x + 30" :y="row.y - 90" class="row-label">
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

      <g v-if="showEquipment" id="layer-equipment">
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
          :style="{ strokeDasharray: dash(8, 5) }"
          vector-effect="non-scaling-stroke"
        />
        <g v-for="edge in previewDims" :key="`preview-${edge.key}`">
          <line
            :x1="edge.start.x"
            :y1="edge.start.y"
            :x2="edge.end.x"
            :y2="edge.end.y"
            class="dim-line is-preview"
            :style="{ strokeDasharray: dash(7, 5) }"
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
        <g
          :transform="`rotate(${openingPreview.angle} ${openingPreview.point.x} ${openingPreview.point.y})`"
        >
          <rect
            :x="openingPreview.point.x - openingPreview.width / 2"
            :y="openingPreview.point.y + previewOpeningOffset"
            :width="openingPreview.width"
            :height="openingThickness"
            :class="['preview-opening', { 'is-invalid': !openingPreview.valid }]"
            vector-effect="non-scaling-stroke"
          />
        </g>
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
        <g v-if="selectedPose" :transform="poseTransform(selectedPose.angle, selectedPose.origin)">
          <rect
            :x="selectedPose.rect.x - 30"
            :y="selectedPose.rect.y - 30"
            :width="selectedPose.rect.w + 60"
            :height="selectedPose.rect.h + 60"
            class="selection-rect"
            :style="{ strokeDasharray: dash(8, 5) }"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </g>

      <g v-if="stage === 'room'" id="layer-room-handles">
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
          :style="{ strokeDasharray: dash(6, 4) }"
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
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  ColumnItem,
  KeepoutItem,
  LayoutDoc,
  LayoutScene,
  OpeningKind,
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
import { snapPoint, type SnapContext, type SnapKind } from '../model/snap'
import { DEFAULT_SNAP_GRID, normalizeSnapGrid, renderGridStep } from '../model/grid'
import type { PlacementSize } from '../ui/usePlacementPrefs'
import { createScreenSpace, screenScaleOf } from './screenScale'
import { contentBoxOf, contentOverflows, withAspect, type ViewBoxRect } from './viewMath'
import { useViewport } from './useViewport'

const props = withDefaults(
  defineProps<{
    doc: LayoutDoc
    scene: LayoutScene
    stage: StageKey
    tool: ToolMode
    selection: string | null
    changedIds: string[]
    showGrid: boolean
    showLabels: boolean
    showRows: boolean
    showEquipment: boolean
    showTrays: boolean
    showCables: boolean
    showDimensions: boolean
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
    snap: true,
    showAngles: false,
    showGuides: true,
    ortho: false,
    snapGrid: DEFAULT_SNAP_GRID,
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
  'commit-outline': [points: Point[]]
  'commit-vertex': [index: number, point: Point]
  'insert-vertex': [index: number, point: Point]
  'delete-vertex': [index: number]
  'commit-move': [id: string, rect: Rect]
  'commit-tray-point': [id: string, index: number, point: Point]
  'commit-tray': [points: Point[]]
  'place-opening': [payload: OpeningPlacementPayload]
  'commit-opening': [id: string, point: Point, angle: number, wallEdgeIndex: number]
  place: [tool: ToolMode, point: Point]
  'place-rect': [tool: ToolMode, rect: Rect]
  'place-rejected': [message: string]
  'commit-merge': [points: Point[]]
  'commit-cut': [points: Point[]]
  'commit-guide': [points: Point[]]
  'cursor': [point: Point]
  'delete-selection': []
  /** 内容越出当前视图（供状态栏提示"适应"） */
  overflow: [value: boolean]
}>()

type DragState =
  | { type: 'pan'; startClient: Point; startView: { x: number; y: number } }
  | { type: 'item'; id: string; startWorld: Point; original: Rect; current: Rect }
  | { type: 'vertex'; index: number; current: Point }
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

const svgRef = ref<SVGSVGElement | null>(null)
const rootRef = ref<HTMLElement | null>(null)
const drag = ref<DragState | null>(null)
const draftOutline = ref<Point[]>([])
const draftTray = ref<Point[]>([])
const hoverPoint = ref<Point | null>(null)
const canvasSize = ref({ w: 0, h: 0 })
const snapMarker = ref<Point | null>(null)
const snapKind = ref<SnapKind | null>(null)
const snapKindLabel = computed(() => {
  const labels: Record<SnapKind, string> = {
    'guide-end': '辅助线',
    vertex: '顶点',
    'item-corner': '角点',
    midpoint: '中点',
    edge: '边',
    grid: '网格',
  }
  return snapKind.value ? labels[snapKind.value] : ''
})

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

const OPENING_TOOLS: ToolMode[] = ['place-door', 'place-window', 'place-feeder-window']
const OPENING_TOOL_KINDS: Partial<Record<ToolMode, OpeningKind>> = {
  'place-door': 'door',
  'place-window': 'window',
  'place-feeder-window': 'feeder-window',
}

const keepouts = computed(() =>
  props.doc.items.filter((item): item is KeepoutItem => item.kind === 'keepout'),
)
const columns = computed(() =>
  props.doc.items.filter((item): item is ColumnItem => item.kind === 'column'),
)
const activeLevelId = computed(() => activeLevel(props.doc, props.levelId).id)
const activeOutline = computed(() => activeLevel(props.doc, props.levelId).outline)
const stairs = computed(() => stairsVisibleOn(props.doc, activeLevelId.value))
const openings = computed(() => openingsOnLevel(props.doc, activeLevelId.value))
const guides = computed(() =>
  (props.doc.guides ?? []).filter((guide) => guide.levelId === activeLevelId.value),
)
const isOpeningTool = computed(() => OPENING_TOOLS.includes(props.tool))
const isPolygonTool = computed(() =>
  ['draw-room', 'draw-room-merge', 'draw-room-cut'].includes(props.tool),
)

const levelWallThickness = computed(() => activeLevel(props.doc, props.levelId).wallThickness)
const wallBandPath = computed(() =>
  polygonPath([props.scene.wallOutline, props.scene.outline]),
)

const maskRect = computed(() => {
  const bbox = props.scene.bbox
  const margin = Math.max(2000, levelWallThickness.value * 6)
  return {
    x: bbox.minX - margin,
    y: bbox.minY - margin,
    w: bbox.width + margin * 2,
    h: bbox.height + margin * 2,
  }
})

const openingThickness = computed(() => Math.max(levelWallThickness.value, 80))

function roomCentroid(): Point {
  const outline = props.scene.outline
  const count = Math.max(1, outline.length)
  return {
    x: outline.reduce((sum, point) => sum + point.x, 0) / count,
    y: outline.reduce((sum, point) => sum + point.y, 0) / count,
  }
}

function openingFrame(point: Point, angle: number): {
  dir: Point
  normal: Point
  sign: number
} {
  const rad = (angle * Math.PI) / 180
  const dir = { x: Math.cos(rad), y: Math.sin(rad) }
  const normal = { x: -Math.sin(rad), y: Math.cos(rad) }
  const center = roomCentroid()
  const sign =
    (point.x - center.x) * normal.x + (point.y - center.y) * normal.y >= 0 ? 1 : -1
  return { dir, normal, sign }
}

function openingRectOffset(opening: { point: Point; angle: number }): number {
  return openingFrame(opening.point, opening.angle).sign >= 0 ? 0 : -openingThickness.value
}

function openingCutoutPoints(opening: { point: Point; angle: number; width: number }): string {
  const { dir, normal, sign } = openingFrame(opening.point, opening.angle)
  const outwardNorm = { x: normal.x * sign, y: normal.y * sign }
  const halfW = opening.width / 2 + 20
  const inner = -60
  const outer = openingThickness.value + 60
  const corners: Array<[number, number]> = [
    [-halfW, inner],
    [halfW, inner],
    [halfW, outer],
    [-halfW, outer],
  ]
  return corners
    .map(([along, out]) => {
      const x = opening.point.x + dir.x * along + outwardNorm.x * out
      const y = opening.point.y + dir.y * along + outwardNorm.y * out
      return `${x},${y}`
    })
    .join(' ')
}

const openingCutouts = computed(() => openings.value.map(openingCutoutPoints))

function openingLabelPoint(opening: { point: Point; angle: number }): Point {
  const { normal, sign } = openingFrame(opening.point, opening.angle)
  // 标签放在房间内侧，避免贴外墙时被画布裁掉
  const offset = openingThickness.value + 220
  return {
    x: opening.point.x - normal.x * sign * offset,
    y: opening.point.y - normal.y * sign * offset,
  }
}

const previewOpeningOffset = computed(() => {
  const preview = openingPreview.value
  if (!preview) return 0
  return openingFrame(preview.point, preview.angle).sign >= 0 ? 0 : -openingThickness.value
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

function polygonPath(rings: Point[][]): string {
  return rings
    .filter((ring) => ring.length >= 3)
    .map(
      (ring) =>
        `M${ring.map((point) => `${point.x} ${point.y}`).join(' L')} Z`,
    )
    .join(' ')
}

/** 文字旋转统一压到 -90°~90°（正向可读），避免倒字。 */
function readableAngle(angle: number): number {
  let value = angle
  while (value > 90) value -= 180
  while (value < -90) value += 180
  return value
}

const angleLabels = computed(() => {
  const outline = props.scene.outline
  if (outline.length < 2) return []
  const centroid = {
    x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
    y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length,
  }
  const items: Array<{ key: string; text: Point; transform: string; label: string }> = []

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
    const text = { x: mid.x + normalX * 260, y: mid.y + normalY * 260 }
    const raw = (Math.atan2(dy, dx) * 180) / Math.PI
    const angle = (raw + 360) % 360
    items.push({
      key: `edge-angle-${index}`,
      text,
      transform: `rotate(${readableAngle(raw).toFixed(1)} ${text.x} ${text.y})`,
      label: `${angle.toFixed(1)}°`,
    })
  })

  // 顶点夹角（两条相邻边的内角，0~180°）
  outline.forEach((vertex, index) => {
    const previous = outline[(index - 1 + outline.length) % outline.length]!
    const next = outline[(index + 1) % outline.length]!
    const v1 = { x: previous.x - vertex.x, y: previous.y - vertex.y }
    const v2 = { x: next.x - vertex.x, y: next.y - vertex.y }
    const l1 = Math.hypot(v1.x, v1.y)
    const l2 = Math.hypot(v2.x, v2.y)
    if (l1 < 1 || l2 < 1) return
    const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2)))
    const included = (Math.acos(cos) * 180) / Math.PI
    let towardX = centroid.x - vertex.x
    let towardY = centroid.y - vertex.y
    const towardLength = Math.hypot(towardX, towardY) || 1
    towardX /= towardLength
    towardY /= towardLength
    const text = { x: vertex.x + towardX * 420, y: vertex.y + towardY * 420 }
    const rotation =
      (Math.atan2(next.y - vertex.y, next.x - vertex.x) * 180) / Math.PI
    items.push({
      key: `vertex-angle-${index}`,
      text,
      transform: `rotate(${readableAngle(rotation).toFixed(1)} ${text.x} ${text.y})`,
      label: `${included.toFixed(1)}°`,
    })
  })

  return items
})

function stairLabel(stair: { label: string; fromLevelId: string; toLevelId: string }): string {
  const from = props.doc.levels.find((level) => level.id === stair.fromLevelId)
  const to = props.doc.levels.find((level) => level.id === stair.toLevelId)
  return `${stair.label} ${from?.name ?? ''}→${to?.name ?? ''}`.trim()
}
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

const canvasAspect = computed(() =>
  canvasSize.value.w > 0 && canvasSize.value.h > 0 ? canvasSize.value.w / canvasSize.value.h : null,
)

/** 冻结的内容范围：只在挂载 / 切楼层 / 点"适应" / 换文档时更新。 */
const contentBox = ref<ViewBoxRect | null>(null)

function contentBoxFromScene(): ViewBoxRect {
  const bbox = props.scene.bbox
  const width = bbox.width > 0 ? bbox.width : 12000
  const height = bbox.height > 0 ? bbox.height : 8000
  return contentBoxOf({ ...bbox, width, height })
}

/**
 * 视图基准 = 冻结内容 + 容器宽高比。
 * 改墙厚/拖顶点/加图元都不改 contentBox，所以 viewBox 不会被重排；
 * 容器尺寸变化只经 withAspect 扩展覆盖范围，中心不动、zoom/pan 不重置。
 */
const baseView = computed(() =>
  withAspect(contentBox.value ?? contentBoxFromScene(), canvasAspect.value),
)

const viewport = useViewport(() => baseView.value)
const { panX, panY } = viewport
const viewRect = viewport.viewRect

/** 内容是否越出当前视图：只在状态栏提示，不做自动跟随。 */
const contentOverflow = computed(() => contentOverflows(props.scene.bbox, viewRect.value))

watch(contentOverflow, (value) => emit('overflow', value), { immediate: true })

/* 冻结时机：切楼层、换文档；其余几何变更一律不动视图。 */
watch(() => props.levelId, () => freezeBase())
watch(() => props.doc, () => freezeBase())

/** 屏幕尺度：所有"屏幕恒定"的线宽/虚线/命中带都从这里取，见 canvas/screenScale.ts。 */
const screen = computed(() => {
  const { scale: next, canvasMeasured } = screenScaleOf(viewRect.value.w, canvasSize.value.w)
  return createScreenSpace(next, canvasMeasured)
})
const scale = computed(() => screen.value.scale)
const wallBandVisible = computed(
  () =>
    levelWallThickness.value > 0 &&
    levelWallThickness.value * scale.value >= 1.2 &&
    props.scene.wallOutline.length >= 3,
)

const viewBox = computed(() => {
  const rect = viewRect.value
  return `${rect.x.toFixed(1)} ${rect.y.toFixed(1)} ${rect.w.toFixed(1)} ${rect.h.toFixed(1)}`
})

const outlinePoints = computed(() => pointsAttr(activeOutline.value))
const isDrawing = computed(() => draftOutline.value.length > 0 || draftTray.value.length > 0)
const draftLinePoints = computed(() => {
  const points = draftOutline.value.length ? draftOutline.value : draftTray.value
  if (!points.length || !hoverPoint.value) return points
  return [...points, hoverPoint.value]
})

const gridStep = computed(() => renderGridStep(snapGrid.value, scale.value))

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

const activeVertexIndex = computed(() => (drag.value?.type === 'vertex' ? drag.value.index : -1))

function formatLength(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(2)} m`
  return `${Math.round(value)} mm`
}

const isRectangle = computed(() => {
  const outline = activeOutline.value
  if (outline.length !== 4) return false
  return outline.every((point, index) => {
    const next = outline[(index + 1) % outline.length]!
    return Math.abs(point.x - next.x) < 1 || Math.abs(point.y - next.y) < 1
  })
})

const wallDimensions = computed(() => buildWallDimensions(activeOutline.value))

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
  const stair = props.scene.stairs.find((item) => item.id === id)
  if (stair) {
    return { rect: stair.rect, angle: 0, origin: centerOf(stair.rect) }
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
  const outline = activeOutline.value.map((point) => ({ ...point }))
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

const openingPreview = computed<{
  point: Point
  angle: number
  width: number
  valid: boolean
} | null>(() => {
  const state = drag.value
  if (state?.type === 'opening') {
    const opening = props.doc.openings.find((item) => item.id === state.id)
    if (!opening) return null
    return { point: state.current, angle: state.angle, width: opening.width, valid: true }
  }
  if (state?.type === 'draw-opening') {
    const placement = state.placement
    return {
      point: placement.point,
      angle: placement.angle,
      width: placement.width,
      valid: placement.valid,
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
  }
})

const RECT_TOOLS: ToolMode[] = [
  'place-column',
  'place-keepout',
  'place-stair',
  'place-power',
  'place-battery',
  'place-ac',
  'place-feeder',
]
const isRectTool = computed(() => RECT_TOOLS.includes(props.tool))

function normalizeRect(start: Point, end: Point): Rect {
  return {
    x: Math.round(Math.min(start.x, end.x)),
    y: Math.round(Math.min(start.y, end.y)),
    w: Math.round(Math.abs(end.x - start.x)),
    h: Math.round(Math.abs(end.y - start.y)),
  }
}

const ghostRect = computed<{ rect: Rect; rotation: number } | null>(() => {
  const state = drag.value
  if (state?.type === 'draw-item') {
    return { rect: normalizeRect(state.start, state.current), rotation: 0 }
  }
  if (!isRectTool.value || !hoverPoint.value || !props.placement) return null
  const point = snapAt(hoverPoint.value)
  const size = props.placement
  return {
    rect: {
      x: Math.round((point.x - size.w / 2) / 100) * 100,
      y: Math.round((point.y - size.h / 2) / 100) * 100,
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

/**
 * 屏幕恒定虚线（单位：屏幕像素）。
 *
 * 只给带 `vector-effect="non-scaling-stroke"` 的元素用：这类元素的
 * `stroke-dasharray` 由浏览器按屏幕像素解释，因此这里**不能**再乘 scale，
 * 否则会得到反向补偿（缩小视图虚线变长直至整条实线、放大变成点线）。
 */
function dash(visible: number, gap: number): string {
  return screen.value.dash(visible, gap)
}

function formatMm(value: number): string {
  return `${Math.round(value)} mm`
}

const distanceLabels = computed(() => {
  const labels: Array<{ key: string; text: Point; label: string }> = []
  const preview = openingPreview.value
  if (preview) {
    const edge = nearestWallEdge(props.scene.outline, preview.point)
    if (edge) {
      const half = preview.width / 2
      const left = edge.t * edge.length - half
      const right = (1 - edge.t) * edge.length - half
      const anchor = { x: preview.point.x, y: preview.point.y + 300 }
      labels.push({ key: 'open-left', text: anchor, label: `距左角 ${formatMm(left)}` })
      labels.push({
        key: 'open-right',
        text: { x: anchor.x, y: anchor.y + 220 },
        label: `距右角 ${formatMm(right)}`,
      })
      let nearest: number | null = null
      for (const other of props.scene.openings) {
        const otherEdge = nearestWallEdge(props.scene.outline, other.point)
        if (!otherEdge || otherEdge.index !== edge.index) continue
        const gap =
          Math.abs(otherEdge.t - edge.t) * edge.length - (other.width + preview.width) / 2
        if (nearest === null || gap < nearest) nearest = gap
      }
      if (nearest !== null) {
        labels.push({
          key: 'open-near',
          text: { x: anchor.x, y: anchor.y + 440 },
          label: `距洞口 ${formatMm(nearest)}`,
        })
      }
    }
  }
  const ghost = ghostRect.value
  if (ghost) {
    const center = {
      x: ghost.rect.x + ghost.rect.w / 2,
      y: ghost.rect.y + ghost.rect.h / 2,
    }
    const edge = nearestWallEdge(props.scene.outline, center)
    if (edge) {
      labels.push({
        key: 'ghost-wall',
        text: { x: center.x, y: ghost.rect.y - 320 },
        label: `距墙 ${formatMm(edge.distance)}`,
      })
    }
  }
  return labels
})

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
  const stair = props.scene.stairs.find((item) => item.id === id)
  if (stair) return stair.rect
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

function snapContext(): SnapContext {
  const rects: Array<{ rect: Rect; rotation?: number }> = []
  for (const item of props.doc.items) {
    if (item.kind === 'column' || item.kind === 'keepout') {
      rects.push({ rect: item.rect })
    } else if (item.kind !== 'row' && item.kind !== 'tray') {
      rects.push({ rect: item.rect, rotation: item.rotation ?? 0 })
    }
  }
  for (const stair of props.scene.stairs) rects.push({ rect: stair.rect })
  const points = props.doc.openings
    .filter((opening) => opening.levelId === activeLevelId.value)
    .map((opening) => ({ ...opening.point }))
  return {
    outline: props.scene.outline,
    holes: props.scene.holes,
    rects,
    points,
    guides: guides.value,
  }
}

function snapAt(
  point: Point,
  event?: { shiftKey?: boolean; altKey?: boolean },
): Point {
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
  const result = snapPoint(snapContext(), point, {
    enabled: true,
    radius,
    // 吸附步长与缩放解耦：始终是用户设定的 snapGrid
    gridStep: snapGrid.value,
  })
  snapMarker.value = result.snapped ? result.point : null
  snapKind.value = result.snapped ? result.kind : null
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

function onPointerDown(event: PointerEvent): void {
  const element = event.target as Element | null
  const trayPoint = element?.closest('[data-tray-point]')
  const vertex = element?.closest('[data-vertex]')
  const item = element?.closest('[data-id]')

  if (event.button === 1 || props.tool === 'pan') {
    drag.value = {
      type: 'pan',
      startClient: { x: event.clientX, y: event.clientY },
      startView: { x: panX.value, y: panY.value },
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
    const point = activeOutline.value[index]
    if (point) {
      drag.value = { type: 'vertex', index, current: { ...point } }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
  }

  const guideElement = element?.closest('[data-guide]')
  if (guideElement && props.tool === 'select') {
    const id = guideElement.getAttribute('data-guide')
    if (id) emit('select', id)
    return
  }

  const openingElement = element?.closest('[data-opening]')
  if (openingElement && props.tool === 'select') {    const id = openingElement.getAttribute('data-opening')
    const opening = id ? props.doc.openings.find((item) => item.id === id) : undefined
    if (id && opening) {
      emit('select', id)
      drag.value = {
        type: 'opening',
        id,
        current: { ...opening.point },
        angle: opening.angle,
        wallEdgeIndex: opening.wallEdgeIndex ?? 0,
      }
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

  const rawPoint = snapAt(worldFromEvent(event), event)
  const point = isPolygonTool.value
    ? constrainDraftPoint(rawPoint, event.shiftKey || !props.ortho)
    : rawPoint
  if (isPolygonTool.value) {
    if (draftOutline.value.length >= 3 && isNearFirst(rawPoint)) {
      closeOutline()
      return
    }
    draftOutline.value = [...draftOutline.value, point]
    return
  }
  if (props.tool === 'draw-guide') {
    const start = draftTray.value[0]
    if (!start) {
      draftTray.value = [point]
      return
    }
    draftTray.value = []
    emit('commit-guide', [start, point])
    return
  }
  if (isRectTool.value) {
    drag.value = { type: 'draw-item', tool: props.tool, start: point, current: point }
    svgRef.value?.setPointerCapture(event.pointerId)
    event.preventDefault()
    return
  }
  if (isOpeningTool.value) {
    const edge = nearestWallEdge(activeOutline.value, rawPoint)
    if (!edge || edge.distance > MAX_OPENING_WALL_DISTANCE) {
      emit('place-rejected', '门窗要贴在墙上（离墙 600 mm 内）')
      return
    }
    const startT = projectOnEdge(activeOutline.value, edge.index, rawPoint).t
    drag.value = {
      type: 'draw-opening',
      kind: OPENING_TOOL_KINDS[props.tool] ?? 'door',
      edge,
      startT,
      currentT: startT,
      placement: clampOpeningOnWall(activeOutline.value, edge, props.placement?.width ?? 900),
    }
    svgRef.value?.setPointerCapture(event.pointerId)
    event.preventDefault()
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
  const snapped = snapAt(world, event)
  const preview =
    isPolygonTool.value && draftOutline.value.length
      ? constrainDraftPoint(snapped, event.shiftKey || !props.ortho)
      : snapped
  emit('cursor', preview)
  hoverPoint.value = preview
  const state = drag.value
  if (!state) return

  if (state.type === 'pan') {
    snapMarker.value = null
    const scaleValue =
      viewRect.value.w / Math.max(1, svgRef.value?.getBoundingClientRect().width ?? 1)
    panX.value = state.startView.x - (event.clientX - state.startClient.x) * scaleValue
    panY.value = state.startView.y - (event.clientY - state.startClient.y) * scaleValue
    return
  }
  if (state.type === 'item') {
    const point = snapAt(world, event)
    const dx = point.x - state.startWorld.x
    const dy = point.y - state.startWorld.y
    state.current = { ...state.original, x: state.original.x + dx, y: state.original.y + dy }
    return
  }
  if (state.type === 'vertex') {
    state.current = snapAt(world, event)
    return
  }
  if (state.type === 'tray-point') {
    state.current = snapAt(world, event)
    return
  }
  if (state.type === 'draw-item') {
    state.current = snapAt(world, event)
    return
  }
  if (state.type === 'draw-opening') {
    const t = projectOnEdge(activeOutline.value, state.edge.index, world).t
    state.currentT = t
    state.placement = openingFromSpan(activeOutline.value, state.edge, state.startT, t)
    return
  }
  if (state.type === 'opening') {
    const edge = nearestWallEdge(activeOutline.value, world)
    if (edge) {
      state.current = { x: edge.point.x, y: edge.point.y }
      state.angle = edge.angle
      state.wallEdgeIndex = edge.index
    }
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
    const original = activeOutline.value[state.index]
    if (original && !samePoint(original, state.current)) {
      emit('commit-vertex', state.index, state.current)
    }
  } else if (state.type === 'tray-point') {
    const tray = findTray(state.id)
    const original = tray?.points[state.index]
    if (original && !samePoint(original, state.current)) {
      emit('commit-tray-point', state.id, state.index, state.current)
    }
  } else if (state.type === 'opening') {
    const opening = props.doc.openings.find((item) => item.id === state.id)
    if (
      opening &&
      (!samePoint(opening.point, state.current) ||
        Math.abs(opening.angle - state.angle) > 1e-6)
    ) {
      emit('commit-opening', state.id, state.current, state.angle, state.wallEdgeIndex)
    }
  } else if (state.type === 'draw-item') {
    const rect = normalizeRect(state.start, state.current)
    if (rect.w < 100 || rect.h < 100) {
      emit('place', state.tool, state.start)
    } else {
      emit('place-rect', state.tool, rect)
    }
  } else if (state.type === 'draw-opening') {
    const span = Math.abs(state.currentT - state.startT) * state.edge.length
    const payload =
      span >= 100
        ? state.placement
        : clampOpeningOnWall(activeOutline.value, state.edge, props.placement?.width ?? 900)
    if (!payload.valid) {
      emit('place-rejected', '洞宽不足或墙段太短，换个位置')
      return
    }
    emit('place-opening', {
      kind: state.kind,
      point: payload.point,
      angle: payload.angle,
      wallEdgeIndex: payload.wallEdgeIndex,
      width: payload.width,
    })
  }
}

function onPointerLeave(): void {
  hoverPoint.value = null
}

function onDoubleClick(event: MouseEvent): void {
  if (isPolygonTool.value) {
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
    activeOutline.value[edge.index]!,
    activeOutline.value[(edge.index + 1) % activeOutline.value.length]!,
  ]
  if (
    endpoints.some(
      (endpoint) => Math.hypot(endpoint.x - edge.point.x, endpoint.y - edge.point.y) < 300,
    )
  ) {
    return
  }
  emit('insert-vertex', edge.index, snapAt(edge.point, event))
}

function onWheel(event: WheelEvent): void {
  const world = worldFromEvent(event)
  const factor = Math.exp(-event.deltaY * 0.0012)
  viewport.zoomAtWorld(world, factor)
}

/** 重新冻结内容范围（点"适应"、切楼层、换文档、首次挂载时调用）。 */
function freezeBase(): void {
  contentBox.value = contentBoxFromScene()
}

function fit(): void {
  freezeBase()
  viewport.reset()
}

function zoomBy(factor: number): void {
  viewport.zoomBy(factor)
}

function onKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (event.key === 'Escape') {
    draftOutline.value = []
    draftTray.value = []
    drag.value = null
    snapMarker.value = null
    return
  }
  if (event.key === 'Enter') {
    if (isPolygonTool.value) closeOutline()
    if (props.tool === 'draw-tray') closeTray()
    return
  }
  if (event.key === 'Backspace' && isPolygonTool.value && draftOutline.value.length) {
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

defineExpose({ fit, zoomBy })
</script>

<style scoped>
.room-canvas {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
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

.room-fill {
  fill: #fbfaf6;
  stroke: none;
}

.room-hole-fill {
  fill: #ffffff;
  stroke: none;
}

.room-wall {
  fill: #d7d2c8;
  stroke: #374151;
  stroke-width: 0.8;
}

.room-wall-thin {
  stroke: #374151;
}

.room-inner-line {
  stroke: #374151;
  stroke-width: 0.9;
  opacity: 0.9;
}

.guide-line {
  stroke: #22a06b;
  stroke-width: 1;
  stroke-dasharray: 6 4;
  opacity: 0.75;
}

.guide-line.is-selected {
  stroke: #2563eb;
  stroke-width: 2;
}

.angle-text {
  font-size: 190px;
  font-weight: 600;
  fill: #0f766e;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 50px;
  stroke-linejoin: round;
  pointer-events: none;
}

.distance-text {
  font-size: 170px;
  font-weight: 600;
  fill: #b45309;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 46px;
  stroke-linejoin: round;
  pointer-events: none;
}

.snap-box {
  fill: rgba(37, 99, 235, 0.15);
  stroke: #2563eb;
  stroke-width: 1.4;
}

.snap-label {
  font-size: 140px;
  fill: #1d4ed8;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 40px;
  pointer-events: none;
}

.tool-pan .room-svg {
  cursor: grab;
}

.is-panning .room-svg {
  cursor: grabbing;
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
.tool-place-keepout .room-svg,
.tool-place-stair .room-svg,
.tool-place-door .room-svg,
.tool-place-window .room-svg,
.tool-place-feeder-window .room-svg {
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

.stair-rect {
  fill: #eef2ff;
  stroke: #4f46e5;
  stroke-width: 1.4;
}

.stair.is-selected .stair-rect {
  stroke: #2563eb;
  stroke-width: 2.4;
}

.stair-line {
  stroke: #6366f1;
  stroke-width: 0.8;
  opacity: 0.7;
}

.stair-label {
  font-size: 150px;
  fill: #3730a3;
  pointer-events: none;
}

.opening-marker {
  fill: #ffffff;
  stroke: #b45309;
  stroke-width: 1.6;
}

.opening-window .opening-marker {
  stroke: #0369a1;
}

.opening-feeder-window .opening-marker {
  stroke: #b91c1c;
  /* 屏幕恒定：60/40 在这个语境下是一整段长划线，读不出"洞"的虚线语义 */
  stroke-dasharray: 8 5;
}

.opening.is-selected .opening-marker {
  fill: #fef3c7;
  stroke-width: 2.6;
}

.opening-hit {
  fill: transparent;
  pointer-events: all;
  cursor: grab;
}

.opening-label {
  font-size: 130px;
  fill: #92400e;
  pointer-events: none;
}

.preview-opening {
  fill: rgba(37, 99, 235, 0.12);
  stroke: #2563eb;
  stroke-width: 1.8;
  stroke-dasharray: 8 5;
}

.preview-opening.is-invalid {
  fill: rgba(220, 38, 38, 0.1);
  stroke: #dc2626;
  stroke-dasharray: 6 4;
}

.preview-label.is-invalid {
  fill: #dc2626;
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
  /* 屏幕恒定：该元素带 non-scaling-stroke，宽度按屏幕像素而不是世界单位 */
  stroke-width: 2.5;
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
