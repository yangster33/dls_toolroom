<script setup lang="ts">
defineProps<{
  maskRect: { x: number; y: number; w: number; h: number }
  openingCutouts: string[]
}>()
</script>

<template>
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
</template>
