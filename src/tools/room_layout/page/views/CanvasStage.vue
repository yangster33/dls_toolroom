<script setup lang="ts">
import RoomCanvas from '../../canvas/RoomCanvas.vue'
import CanvasToolbar from '../../ui/CanvasToolbar.vue'
import { CABINET_LEGEND, PIPE_LEGEND, SUPPORT_LEGEND } from '../../ui/equipmentColors'
import { usePageApi } from '../context'

const api = usePageApi()
const {
  tool,
  show,
  snapEnabled,
  orthoEnabled,
  snapGrid,
  showDownstream,
  doc,
  scene,
  stage,
  selection,
  selectionIds,
  changedIds,
  activeLevelId,
  activeStep,
  mode,
  dirty,
  legendCollapsed,
  toggleLegend,
  contentOverflow,
  northPanelOpen,
  activeLevel,
  activeOpenings,
  showRowsLayer,
  showEquipmentLayer,
  showCabinetsLayer,
  showTraysLayer,
  showCablesLayer,
  canvasRef,
  notify,
} = api.session
const { activePlacement, activeToolHint, activeToolLabel, allowedTools } = api.tools
const {
  showCanvasLegend,
  showEquipmentLegend,
  showPipeLegend,
  flashLegend,
  legendFlash,
  changeText,
} = api.panels
const { showFloorLegend } = api.floor
const { cursorWorld } = api.keyboard
const {
  onCanvasSelect,
  onToggleSelect,
  onAddSelect,
  onSelectBox,
  onSelectRow,
  commitMoveMany,
  brushTarget,
} = api.selection
const {
  commitOutline,
  commitVertex,
  commitEdge,
  insertVertex,
  deleteVertex,
  commitMove,
  commitTrayPoint,
  commitTray,
  applyMerge,
  applyCut,
  addGuide,
  setNorthAngle,
  nudgeNorth,
  setNorthAngleValue,
} = api.room
const { placeOpening, commitOpening, placeRect, place } = api.placement
const { commitAcPipe } = api.support
const { commitFloorCut, commitFloorArea } = api.floor
const { deleteSelection } = api.items
</script>

