<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const { generationAllowed, mode, stage, activeStep, stepLabel, tool, roomOnly, selection, notify } =
  api.session
const {
  generateStage,
  generateNext,
  nextActionLabel,
  autoRows,
  freezeStage,
  clearStageManual,
  clearRoomExtras,
  optimize,
} = api.workflow
const { setRectPreset } = api.room
const { clearFloorPatches, clearFloorAreas, activeFloor, floorAreas } = api.floor
const { promoteSelection } = api.items
const { roomActionGroups, activeToolLabel, activeToolHint } = api.tools
</script>

<template>
  <section class="rl-card">
    <h2 class="rl-card-title">
      {{ stepLabel }} · 操作
      <span class="current-tool">当前工具：{{ activeToolLabel }}</span>
    </h2>
    <div class="stage-actions">
      <button
        v-if="generationAllowed && mode === 'manual' && stage !== 'room'"
        class="btn btn-xs btn-primary"
        type="button"
        @click="generateStage"
      >
        生成本步
      </button>
      <button
        v-if="generationAllowed && mode === 'manual'"
        class="btn btn-xs stage-generate"
        :class="{ 'btn-primary': stage === 'room' }"
        type="button"
        @click="generateNext"
      >
        {{ nextActionLabel }}
      </button>
      <template v-if="activeStep === 'room'">
        <div v-for="group in roomActionGroups" :key="`act-${group.key}`" class="action-group">
          <span class="action-group-label">{{ group.label }}</span>
          <div class="action-group-buttons">
            <button
              v-for="spec in group.tools"
              :key="spec.key"
              class="btn btn-xs"
              type="button"
              :class="{ 'is-active': tool === spec.key }"
              :aria-pressed="tool === spec.key"
              :title="spec.hint"
              @click="tool = spec.key"
            >
              {{ spec.actionLabel }}
            </button>
          </div>
        </div>
        <div class="action-group">
          <span class="action-group-label">清理 / 预设</span>
          <div class="action-group-buttons">
            <button class="btn btn-xs" type="button" @click="setRectPreset">矩形预设</button>
            <button class="btn btn-xs btn-ghost" type="button" @click="clearRoomExtras">
              清空门窗/楼梯
            </button>
            <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">
              清空柱/禁布
            </button>
          </div>
        </div>
      </template>
      <template v-else-if="activeStep === 'floor'">
        <div class="action-group">
          <span class="action-group-label">铺装 / 不铺区</span>
          <div class="action-group-buttons">
            <button
              class="btn btn-xs"
              type="button"
              :class="{ 'is-active': tool === 'draw-floor-area' }"
              @click="tool = 'draw-floor-area'"
            >
              画铺板区
            </button>
            <button
              class="btn btn-xs"
              type="button"
              :class="{ 'is-active': tool === 'draw-floor-cut' }"
              @click="tool = 'draw-floor-cut'"
            >
              画不铺区
            </button>
            <button
              class="btn btn-xs"
              type="button"
              :class="{ 'is-active': tool === 'select' }"
              @click="tool = 'select'"
            >
              选择
            </button>
            <button
              class="btn btn-xs btn-ghost"
              type="button"
              :disabled="activeFloor.patches.length === 0"
              @click="clearFloorPatches"
            >
              清空铺板区
            </button>
            <button
              class="btn btn-xs btn-ghost"
              type="button"
              :disabled="floorAreas.length === 0"
              @click="clearFloorAreas"
            >
              清空不铺区
            </button>
          </div>
        </div>
      </template>
      <template v-else-if="stage === 'rows'">
        <button class="btn btn-xs" type="button" @click="autoRows">自动布列</button>
        <button class="btn btn-xs" type="button" @click="tool = 'place-row'">加一行</button>
        <button class="btn btn-xs" type="button" @click="freezeStage">固化行带</button>
        <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">
          清空手工行带
        </button>
      </template>
      <template v-else-if="stage === 'cabinets'">
        <button class="btn btn-xs" type="button" @click="tool = 'place-cabinet'">放机柜</button>
        <button class="btn btn-xs" type="button" :disabled="!selection" @click="promoteSelection">
          固定选中
        </button>
        <button class="btn btn-xs" type="button" @click="freezeStage">固化机柜</button>
        <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">
          清空手工柜
        </button>
      </template>
      <template v-else-if="stage === 'support'">
        <button class="btn btn-xs" type="button" @click="tool = 'place-power'">加电源</button>
        <button class="btn btn-xs" type="button" @click="tool = 'place-battery'">加电池</button>
        <button class="btn btn-xs" type="button" @click="tool = 'place-ac'">加空调</button>
        <button class="btn btn-xs" type="button" @click="tool = 'place-ac-outdoor'">
          加室外机
        </button>
        <button class="btn btn-xs" type="button" @click="tool = 'place-generator'">加油机</button>
        <button class="btn btn-xs" type="button" @click="tool = 'place-ground-bar'">
          加接地排
        </button>
        <button class="btn btn-xs" type="button" @click="tool = 'draw-ac-pipe'">画铜管</button>
        <button class="btn btn-xs" type="button" @click="freezeStage">固化配套</button>
        <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">
          清空手工配套
        </button>
      </template>
      <template v-else-if="stage === 'trays'">
        <button class="btn btn-xs" type="button" @click="tool = 'draw-tray'">画主干</button>
        <button class="btn btn-xs" type="button" @click="freezeStage">固化走线架</button>
        <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">
          清空手工走线
        </button>
      </template>
      <template v-else>
        <button class="btn btn-xs btn-primary" type="button" @click="optimize">优化未锁定</button>
        <button class="btn btn-xs" type="button" @click="notify('已按当前文档重新校核')">
          重新校核
        </button>
      </template>
    </div>
    <p class="rl-hint">{{ activeToolHint }}</p>
    <p v-if="!roomOnly" class="rl-hint">
      手工放置/拖动会自动锁定；算法只调整未锁定项，右侧“取消固定”把选中项交还算法。
    </p>
  </section>
</template>
