<script setup lang="ts">
import { levelArea } from '../../model/levels'
import { usePageApi } from '../context'

const api = usePageApi()
const { doc, activeStep, activeLevelId, activeLevel, scene } = api.session
const { switchLevel, addLevel, copyLevelOutline, onLevelName, onLevelNumber } = api.room
</script>

<template>
  <section v-if="activeStep === 'room'" class="rl-card">
    <h2 class="rl-card-title">楼层</h2>
    <div class="level-tabs">
      <button
        v-for="level in doc.levels"
        :key="level.id"
        type="button"
        class="level-tab"
        :class="{ 'is-active': level.id === activeLevelId }"
        @click="switchLevel(level.id)"
      >
        {{ level.name }}
      </button>
      <button
        v-if="doc.levels.length < 2"
        type="button"
        class="btn btn-xs level-add"
        @click="addLevel"
      >
        + 加层
      </button>
    </div>
    <div class="field-grid level-fields">
      <label class="field">
        <span>名称</span>
        <input
          class="input input-bordered input-xs"
          :value="activeLevel.name"
          @change="onLevelName"
        />
      </label>
      <label class="field">
        <span>层高 mm</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="1000"
          step="100"
          :value="activeLevel.height"
          @change="onLevelNumber('height', $event)"
        />
      </label>
      <label class="field">
        <span>标高 mm</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          step="100"
          :value="activeLevel.elevation"
          @change="onLevelNumber('elevation', $event)"
        />
      </label>
      <label class="field">
        <span>墙厚 mm</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="100"
          step="10"
          :value="activeLevel.wallThickness"
          @change="onLevelNumber('wallThickness', $event)"
        />
      </label>
    </div>
    <p class="rl-hint">
      {{ activeLevel.name }} · 净 {{ (levelArea(activeLevel) / 1e6).toFixed(1) }} m² · 建筑
      {{ (scene.grossArea / 1e6).toFixed(1) }} m² · 标高 {{ activeLevel.elevation }} mm · 层高
      {{ activeLevel.height }} mm · 墙厚 {{ activeLevel.wallThickness }} mm
    </p>
    <button
      v-if="doc.levels.length >= 2"
      class="btn btn-xs"
      type="button"
      @click="copyLevelOutline"
    >
      复制 1F 轮廓
    </button>
  </section>
</template>
