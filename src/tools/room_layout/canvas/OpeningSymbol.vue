<template>
  <!--
    sign 把局部 +y 对齐到"朝外"：墙边的 angle 取决于顶点顺序（底墙是 180°），
    只 rotate 的话局部 +y 会指向房内，门窗面板就画到墙外面去了。
  -->
  <g :transform="`translate(${point.x} ${point.y}) rotate(${angle}) scale(1 ${sign})`">
    <rect
      :x="symbol.panel.x"
      :y="symbol.panel.y"
      :width="symbol.panel.w"
      :height="symbol.panel.h"
      :class="[
        'op-panel',
        toneClass,
        { 'is-preview': preview, 'is-invalid': invalid, 'is-selected': selected },
      ]"
      vector-effect="non-scaling-stroke"
    />
    <line
      v-for="(line, index) in symbol.lines"
      :key="`op-line-${index}`"
      :x1="line.x1"
      :y1="line.y1"
      :x2="line.x2"
      :y2="line.y2"
      :class="['op-line', toneClass, { 'is-preview': preview, 'is-invalid': invalid }]"
      vector-effect="non-scaling-stroke"
    />
    <polyline
      v-for="(arc, index) in symbol.arcs"
      :key="`op-arc-${index}`"
      :points="pointsOf(arc.points)"
      fill="none"
      :class="['op-arc', toneClass, { 'is-preview': preview, 'is-invalid': invalid }]"
      vector-effect="non-scaling-stroke"
    />
    <polygon
      v-for="(arrow, index) in symbol.arrows"
      :key="`op-arrow-${index}`"
      :points="pointsOf(arrow.points)"
      :class="['op-arrow', toneClass, { 'is-preview': preview, 'is-invalid': invalid }]"
    />
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { openingSymbol } from '../model/openingSymbols'
import type { OpeningKind, OpeningSide, OpeningSwing } from '../model/types'
import type { Point } from '../types'

const props = withDefaults(
  defineProps<{
    kind: OpeningKind
    point: Point
    /** 沿墙方向（度） */
    angle: number
    width: number
    thickness: number
    swing?: OpeningSwing
    side?: OpeningSide
    /** 洞口法向与"朝外"的极性（openingFrame 的 sign），默认 1 */
    sign?: number
    /** 拖动/放置预览：蓝虚线 */
    preview?: boolean
    invalid?: boolean
    selected?: boolean
  }>(),
  { preview: false, invalid: false, selected: false, sign: 1 },
)

const symbol = computed(() =>
  openingSymbol({
    kind: props.kind,
    width: props.width,
    thickness: props.thickness,
    swing: props.swing,
    side: props.side,
  }),
)

/** door 橙、window 蓝、外墙洞红 */
const toneClass = computed(() =>
  props.kind === 'feeder-window'
    ? 'op-feeder'
    : props.kind.startsWith('window')
      ? 'op-window'
      : 'op-door',
)

function pointsOf(points: Point[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(' ')
}
</script>

<style scoped>
.op-panel {
  fill: #ffffff;
  stroke: #b45309;
  stroke-width: 1.6;
}

.op-line {
  stroke: #b45309;
  stroke-width: 1.1;
}

.op-arc {
  stroke: #b45309;
  stroke-width: 0.9;
  opacity: 0.85;
}

.op-arrow {
  fill: #b45309;
}

/* 窗：蓝色系 */
.op-panel.op-window {
  stroke: #0369a1;
}

.op-line.op-window,
.op-arc.op-window {
  stroke: #0369a1;
}

.op-arrow.op-window {
  fill: #0369a1;
}

/* 外墙洞：红色虚线 */
.op-panel.op-feeder {
  stroke: #b91c1c;
  stroke-dasharray: 8 5;
}

.op-panel.is-selected {
  fill: #fef3c7;
  stroke-width: 2.6;
}

/* 预览：蓝虚线 */
.op-panel.is-preview {
  fill: rgb(37 99 235 / 12%);
  stroke: #2563eb;
  stroke-width: 1.8;
  stroke-dasharray: 8 5;
}

.op-line.is-preview,
.op-arc.is-preview {
  stroke: #2563eb;
}

.op-arrow.is-preview {
  fill: #2563eb;
}

.op-panel.is-invalid {
  fill: rgb(220 38 38 / 10%);
  stroke: #dc2626;
}

.op-line.is-invalid,
.op-arc.is-invalid {
  stroke: #dc2626;
}

.op-arrow.is-invalid {
  fill: #dc2626;
}
</style>