<template>
  <main class="rl-main">
    <CanvasToolbar
      v-model:tool="tool"
      v-model:show-grid="show.grid"
      v-model:show-labels="show.labels"
      v-model:show-trays="show.trays"
      v-model:show-cables="show.cables"
      v-model:show-dimensions="show.dimensions"
      v-model:snap-enabled="snapEnabled"
      v-model:ortho-enabled="orthoEnabled"
      v-model:show-angles="show.angles"
      v-model:show-guides="show.guides"
      v-model:snap-grid="snapGrid"
      :tools="allowedTools"
      :show-advanced-layers="showDownstream"
    >
    </CanvasToolbar>
    <div class="rl-canvas-wrap">
      <RoomCanvas
        ref="canvasRef"
        :doc="doc"
        :scene="scene"
        :stage="stage"
        :tool="tool"
        :selection="selection"
        :selection-ids="selectionIds"
        :changed-ids="changedIds"
        :level-id="activeLevelId"
        :placement="activePlacement"
        :snap="snapEnabled"
        :snap-grid="snapGrid"
        :ortho="orthoEnabled"
        :show-angles="show.angles"
        :show-guides="show.guides"
        :show-grid="show.grid"
        :show-labels="show.labels"
        :show-rows="showRowsLayer"
        :show-equipment="showEquipmentLayer"
        :show-cabinets="showCabinetsLayer"
        :show-trays="showTraysLayer"
        :show-cables="showCablesLayer"
        :flash="legendFlash"
        :show-floor="activeStep !== 'room'"
        :show-dimensions="show.dimensions"
        :stale="mode === 'manual' && dirty"
        @select="onCanvasSelect"
        @toggle-select="onToggleSelect"
        @add-select="onAddSelect"
        @select-box="onSelectBox"
        @select-row="onSelectRow"
        @commit-move-many="commitMoveMany"
        @brush-target="brushTarget"
        @commit-outline="commitOutline"
        @commit-vertex="commitVertex"
        @commit-edge="commitEdge"
        @insert-vertex="insertVertex"
        @delete-vertex="deleteVertex"
        @commit-move="commitMove"
        @commit-tray-point="commitTrayPoint"
        @commit-tray="commitTray"
        @place-opening="placeOpening"
        @commit-opening="commitOpening"
        @place-rect="placeRect"
        @place-rejected="notify"
        @commit-merge="applyMerge"
        @commit-cut="applyCut"
        @commit-floor-cut="commitFloorCut"
        @commit-floor-area="commitFloorArea"
        @commit-ac-pipe="commitAcPipe"
        @commit-guide="addGuide"
        @place="place"
        @cursor="cursorWorld = $event"
        @delete-selection="deleteSelection"
        @overflow="contentOverflow = $event"
        @pick-north="northPanelOpen = true"
      />
      <div v-if="northPanelOpen" class="north-panel" role="dialog" aria-label="指北针角度">
        <div class="north-panel-head">
          <span>指北针</span>
          <button class="north-panel-close" type="button" @click="northPanelOpen = false">×</button>
        </div>
        <label class="field">
          <span>偏角 °（0 = 上方为正北）</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="5"
            :value="doc.northAngle ?? 0"
            @change="setNorthAngle"
          />
        </label>
        <div class="north-panel-actions">
          <button class="btn btn-xs" type="button" @click="nudgeNorth(-15)">−15°</button>
          <button class="btn btn-xs" type="button" @click="nudgeNorth(15)">+15°</button>
          <button class="btn btn-xs" type="button" @click="nudgeNorth(-90)">−90°</button>
          <button class="btn btn-xs" type="button" @click="nudgeNorth(90)">+90°</button>
          <button class="btn btn-xs btn-ghost" type="button" @click="setNorthAngleValue(0)">
            复位
          </button>
        </div>
      </div>
      <!-- 视图操作：缩放（− / +）与适应分组放在画布左下，不再占工具栏 -->
      <div class="canvas-view-controls" role="toolbar" aria-label="视图操作">
        <div class="view-group" role="group" aria-label="缩放">
          <button
            class="view-btn"
            type="button"
            title="缩小（滚轮向下）"
            aria-label="缩小"
            @click="canvasRef?.zoomBy(0.8)"
          >
            −
          </button>
          <button
            class="view-btn"
            type="button"
            title="放大（滚轮向上）"
            aria-label="放大"
            @click="canvasRef?.zoomBy(1.25)"
          >
            +
          </button>
        </div>
        <span class="view-divider" aria-hidden="true"></span>
        <div class="view-group" role="group" aria-label="视图">
          <button
            class="view-btn view-btn-wide"
            type="button"
            title="适应窗口（快捷键 F）"
            aria-label="适应窗口"
            @click="canvasRef?.fit()"
          >
            适应
          </button>
        </div>
      </div>
      <div
        v-if="showCanvasLegend"
        class="floor-legend"
        :class="{ 'is-collapsed': legendCollapsed }"
        role="group"
        aria-label="图例"
      >
        <button
          class="floor-legend-title"
          type="button"
          :aria-expanded="!legendCollapsed"
          :title="legendCollapsed ? '展开图例' : '收起图例'"
          @click="toggleLegend"
        >
          {{ legendCollapsed ? '图例 ▸' : '图例 ▾' }}
        </button>
        <template v-if="showFloorLegend && !legendCollapsed">
          <button class="floor-legend-item" type="button" @click="flashLegend('paved')">
            <i class="floor-swatch is-paved" aria-hidden="true"></i>铺静电地板
          </button>
          <button class="floor-legend-item" type="button" @click="flashLegend('unpaved')">
            <i class="floor-swatch is-unpaved" aria-hidden="true"></i>不铺静电地板
          </button>
        </template>
        <template v-if="showEquipmentLegend && !legendCollapsed">
          <button
            v-if="showCabinetsLayer"
            class="floor-legend-item"
            type="button"
            @click="flashLegend('cabinet')"
          >
            <i
              class="floor-swatch"
              :style="{ background: CABINET_LEGEND.fill, border: '1px solid #64748b' }"
              aria-hidden="true"
            ></i>
            机柜
          </button>
          <button
            v-for="item in SUPPORT_LEGEND"
            :key="`legend-${item.key}`"
            class="floor-legend-item"
            type="button"
            @click="flashLegend(item.key)"
          >
            <i
              class="floor-swatch"
              :style="{ background: item.fill, border: '1px solid #64748b' }"
              aria-hidden="true"
            ></i>
            {{ item.label }}
          </button>
        </template>
        <template v-if="showPipeLegend && !legendCollapsed">
          <button
            v-for="item in PIPE_LEGEND"
            :key="`legend-${item.key}`"
            class="floor-legend-item"
            type="button"
            @click="flashLegend(item.key)"
          >
            <i
              class="floor-swatch is-line"
              :style="{
                borderTop: `2px ${item.line?.dash ? 'dashed' : 'solid'} ${item.line?.stroke}`,
              }"
              aria-hidden="true"
            ></i>
            {{ item.label }}
          </button>
        </template>
      </div>
    </div>
    <div class="rl-status" :title="activeToolHint">
      <span class="rl-status-hint">{{ activeToolHint }}</span>
      <button
        v-if="contentOverflow"
        class="rl-status-fit"
        type="button"
        title="内容超出视口，点击适应窗口（快捷键 F）"
        @click="canvasRef?.fit()"
      >
        内容超出视口 · 适应
      </button>
      <span>工具 {{ activeToolLabel }}</span>
      <span>吸附 {{ snapEnabled ? '开' : '关' }}</span>
      <span>步长 {{ snapGrid }} mm</span>
      <span>正交 {{ orthoEnabled ? '开' : '关' }}</span>
      <span>建筑 {{ (scene.grossArea / 1e6).toFixed(1) }} m²</span>
      <span>净 {{ (scene.netArea / 1e6).toFixed(1) }} m²</span>
      <span>楼层 {{ doc.levels.length }}</span>
      <span>{{ activeLevel.name }} 顶点 {{ activeLevel.outline.length }}</span>
      <span>洞 {{ scene.holes.length }}</span>
      <span>门窗 {{ activeOpenings.length }}</span>
      <span>楼梯 {{ doc.stairs.length }}</span>
      <template v-if="showDownstream">
        <span>机柜 {{ scene.metrics.cabinetCount }}/{{ scene.metrics.targetCabinets }}</span>
        <span>行带 {{ scene.metrics.rowCount }}</span>
        <span>线缆 {{ scene.metrics.cableLengthM.toFixed(1) }} m</span>
        <span>走线架 {{ scene.metrics.trayLengthM.toFixed(1) }} m</span>
        <span>利用率 {{ (scene.metrics.areaUtilization * 100).toFixed(1) }}%</span>
      </template>
      <span v-if="changeText" class="rl-change">{{ changeText }}</span>
      <span v-if="cursorWorld" class="rl-cursor">
        {{ Math.round(cursorWorld.x) }}, {{ Math.round(cursorWorld.y) }}
      </span>
    </div>
  </main>
</template>
