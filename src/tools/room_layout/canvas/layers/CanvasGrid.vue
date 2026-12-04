<script setup lang="ts">
defineProps<{
  showGrid: boolean
  gridXs: number[]
  gridYs: number[]
  viewRect: { x: number; y: number; w: number; h: number }
  isGridMajor: (value: number) => boolean
}>()
</script>

<template>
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
</template>
