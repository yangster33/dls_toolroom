<script setup lang="ts">
import {
  FLOOR_AREA_KIND_LABELS,
  FLOOR_HEIGHT_OPTIONS,
  FLOOR_LOAD_CLASS_LABELS,
  FLOOR_PANEL_OPTIONS,
  FLOOR_VENT_OPTIONS,
} from '../../model/floor'
import { polygonArea } from '../../model/geom'
import { usePageApi } from '../context'

const api = usePageApi()
const { doc, activeStep, activeLevelId, activeLevel } = api.session
const { switchLevel } = api.room
const {
  activeFloor,

  floorHeight,
  floorClearHeight,
  floorPanelKey,
  floorAreas,
  floorBom,
  floorFinish,

  floorCutKind,
  floorSummary,
  setFloorKind,
  setFloorMode,
  onFloorNumber,
  onFloorPanel,
  onFloorLoadClass,
  onFloorLoss,
  onFloorVent,

  removeFloorArea,

  removeFloorPatch,
} = api.floor
</script>

<template>
  <section v-if="activeStep === 'floor'" class="rl-card floor-card">
    <h2 class="rl-card-title">静电地板</h2>
    <div v-if="doc.levels.length > 1" class="level-tabs">
      <button
        v-for="level in doc.levels"
        :key="`floor-level-${level.id}`"
        type="button"
        class="level-tab"
        :class="{ 'is-active': level.id === activeLevelId }"
        @click="switchLevel(level.id)"
      >
        {{ level.name }}
      </button>
    </div>
    <div class="floor-mode">
      <button
        class="btn btn-xs"
        :class="{
          'btn-primary': activeFloor.kind === 'raised' && activeFloor.mode === 'full',
        }"
        type="button"
        @click="setFloorMode('full')"
      >
        全铺
      </button>
      <button
        class="btn btn-xs"
        :class="{
          'btn-primary': activeFloor.kind === 'raised' && activeFloor.mode === 'manual',
        }"
        type="button"
        @click="setFloorMode('manual')"
      >
        手工铺板区
      </button>
      <button
        class="btn btn-xs"
        :class="{ 'btn-primary': activeFloor.kind === 'none' }"
        type="button"
        @click="setFloorKind('none')"
      >
        跳过本步（不铺）
      </button>
    </div>
    <div class="field-grid level-fields">
      <label class="field">
        <span>架空高度 mm</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          step="50"
          list="floor-height-options"
          :value="activeFloor.height"
          @change="onFloorNumber('height', $event)"
        />
        <datalist id="floor-height-options">
          <option v-for="value in FLOOR_HEIGHT_OPTIONS" :key="`fh-${value}`" :value="value" />
        </datalist>
      </label>
      <label class="field">
        <span>板块规格</span>
        <select
          class="select select-bordered select-xs"
          :value="floorPanelKey"
          @change="onFloorPanel($event)"
        >
          <option
            v-for="option in FLOOR_PANEL_OPTIONS"
            :key="`fp-${option.w}x${option.d}`"
            :value="`${option.w}x${option.d}x${option.t}`"
          >
            {{ option.w }}×{{ option.d }}×{{ option.t }}
          </option>
        </select>
      </label>
      <label class="field">
        <span>承载等级</span>
        <select
          class="select select-bordered select-xs"
          :value="activeFloor.loadClass"
          @change="onFloorLoadClass($event)"
        >
          <option v-for="(text, key) in FLOOR_LOAD_CLASS_LABELS" :key="`fl-${key}`" :value="key">
            {{ text }}
          </option>
        </select>
      </label>
      <label class="field">
        <span>损耗率 %</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          max="50"
          step="1"
          :value="Math.round(activeFloor.lossRate * 100)"
          @change="onFloorLoss($event)"
        />
      </label>
      <label class="field">
        <span>通风率</span>
        <select
          class="select select-bordered select-xs"
          :value="String(Math.round(activeFloor.ventRatio * 100))"
          @change="onFloorVent($event)"
        >
          <option
            v-for="value in FLOOR_VENT_OPTIONS"
            :key="`fv-${value}`"
            :value="String(Math.round(value * 100))"
          >
            {{ Math.round(value * 100) }}%
          </option>
        </select>
      </label>
      <label class="field">
        <span>不铺区类型</span>
        <select v-model="floorCutKind" class="select select-bordered select-xs">
          <option v-for="(text, key) in FLOOR_AREA_KIND_LABELS" :key="`fk-${key}`" :value="key">
            {{ text }}
          </option>
        </select>
      </label>
    </div>
    <p class="rl-hint">{{ floorSummary }}</p>

    <h3 class="rl-sub-title">材料表（自动算料）</h3>
    <table v-if="floorBom && activeFloor.kind !== 'none'" class="floor-bom">
      <tbody>
        <tr>
          <th>有效铺装面积</th>
          <td>{{ (floorBom.areaMm2 / 1e6).toFixed(2) }} m²</td>
        </tr>
        <tr>
          <th>整板 {{ activeFloor.panel.w }}×{{ activeFloor.panel.d }}</th>
          <td>{{ floorBom.fullPanels }} 块</td>
        </tr>
        <tr>
          <th>切割板（异形板）</th>
          <td>{{ floorBom.cutPanels }} 块</td>
        </tr>
        <tr>
          <th>采购板块（含 {{ Math.round(floorBom.lossRate * 100) }}% 损耗）</th>
          <td>{{ floorBom.buyPanels }} 块</td>
        </tr>
        <tr>
          <th>支架</th>
          <td>{{ floorBom.stands }} 个</td>
        </tr>
        <tr>
          <th>横梁</th>
          <td>{{ (floorBom.beamLengthMm / 1000).toFixed(1) }} m</td>
        </tr>
        <tr>
          <th>踢脚 / 收边</th>
          <td>{{ (floorBom.edgeTrimMm / 1000).toFixed(1) }} m</td>
        </tr>
        <tr>
          <th>通风地板</th>
          <td>{{ floorBom.ventPanels }} 块</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="rl-hint">已跳过本步：不铺地板、不进材料表，标高按楼面计算。</p>

    <div v-if="activeFloor.mode === 'manual'" class="floor-area-list">
      <div
        v-for="(patch, index) in activeFloor.patches"
        :key="`floor-patch-${index}`"
        class="floor-area-row"
      >
        <span>铺板区{{ index + 1 }} · {{ (polygonArea(patch) / 1e6).toFixed(1) }} m²</span>
        <button class="btn btn-xs" type="button" @click="removeFloorPatch(index)">删除</button>
      </div>
      <p v-if="activeFloor.patches.length === 0" class="rl-hint">
        还没画铺板区：用操作卡里的「画铺板区」在房间内画闭合面；可画多个，自动合并，超出墙外的部分自动裁掉。
      </p>
    </div>
    <div v-if="floorAreas.length" class="floor-area-list">
      <div v-for="area in floorAreas" :key="area.id" class="floor-area-row">
        <span>{{ area.label }} · {{ FLOOR_AREA_KIND_LABELS[area.kind] }}</span>
        <button class="btn btn-xs" type="button" @click="removeFloorArea(area.id)">删除</button>
      </div>
    </div>
    <p v-else class="rl-hint">
      默认全铺；要挖不铺区就用操作卡里的「画不铺区」，画到墙外也只算墙内部分，多个面自动合并。
    </p>
    <p class="rl-hint">
      净高读数：层高 {{ activeLevel.height }} − 地板 {{ floorHeight }} =
      {{ floorClearHeight }} mm（未计吊顶/走线架）。
    </p>

    <h3 class="rl-sub-title">本步自检 · 第 2 步</h3>
    <p
      v-if="floorFinish.blockers.length === 0 && floorFinish.warnings.length === 0"
      class="rl-hint"
    >
      通过：地板高度与铺装几何成立（跳过本步也算通过）。
    </p>
    <ul v-else class="finish-list">
      <li v-for="issue in floorFinish.blockers" :key="issue.id" class="finish-item is-blocker">
        阻断：{{ issue.message }}
      </li>
      <li v-for="issue in floorFinish.warnings" :key="issue.id" class="finish-item is-warning">
        注意：{{ issue.message }}
      </li>
    </ul>
  </section>
</template>
