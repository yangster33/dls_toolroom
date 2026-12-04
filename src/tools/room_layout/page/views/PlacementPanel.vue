<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const {
  activePlacement,
  activePlaceKind,
  placeKindLabel,
  isOpeningPlaceKind,
  activeSupportFields,
} = api.tools
const {
  placementPropText,
  setPlacementProp,
  onPlaceNumber,
  resetActiveSupportProps,
  resetActivePlacement,
} = api.placement
</script>

<template>
  <section v-if="activePlacement && activePlaceKind" class="rl-card place-panel">
    <h2 class="rl-card-title">放置参数 · {{ placeKindLabel }}</h2>
    <div class="field-grid">
      <template v-if="isOpeningPlaceKind">
        <label class="field">
          <span>洞宽 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="50"
            :value="activePlacement.width"
            @change="onPlaceNumber('width', $event)"
          />
        </label>
      </template>
      <template v-else>
        <label class="field">
          <span>宽 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="50"
            :value="activePlacement.w"
            @change="onPlaceNumber('w', $event)"
          />
        </label>
        <label class="field">
          <span>深 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="50"
            :value="activePlacement.h"
            @change="onPlaceNumber('h', $event)"
          />
        </label>
        <label class="field">
          <span>角度°</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="15"
            :value="activePlacement.rotation"
            @change="onPlaceNumber('rotation', $event)"
          />
        </label>
        <label v-if="activePlaceKind === 'stair'" class="field">
          <span>梯宽 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="50"
            :value="activePlacement.width"
            @change="onPlaceNumber('width', $event)"
          />
        </label>
      </template>
    </div>
    <template v-if="activeSupportFields.length > 0">
      <h3 class="rl-sub-title">设备参数（放置时套用）</h3>
      <div class="field-grid">
        <label v-for="field in activeSupportFields" :key="`pp-${String(field.key)}`" class="field">
          <span>{{ field.label }}</span>
          <select
            v-if="field.kind === 'select'"
            class="select select-bordered select-xs"
            :value="placementPropText(field.key)"
            @change="setPlacementProp(field.key, $event)"
          >
            <option v-for="option in field.options ?? []" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
          <input
            v-else
            class="input input-bordered input-xs"
            :type="field.kind === 'number' ? 'number' : 'text'"
            :step="field.step ?? 1"
            :value="placementPropText(field.key)"
            @change="setPlacementProp(field.key, $event)"
          />
        </label>
      </div>
      <p class="rl-hint">这些参数会写进新放的设备（设备清单同步更新）；留空则用默认值。</p>
    </template>
    <p class="rl-hint">改一次就记住；矩形类可直接在画布上拖出尺寸，单击则用这里的预置尺寸。</p>
    <div class="selection-actions">
      <button class="btn btn-xs" type="button" @click="resetActivePlacement">恢复默认</button>
      <button
        v-if="activeSupportFields.length > 0"
        class="btn btn-xs btn-ghost"
        type="button"
        @click="resetActiveSupportProps"
      >
        清空设备参数
      </button>
    </div>
  </section>
</template>
