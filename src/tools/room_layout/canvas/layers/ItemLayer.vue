<script setup lang="ts">
import type { LayoutScene } from '../../model/types'
import type { Point, Rect } from '../../types'

defineProps<{
  keepouts: Array<{ id: string; label: string; rect: Rect }>
  columns: Array<{ id: string; rect: Rect }>
  scene: LayoutScene
  visibleEquipment: Array<{
    id: string
    kind: string
    label: string
    rect: Rect
    rotation: number
    locked?: boolean
    origin?: string
    props?: { family?: string }
  }>
  isSelected: (id: string) => boolean
  dash: (visible: number, gap: number) => string
  showLabels: boolean
  showRows: boolean
  showEquipment: boolean
  showTrays: boolean
  showCables: boolean
  stale: boolean
  drag: { type: string; id: string } | null
  changedIds: string[]
  outsideIds: Set<string>
  selectionId: string | null
  rowTransform: (row: { x: number; y: number; angle: number }) => string | undefined
  equipmentTransform: (item: { rect: Rect; rotation: number }) => string | undefined
  legendKeyOf: (item: { kind: string; props?: { family?: string } }) => string
  equipmentColor: (kind: string, family?: string) => string
  cableColor: (kind: string) => string
  pointsAttr: (points: Point[]) => string
}>()
</script>

<template>
  <g id="layer-keepouts">
    <g
      v-for="item in keepouts"
      :key="item.id"
      :data-id="item.id"
      :class="['keepout', { 'is-selected': isSelected(item.id) }]"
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
          'is-selected': isSelected(row.id),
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
      :class="['column-rect', { 'is-selected': isSelected(item.id) }]"
      vector-effect="non-scaling-stroke"
    />
  </g>

  <g v-if="showEquipment" id="layer-equipment">
    <g
      v-for="item in visibleEquipment"
      :key="item.id"
      :data-id="item.id"
      :data-legend="legendKeyOf(item)"
      :transform="equipmentTransform(item)"
      :class="[
        'equipment',
        `equipment-${item.kind}`,
        {
          'is-locked': item.locked,
          'is-selected': isSelected(item.id),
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
        :fill="equipmentColor(item.kind, item.props?.family)"
        class="equipment-rect"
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
      <text
        v-if="false"
        :x="item.rect.x + item.rect.w / 2"
        :y="item.rect.y - 80"
        class="equipment-label"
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
          'is-selected': isSelected(tray.id),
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
        v-show="selectionId === tray.id"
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
</template>
