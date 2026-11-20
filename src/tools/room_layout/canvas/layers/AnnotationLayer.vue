<script setup lang="ts">
import DimensionShape from '../DimensionShape.vue'
import type { DimensionGeometry } from '../../model/dimensions'
import type { Point } from '../../types'

type CanvasDimension = DimensionGeometry & { major?: boolean; redundant?: boolean }

defineProps<{
  showDimensions: boolean
  visibleWallDimensions: CanvasDimension[]
  overallDimensions: CanvasDimension[]
  distanceDimensions: DimensionGeometry[]
  labelFontSize: number
  labelHaloWidth: number
  scaleBar: {
    x1: number
    y1: number
    x2: number
    tickHalf: number
    labelGap: number
    label: string
  }
  measurePoints: Point[]
  measurePreview: {
    rays: Array<{ start: Point; end: Point }>
    arc: Point[] | null
    labelAt: Point
    label: string
  } | null
  measureGeometry: {
    rays: Array<{ start: Point; end: Point }>
    arc: Point[] | null
    labelAt: Point
    label: string
  } | null
  pointsAttr: (points: Point[]) => string
  screen: { px: (value: number) => number }
  showAngles: boolean
  angleArcs: Array<{ key: string; points: string }>
  angleLabels: Array<{ key: string; text: Point; transform: string; label: string }>
  snapMarker: Point | null
  snapKindLabel: string
  typedLength: string
  hoverPoint: Point | null
  bubble: { x: number; y: number; text: string } | null
}>()
</script>

<template>
  <g v-if="showDimensions" id="layer-dimensions" pointer-events="none">
    <DimensionShape
      v-for="dim in visibleWallDimensions"
      :key="dim.key"
      :dim="dim"
      tone="wall"
      :font-size="labelFontSize"
      :halo-width="labelHaloWidth"
    />
    <DimensionShape
      v-for="dim in overallDimensions"
      :key="dim.key"
      :dim="dim"
      tone="wall"
      major
      :font-size="labelFontSize * 1.1"
      :halo-width="labelHaloWidth"
    />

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
        :y1="scaleBar.y1 - scaleBar.tickHalf"
        :x2="scaleBar.x1"
        :y2="scaleBar.y1 + scaleBar.tickHalf"
        class="scale-line"
        vector-effect="non-scaling-stroke"
      />
      <line
        :x1="scaleBar.x2"
        :y1="scaleBar.y1 - scaleBar.tickHalf"
        :x2="scaleBar.x2"
        :y2="scaleBar.y1 + scaleBar.tickHalf"
        class="scale-line"
        vector-effect="non-scaling-stroke"
      />
      <text
        :x="scaleBar.x1"
        :y="scaleBar.y1 - scaleBar.labelGap"
        class="dim-text is-scale"
        :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
      >
        {{ scaleBar.label }}
      </text>
    </g>
  </g>

  <g v-if="measurePoints.length || measurePreview" id="layer-measure" pointer-events="none">
    <template v-if="measureGeometry">
      <line
        v-for="(ray, index) in measureGeometry.rays"
        :key="`measure-ray-${index}`"
        :x1="ray.start.x"
        :y1="ray.start.y"
        :x2="ray.end.x"
        :y2="ray.end.y"
        class="measure-line"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        v-if="measureGeometry.arc"
        :points="pointsAttr(measureGeometry.arc)"
        fill="none"
        class="measure-arc"
        vector-effect="non-scaling-stroke"
      />
      <text
        :x="measureGeometry.labelAt.x"
        :y="measureGeometry.labelAt.y"
        class="measure-text"
        :style="{ fontSize: labelFontSize * 1.15, strokeWidth: labelHaloWidth }"
        text-anchor="middle"
        dominant-baseline="middle"
      >
        {{ measureGeometry.label }}
      </text>
    </template>
    <template v-else-if="measurePreview">
      <line
        v-for="(ray, index) in measurePreview.rays"
        :key="`measure-prev-ray-${index}`"
        :x1="ray.start.x"
        :y1="ray.start.y"
        :x2="ray.end.x"
        :y2="ray.end.y"
        class="measure-line is-preview"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        v-if="measurePreview.arc"
        :points="pointsAttr(measurePreview.arc)"
        fill="none"
        class="measure-arc is-preview"
        vector-effect="non-scaling-stroke"
      />
      <text
        :x="measurePreview.labelAt.x"
        :y="measurePreview.labelAt.y"
        class="measure-text is-preview"
        :style="{ fontSize: labelFontSize * 1.1, strokeWidth: labelHaloWidth }"
        text-anchor="middle"
        dominant-baseline="middle"
      >
        {{ measurePreview.label }}
      </text>
    </template>
    <circle
      v-for="(point, index) in measurePoints"
      :key="`measure-point-${index}`"
      :cx="point.x"
      :cy="point.y"
      :r="screen.px(3.5)"
      class="measure-point"
      vector-effect="non-scaling-stroke"
    />
  </g>

  <g v-if="showAngles" id="layer-angles" pointer-events="none">
    <polyline
      v-for="arc in angleArcs"
      :key="arc.key"
      :points="arc.points"
      fill="none"
      class="angle-arc"
      vector-effect="non-scaling-stroke"
    />
    <text
      v-for="item in angleLabels"
      :key="item.key"
      :x="item.text.x"
      :y="item.text.y"
      :transform="item.transform"
      class="angle-text"
      :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
      text-anchor="middle"
      dominant-baseline="middle"
    >
      {{ item.label }}
    </text>
  </g>

  <g v-if="distanceDimensions.length" id="layer-distances" pointer-events="none">
    <DimensionShape
      v-for="dim in distanceDimensions"
      :key="dim.key"
      :dim="dim"
      tone="distance"
      :font-size="labelFontSize"
      :halo-width="labelHaloWidth"
    />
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

  <g v-if="typedLength && hoverPoint" class="typed-length" pointer-events="none">
    <text :x="hoverPoint.x + 120" :y="hoverPoint.y - 40">{{ typedLength }} mm · 回车落点</text>
  </g>

  <g v-if="bubble" class="item-bubble" pointer-events="none">
    <text :x="bubble.x" :y="bubble.y - 90">{{ bubble.text }}</text>
  </g>
</template>
