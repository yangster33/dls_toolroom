<template>
  <g :class="['live-dim', `live-dim-${dim.tone}`]">
    <!-- 对角分布：垂足 → 标注线的正交延长虚线 -->
    <template v-if="dim.ext">
      <line
        :x1="dim.a.x"
        :y1="dim.a.y"
        :x2="p1.x"
        :y2="p1.y"
        class="live-dim-ext"
        :style="{ strokeDasharray: dash }"
        vector-effect="non-scaling-stroke"
      />
      <line
        :x1="dim.b.x"
        :y1="dim.b.y"
        :x2="p2.x"
        :y2="p2.y"
        class="live-dim-ext"
        :style="{ strokeDasharray: dash }"
        vector-effect="non-scaling-stroke"
      />
    </template>

    <!-- 标注线 + 端头短 tick -->
    <line
      :x1="p1.x"
      :y1="p1.y"
      :x2="p2.x"
      :y2="p2.y"
      class="live-dim-line"
      vector-effect="non-scaling-stroke"
    />
    <line
      v-for="(point, index) in tickPoints"
      :key="`tick-${index}`"
      :x1="point.x1"
      :y1="point.y1"
      :x2="point.x2"
      :y2="point.y2"
      class="live-dim-line"
      vector-effect="non-scaling-stroke"
    />

    <!-- 垂足圆点 -->
    <circle :cx="dim.a.x" :cy="dim.a.y" :r="dot" class="live-dim-dot" />
    <circle :cx="dim.b.x" :cy="dim.b.y" :r="dot" class="live-dim-dot" />

    <!-- 尺寸文字（白底光晕，避免压线） -->
    <text
      :x="text.x"
      :y="text.y"
      class="live-dim-text"
      text-anchor="middle"
      dominant-baseline="middle"
      :style="{ fontSize: `${fontSize}px`, strokeWidth: `${haloWidth}px` }"
    >
      {{ label }}
    </text>
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { LiveDim } from '../model/liveDims'
import type { Point } from '../types'

const props = withDefaults(
  defineProps<{
    dim: LiveDim
    /** 字号（世界单位，由画布按缩放换算） */
    fontSize: number
    /** 光晕宽度（世界单位） */
    haloWidth: number
    /** 端头 tick 半长（世界单位） */
    tick: number
    /** 垂足圆点半径（世界单位） */
    dot: number
    /** 文字与标注线间距（世界单位） */
    textGap: number
    dash: string
  }>(),
  { dash: '4 3' },
)

/** 标注线两端点：horiz 时 y=dim，否则 x=dim */
const p1 = computed<Point>(() =>
  props.dim.horiz ? { x: props.dim.a.x, y: props.dim.dim } : { x: props.dim.dim, y: props.dim.a.y },
)
const p2 = computed<Point>(() =>
  props.dim.horiz ? { x: props.dim.b.x, y: props.dim.dim } : { x: props.dim.dim, y: props.dim.b.y },
)

const tickPoints = computed(() => {
  const half = props.tick
  return [p1.value, p2.value].map((point) =>
    props.dim.horiz
      ? { x1: point.x, y1: point.y - half, x2: point.x, y2: point.y + half }
      : { x1: point.x - half, y1: point.y, x2: point.x + half, y2: point.y },
  )
})

const text = computed<Point>(() => {
  const mid = { x: (p1.value.x + p2.value.x) / 2, y: (p1.value.y + p2.value.y) / 2 }
  return props.dim.horiz
    ? { x: mid.x, y: mid.y - props.textGap }
    : { x: mid.x + props.textGap, y: mid.y }
})

const label = computed(() => `${Math.round(props.dim.gap)} mm`)
</script>

<style scoped>
.live-dim-near .live-dim-line,
.live-dim-near .live-dim-ext,
.live-dim-near .live-dim-dot {
  stroke: #dc2626;
}

.live-dim-near .live-dim-dot {
  fill: #dc2626;
}

.live-dim-near .live-dim-text {
  fill: #dc2626;
}

.live-dim-wall .live-dim-line,
.live-dim-wall .live-dim-ext,
.live-dim-wall .live-dim-dot {
  stroke: #2563eb;
}

.live-dim-wall .live-dim-dot {
  fill: #2563eb;
}

.live-dim-wall .live-dim-text {
  fill: #2563eb;
}

.live-dim-line {
  fill: none;
  stroke-width: 1.4;
}

.live-dim-ext {
  fill: none;
  stroke-width: 1;
  opacity: 0.85;
}

.live-dim-dot {
  stroke-width: 1;
}

.live-dim-text {
  paint-order: stroke;
  stroke: #ffffff;
  font-weight: 600;
  pointer-events: none;
}
</style>
