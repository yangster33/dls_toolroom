<script setup lang="ts">
import OpeningSymbol from '../OpeningSymbol.vue'
import type { GuideItem, LayoutScene, OpeningItem, StairItem } from '../../model/types'
import type { Point } from '../../types'

defineProps<{
  outlinePoints: string
  wallBandVisible: boolean
  wallBandPath: string
  levelWallThickness: number
  scene: LayoutScene
  pointsAttr: (points: Point[]) => string
  showFloor: boolean
  floorRings: Point[][]
  floorPath: string
  floorCutRings: Point[][]
  dash: (visible: number, gap: number) => string
  showLabels: boolean
  labelFontSize: number
  isSelected: (id: string) => boolean
  showGuides: boolean
  guides: GuideItem[]
  stairs: StairItem[]
  stairLabel: (stair: { label: string; fromLevelId: string; toLevelId: string }) => string
  openings: OpeningItem[]
  openingThickness: number
  openingFrame: (point: Point, angle: number) => { sign: number }
  openingLabelPoint: (opening: { point: Point; angle: number }) => Point
}>()
</script>

<template>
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
    <polygon :points="outlinePoints" class="room-inner-line" fill="none" pointer-events="none" />
    <polygon
      v-for="(hole, index) in scene.holes"
      :key="`hole-inner-${index}`"
      :points="pointsAttr(hole)"
      class="room-inner-line"
      fill="none"
      pointer-events="none"
    />
  </g>

  <g v-if="showFloor && floorRings.length" id="layer-floor" pointer-events="none">
    <path :d="floorPath" class="floor-fill" fill-rule="evenodd" data-legend="paved" />
    <path :d="floorPath" class="floor-line" fill-rule="evenodd" fill="none" />
    <polygon
      v-for="(ring, index) in floorCutRings"
      :key="`floor-cut-${index}`"
      :points="pointsAttr(ring)"
      class="floor-cut"
      data-legend="unpaved"
      :style="{ strokeDasharray: dash(10, 6) }"
      vector-effect="non-scaling-stroke"
    />
  </g>

  <g v-if="scene.acPipes.length > 0" id="layer-ac-pipes">
    <g
      v-for="pipe in scene.acPipes"
      :key="`ac-pipe-${pipe.id}`"
      :data-id="pipe.id"
      :class="['ac-pipe', { 'is-selected': isSelected(pipe.id) }]"
    >
      <!-- 命中层：透明粗线，保证细线也能点中 -->
      <polyline
        :points="pointsAttr(pipe.points)"
        class="ac-pipe-hit"
        fill="none"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        :points="pointsAttr(pipe.points)"
        class="ac-pipe-liquid"
        data-legend="pipe-liquid"
        fill="none"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        :points="pointsAttr(pipe.points)"
        class="ac-pipe-gas"
        data-legend="pipe-gas"
        fill="none"
        :style="{ strokeDasharray: dash(12, 6) }"
        vector-effect="non-scaling-stroke"
      />
      <text
        v-if="showLabels"
        :x="pipe.points[0]!.x"
        :y="pipe.points[0]!.y - 120"
        class="ac-pipe-label"
        :style="{ fontSize: labelFontSize }"
        text-anchor="middle"
        pointer-events="none"
      >
        {{ pipe.label }} · {{ (pipe.length / 1000).toFixed(1) }}m
      </text>
    </g>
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
      :class="['guide-line', { 'is-selected': isSelected(guide.id) }]"
      vector-effect="non-scaling-stroke"
    />
  </g>

  <g id="layer-stairs">
    <g
      v-for="stair in stairs"
      :key="stair.id"
      :data-id="stair.id"
      :class="['stair', { 'is-selected': isSelected(stair.id) }]"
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
      :class="['opening', `opening-${opening.openingKind}`]"
    >
      <OpeningSymbol
        :kind="opening.openingKind"
        :point="opening.point"
        :angle="opening.angle"
        :width="opening.width"
        :thickness="openingThickness"
        :swing="opening.swing"
        :side="opening.side"
        :sign="openingFrame(opening.point, opening.angle).sign"
        :selected="isSelected(opening.id)"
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
</template>
