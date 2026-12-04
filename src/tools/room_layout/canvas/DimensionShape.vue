<template>
  <g :class="['dim', `dim-${tone}`]">
    <line
      v-for="(ext, index) in dim.extensions"
      :key="`ext-${index}`"
      :x1="ext.start.x"
      :y1="ext.start.y"
      :x2="ext.end.x"
      :y2="ext.end.y"
      :class="['dim-ext-line', `dim-${tone}`]"
      vector-effect="non-scaling-stroke"
    />
    <line
      :x1="dim.line.start.x"
      :y1="dim.line.start.y"
      :x2="dim.line.end.x"
      :y2="dim.line.end.y"
      :class="['dim-line', `dim-${tone}`, { 'is-major': major }]"
      vector-effect="non-scaling-stroke"
    />
    <polygon
      v-for="(arrow, index) in dim.arrows"
      :key="`arrow-${index}`"
      :points="pointsOf(arrow.points)"
      :class="['dim-arrow', `dim-${tone}`, { 'is-major': major }]"
    />
    <text
      :x="dim.text.at.x"
      :y="dim.text.at.y"
      :transform="`rotate(${dim.text.angle} ${dim.text.at.x} ${dim.text.at.y})`"
      :class="['dim-text', `dim-${tone}`, { 'is-major': major }]"
      :style="textStyle"
      text-anchor="middle"
      dominant-baseline="middle"
    >
      {{ dim.label }}
    </text>
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DimensionGeometry } from '../model/dimensions'
import type { Point } from '../types'

const props = withDefaults(
  defineProps<{
    dim: DimensionGeometry
    /** wall=墙体尺寸，preview=拖动预览，distance=设施净距 */
    tone?: 'wall' | 'preview' | 'distance'
    major?: boolean
    /** 屏幕字号（已换算成世界单位） */
    fontSize?: number
    /** 文字白底描边宽度（世界单位） */
    haloWidth?: number
  }>(),
  { tone: 'wall', major: false, fontSize: 0, haloWidth: 0 },
)

const textStyle = computed(() => {
  const style: Record<string, string> = {}
  if (props.fontSize > 0) style.fontSize = `${props.fontSize}px`
  if (props.haloWidth > 0) style.strokeWidth = `${props.haloWidth}px`
  return style
})

function pointsOf(points: Point[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(' ')
}
</script>

<style scoped>
.dim-ext-line {
  stroke: #94a3b8;
  stroke-width: 0.6;
  opacity: 0.75;
}

.dim-line {
  stroke: #64748b;
  stroke-width: 0.8;
  opacity: 0.85;
}

.dim-line.is-major {
  stroke: #334155;
  stroke-width: 1;
  opacity: 0.95;
}

.dim-arrow {
  fill: #64748b;
  opacity: 0.9;
}

.dim-arrow.is-major {
  fill: #334155;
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
  fill: #1f2937;
}

/* 预览：蓝色虚线 */
.dim-preview .dim-ext-line,
.dim-ext-line.dim-preview {
  stroke: #93c5fd;
}

.dim-line.dim-preview {
  stroke: #2563eb;
  stroke-dasharray: 7 5;
}

.dim-arrow.dim-preview {
  fill: #2563eb;
}

.dim-text.dim-preview {
  fill: #1d4ed8;
}

/* 设施净距：橙色，与墙体尺寸区分 */
.dim-ext-line.dim-distance {
  stroke: #fbbf24;
}

.dim-line.dim-distance {
  stroke: #b45309;
  opacity: 0.9;
}

.dim-arrow.dim-distance {
  fill: #b45309;
}

.dim-text.dim-distance {
  fill: #b45309;
}
</style>
