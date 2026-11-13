<template>
  <div class="room-layout-page">
    <header class="rl-head">
      <div>
        <p class="rl-eyebrow">ROOM LAYOUT / INTERACTIVE</p>
        <h1 class="rl-title">{{ toolConfig?.name || '机房平面图生成' }}</h1>
        <p class="rl-subtitle">
          画房间 → 布行带 → 放机柜 → 配设备 → 走线架 → 线缆校核。任何一步都能手工改；手动模式下点“生成”再更新下游。
        </p>
      </div>
      <div class="rl-actions">
        <div class="mode-switch" role="group" aria-label="生成模式">
          <button
            type="button"
            :class="{ 'is-active': mode === 'manual' }"
            @click="setMode('manual')"
          >
            手动生成
          </button>
          <button type="button" :class="{ 'is-active': mode === 'auto' }" @click="setMode('auto')">
            自动接力
          </button>
        </div>
        <button v-if="mode === 'manual'" class="btn btn-xs btn-primary" type="button" @click="generateAll">
          生成全部
        </button>
        <button class="btn btn-xs" type="button" :disabled="!canUndo" @click="undo">撤销</button>
        <button class="btn btn-xs" type="button" :disabled="!canRedo" @click="redo">重做</button>
        <button class="btn btn-xs" type="button" @click="optimize">优化未锁定</button>
        <button class="btn btn-xs" type="button" @click="fileInput?.click()">导入</button>
        <button class="btn btn-xs" type="button" @click="exportSvg">SVG</button>
        <button class="btn btn-xs" type="button" @click="exportPng">PNG</button>
        <button class="btn btn-xs" type="button" @click="exportJson">JSON</button>
        <button class="btn btn-xs btn-ghost" type="button" @click="resetAll">重置</button>
        <input
          ref="fileInput"
          type="file"
          accept="application/json,.json"
          class="hidden-input"
          @change="onFileChange"
        />
      </div>
    </header>

    <div class="alert alert-warning rl-alert">
      <PhWarning weight="fill" />
      <span>方案示意，需工程师按项目规范复核；默认规则为 GB 50174 / GB 51194 / GB 50311 常用值。</span>
    </div>

    <div v-if="mode === 'manual'" class="manual-banner" :class="{ 'is-dirty': dirty }">
      <span v-if="dirty">有未应用的修改；点阶段里的「生成」或「生成全部」后下游才更新。</span>
      <span v-else-if="through === 0">手动模式：先画房间，再点「生成机柜列」。</span>
      <span v-else>手动模式：已生成到「{{ generatedStageLabel }}」；继续编辑后点生成。</span>
      <button class="btn btn-xs" type="button" @click="generateAll">生成全部</button>
    </div>
    <div v-else class="manual-banner is-auto">
      自动接力：画布编辑会立即重算下游；手工项仍锁定。
    </div>

    <div class="rl-grid">
      <aside class="rl-left">
        <section class="rl-card">
          <h2 class="rl-card-title">工作流</h2>
          <StageRail
            :stage="stage"
            :scene="scene"
            :through="through"
            :dirty="mode === 'manual' && dirty"
            @update:stage="goStage"
          />
        </section>

        <section class="rl-card">
          <h2 class="rl-card-title">{{ stageLabel }} · 操作</h2>
          <div class="stage-actions">
            <button
              v-if="mode === 'manual' && stage !== 'room'"
              class="btn btn-xs btn-primary"
              type="button"
              @click="generateStage"
            >
              生成本步
            </button>
            <button
              v-if="mode === 'manual'"
              class="btn btn-xs stage-generate"
              :class="{ 'btn-primary': stage === 'room' }"
              type="button"
              @click="generateNext"
            >
              {{ nextActionLabel }}
            </button>
            <template v-if="stage === 'room'">
              <button class="btn btn-xs" type="button" @click="tool = 'draw-room'">画墙</button>
              <button class="btn btn-xs" type="button" @click="setRectPreset">矩形预设</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-column'">加柱</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-keepout'">加禁布</button>
              <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">清空柱/禁布</button>
            </template>
            <template v-else-if="stage === 'rows'">
              <button class="btn btn-xs" type="button" @click="autoRows">自动布列</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-row'">加一行</button>
              <button class="btn btn-xs" type="button" @click="freezeStage">固化行带</button>
              <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">清空手工行带</button>
            </template>
            <template v-else-if="stage === 'cabinets'">
              <button class="btn btn-xs" type="button" @click="tool = 'place-cabinet'">放机柜</button>
              <button class="btn btn-xs" type="button" :disabled="!selection" @click="promoteSelection">
                固定选中
              </button>
              <button class="btn btn-xs" type="button" @click="freezeStage">固化机柜</button>
              <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">清空手工柜</button>
            </template>
            <template v-else-if="stage === 'support'">
              <button class="btn btn-xs" type="button" @click="tool = 'place-power'">加电源</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-battery'">加电池</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-ac'">加空调</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-feeder'">加馈线窗</button>
              <button class="btn btn-xs" type="button" @click="freezeStage">固化配套</button>
              <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">清空手工配套</button>
            </template>
            <template v-else-if="stage === 'trays'">
              <button class="btn btn-xs" type="button" @click="tool = 'draw-tray'">画主干</button>
              <button class="btn btn-xs" type="button" @click="freezeStage">固化走线架</button>
              <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">清空手工走线</button>
            </template>
            <template v-else>
              <button class="btn btn-xs btn-primary" type="button" @click="optimize">优化未锁定</button>
              <button class="btn btn-xs" type="button" @click="notify('已按当前文档重新校核')">重新校核</button>
            </template>
          </div>
          <p class="rl-hint">
            手工放置/拖动会自动锁定；算法只调整未锁定项。右侧“取消固定”把选中项交还算法。
          </p>
        </section>

        <section class="rl-card">
          <h2 class="rl-card-title">目标</h2>
          <div class="field-grid">
            <label class="field">
              <span>机柜</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                :value="doc.goals.cabinetCount"
                @change="onGoalInput('cabinetCount', $event)"
              />
            </label>
            <label class="field">
              <span>电源</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                :value="doc.goals.powerCount"
                @change="onGoalInput('powerCount', $event)"
              />
            </label>
            <label class="field">
              <span>电池</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                :value="doc.goals.batteryCount"
                @change="onGoalInput('batteryCount', $event)"
              />
            </label>
            <label class="field">
              <span>空调</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                :value="doc.goals.acCount"
                @change="onGoalInput('acCount', $event)"
              />
            </label>
          </div>
          <label class="field field-wide">
            <span>预留扩容 {{ Math.round(doc.goals.reservedRatio * 100) }}%</span>
            <input
              class="range range-xs"
              type="range"
              min="0"
              max="0.3"
              step="0.05"
              :value="doc.goals.reservedRatio"
              @change="onGoalInput('reservedRatio', $event)"
            />
          </label>
        </section>

        <details class="rl-card rl-details">
          <summary class="rl-card-title">规则</summary>
          <div class="field-grid">
            <label class="field">
              <span>柜宽</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="100"
                step="50"
                :value="doc.rules.cabinetW"
                @change="onRuleInput('cabinetW', $event)"
              />
            </label>
            <label class="field">
              <span>柜深</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="100"
                step="50"
                :value="doc.rules.cabinetD"
                @change="onRuleInput('cabinetD', $event)"
              />
            </label>
            <label class="field">
              <span>冷通道</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                step="100"
                :value="doc.rules.coldAisle"
                @change="onRuleInput('coldAisle', $event)"
              />
            </label>
            <label class="field">
              <span>热通道</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                step="100"
                :value="doc.rules.hotAisle"
                @change="onRuleInput('hotAisle', $event)"
              />
            </label>
            <label class="field">
              <span>搬运</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                step="100"
                :value="doc.rules.handlingAisle"
                @change="onRuleInput('handlingAisle', $event)"
              />
            </label>
            <label class="field">
              <span>周边</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                step="100"
                :value="doc.rules.perimeter"
                @change="onRuleInput('perimeter', $event)"
              />
            </label>
          </div>
        </details>

        <details class="rl-card rl-details">
          <summary class="rl-card-title">自动策略</summary>
          <div class="field-grid">
            <label class="field">
              <span>每列柜数（0=自动）</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                :value="doc.auto.perRow"
                @change="onAutoPerRow($event)"
              />
            </label>
            <label class="field">
              <span>电源侧</span>
              <select class="select select-bordered select-xs" :value="doc.auto.powerSide" @change="onAutoSide('powerSide', $event)">
                <option value="auto">自动</option>
                <option value="left">左</option>
                <option value="right">右</option>
              </select>
            </label>
            <label class="field">
              <span>电池侧</span>
              <select class="select select-bordered select-xs" :value="doc.auto.batterySide" @change="onAutoSide('batterySide', $event)">
                <option value="auto">自动</option>
                <option value="left">左</option>
                <option value="right">右</option>
              </select>
            </label>
            <label class="field checkbox-field">
              <input
                class="checkbox checkbox-xs"
                type="checkbox"
                :checked="doc.auto.autoAddRow"
                @change="onAutoAddRow($event)"
              />
              <span>空间不足时加列</span>
            </label>
          </div>
        </details>
      </aside>

      <main class="rl-main">
        <CanvasToolbar
          v-model:tool="tool"
          v-model:show-grid="show.grid"
          v-model:show-labels="show.labels"
          v-model:show-trays="show.trays"
          v-model:show-cables="show.cables"
          v-model:show-dimensions="show.dimensions"
          @fit="canvasRef?.fit()"
          @zoom-in="canvasRef?.zoomBy(1.25)"
          @zoom-out="canvasRef?.zoomBy(0.8)"
        />
        <div class="rl-canvas-wrap">
          <RoomCanvas
            ref="canvasRef"
            :doc="doc"
            :scene="scene"
            :stage="stage"
            :tool="tool"
            :selection="selection"
            :changed-ids="changedIds"
            :show-grid="show.grid"
            :show-labels="show.labels"
            :show-trays="show.trays"
            :show-cables="show.cables"
            :show-dimensions="show.dimensions"
            :stale="mode === 'manual' && dirty"
            @select="selection = $event"
            @commit-outline="commitOutline"
            @commit-vertex="commitVertex"
            @insert-vertex="insertVertex"
            @delete-vertex="deleteVertex"
            @commit-move="commitMove"
            @commit-tray-point="commitTrayPoint"
            @commit-tray="commitTray"
            @place="place"
            @cursor="cursorWorld = $event"
            @delete-selection="deleteSelection"
          />
        </div>
        <div class="rl-status">
          <span>机柜 {{ scene.metrics.cabinetCount }}/{{ scene.metrics.targetCabinets }}</span>
          <span>行带 {{ scene.metrics.rowCount }}</span>
          <span>线缆 {{ scene.metrics.cableLengthM.toFixed(1) }} m</span>
          <span>走线架 {{ scene.metrics.trayLengthM.toFixed(1) }} m</span>
          <span>利用率 {{ (scene.metrics.areaUtilization * 100).toFixed(1) }}%</span>
          <span v-if="changeText" class="rl-change">{{ changeText }}</span>
          <span v-if="cursorWorld" class="rl-cursor">
            {{ Math.round(cursorWorld.x) }}, {{ Math.round(cursorWorld.y) }}
          </span>
        </div>
      </main>

      <aside class="rl-right">
        <section class="rl-card">
          <h2 class="rl-card-title">选中项</h2>
          <template v-if="selectedEntity">
            <div class="selection-head">
              <strong>{{ selectedEntityLabel }}</strong>
              <span class="badge badge-xs">{{ selectedEntityTypeLabel }}</span>
            </div>

            <template v-if="selectedEntity.type === 'row'">
              <label class="field">
                <span>标签</span>
                <input class="input input-bordered input-xs" :value="selectedEntity.item.label" @change="updateSelectedLabel" />
              </label>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.x" @change="updateSelectedNumber('x', $event)" />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.y" @change="updateSelectedNumber('y', $event)" />
                </label>
                <label class="field">
                  <span>长度</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.length" @change="updateSelectedNumber('length', $event)" />
                </label>
                <label class="field">
                  <span>角度°</span>
                  <input class="input input-bordered input-xs" type="number" step="15" :value="selectedEntity.item.angle ?? 0" @change="updateSelectedAngle" />
                </label>
              </div>
            </template>

            <template v-else-if="selectedEntity.type === 'equipment'">
              <label class="field">
                <span>标签</span>
                <input class="input input-bordered input-xs" :value="selectedEntity.item.label" @change="updateSelectedLabel" />
              </label>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.x" @change="updateSelectedNumber('x', $event)" />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.y" @change="updateSelectedNumber('y', $event)" />
                </label>
                <label class="field">
                  <span>宽</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.w" @change="updateSelectedNumber('w', $event)" />
                </label>
                <label class="field">
                  <span>深</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.h" @change="updateSelectedNumber('h', $event)" />
                </label>
                <label class="field">
                  <span>角度°</span>
                  <input class="input input-bordered input-xs" type="number" step="15" :value="selectedEntity.item.rotation" @change="updateSelectedAngle" />
                </label>
              </div>
              <p class="rl-hint">
                {{ selectedEntity.item.origin === 'manual' ? '手工/已固定' : '自动生成' }}
                <span v-if="selectedEntity.item.rowId"> · {{ selectedEntity.item.rowId }}</span>
              </p>
            </template>

            <template v-else-if="selectedEntity.type === 'column' || selectedEntity.type === 'keepout'">
              <label class="field">
                <span>标签</span>
                <input class="input input-bordered input-xs" :value="selectedEntity.item.label" @change="updateSelectedLabel" />
              </label>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.x" @change="updateSelectedNumber('x', $event)" />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.y" @change="updateSelectedNumber('y', $event)" />
                </label>
                <label class="field">
                  <span>宽</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.w" @change="updateSelectedNumber('w', $event)" />
                </label>
                <label class="field">
                  <span>深</span>
                  <input class="input input-bordered input-xs" type="number" :value="selectedEntity.item.rect.h" @change="updateSelectedNumber('h', $event)" />
                </label>
              </div>
            </template>

            <template v-else-if="selectedEntity.type === 'tray'">
              <p class="rl-hint">走线架：{{ selectedEntity.item.role === 'main' ? '主干' : '分支' }} · {{ selectedEntity.item.points.length }} 个点</p>
              <label class="field">
                <span>宽度</span>
                <input class="input input-bordered input-xs" type="number" min="50" :value="selectedEntity.item.width" @change="updateSelectedTrayWidth($event)" />
              </label>
            </template>

            <div class="selection-actions">
              <button class="btn btn-xs" type="button" @click="promoteSelection">固定</button>
              <button class="btn btn-xs" type="button" @click="unlockSelection">取消固定</button>
              <button class="btn btn-xs btn-error" type="button" @click="deleteSelection">删除</button>
            </div>
          </template>
          <p v-else class="rl-hint">在画布上单击设备、行带或走线架查看属性；拖顶点可修改房间轮廓。</p>
        </section>

        <details class="rl-card rl-details">
          <summary class="rl-card-title">房间顶点 / 边长</summary>
          <div class="vertex-head">
            <span>点</span><span>X</span><span>Y</span><span></span>
          </div>
          <div class="vertex-list">
            <div v-for="(point, index) in doc.room.outline" :key="`v-${index}`" class="vertex-row">
              <span class="vertex-name">P{{ index + 1 }}</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                :value="point.x"
                @change="updateVertex(index, 'x', $event)"
              />
              <input
                class="input input-bordered input-xs"
                type="number"
                :value="point.y"
                @change="updateVertex(index, 'y', $event)"
              />
              <button class="btn btn-xs btn-ghost" type="button" @click="deleteVertex(index)">删</button>
            </div>
          </div>
          <div class="edge-list">
            <span v-for="edge in roomEdges" :key="edge.key">
              {{ edge.label }} <strong>{{ edge.length }}</strong>
            </span>
          </div>
          <button class="btn btn-xs" type="button" @click="addVertex">加顶点</button>
        </details>

        <section class="rl-card">
          <h2 class="rl-card-title">校核 / 问题</h2>
          <CheckPanel :checks="scene.checks" :issues="scene.issues" @locate="locate" />
        </section>
      </aside>
    </div>

    <div v-if="toast" class="rl-toast">{{ toast }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { PhWarning } from '@phosphor-icons/vue'
import { downloadBlob } from '@/utils/download'
import { getToolById } from '@/tools/toolData'
import { useRoomLayoutDoc } from './useRoomLayoutDoc'
import { sceneToSvg } from './export'
import { optimizeAuto } from './engine/optimizer'
import {
  findManualItem,
  makeId,
  manualItemsOfStage,
  nextManualLabel,
  nextRowLabel,
  stageOfItem,
} from './model/doc'
import type {
  ColumnItem,
  EquipmentItem,
  KeepoutItem,
  LayoutDoc,
  LayoutItem,
  RowItem,
  SceneEquipment,
  SceneRow,
  SceneTray,
  StageKey,
  TrayItem,
  ToolMode,
} from './model/types'
import type { LayoutRules, Point, Rect } from './types'
import RoomCanvas from './canvas/RoomCanvas.vue'
import StageRail from './ui/StageRail.vue'
import CanvasToolbar from './ui/CanvasToolbar.vue'
import CheckPanel from './ui/CheckPanel.vue'

const toolConfig = getToolById('room_layout')
const {
  doc,
  scene,
  mode,
  through,
  dirty,
  canUndo,
  canRedo,
  changedIds,
  lastChange,
  commit,
  update,
  undo,
  redo,
  reset,
  generateTo,
  generateAll,
  setMode,
  importDoc,
  exportDoc,
} = useRoomLayoutDoc()

const stage = ref<StageKey>('room')
const tool = ref<ToolMode>('select')
const selection = ref<string | null>(null)
const cursorWorld = ref<Point | null>(null)
const show = reactive({ grid: true, labels: true, trays: true, cables: true, dimensions: true })
const canvasRef = ref<{ fit: () => void; zoomBy: (factor: number) => void } | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

const STAGE_LABELS: Record<StageKey, string> = {
  room: '房间轮廓',
  rows: '机柜列',
  cabinets: '机柜',
  support: '配套设备',
  trays: '走线架',
  cables: '线缆 / 校核',
}

const stageLabel = computed(() => STAGE_LABELS[stage.value])

const STAGE_SEQUENCE: StageKey[] = ['room', 'rows', 'cabinets', 'support', 'trays', 'cables']
const NEXT_STAGE: Partial<Record<StageKey, { stage: StageKey; label: string }>> = {
  room: { stage: 'rows', label: '生成机柜列' },
  rows: { stage: 'cabinets', label: '生成机柜' },
  cabinets: { stage: 'support', label: '生成配套' },
  support: { stage: 'trays', label: '生成走线架' },
  trays: { stage: 'cables', label: '生成线缆/校核' },
  cables: { stage: 'cables', label: '重新校核' },
}

const nextActionLabel = computed(() => NEXT_STAGE[stage.value]?.label ?? '生成本步')
const generatedStageLabel = computed(() => {
  if (through.value <= 0) return '未生成'
  return STAGE_LABELS[STAGE_SEQUENCE[Math.min(STAGE_SEQUENCE.length, through.value) - 1]!]
})

const roomEdges = computed(() => {
  const outline = doc.value.room.outline
  return outline.map((point, index) => {
    const next = outline[(index + 1) % outline.length]!
    const length = Math.hypot(next.x - point.x, next.y - point.y)
    return {
      key: `edge-${index}`,
      label: `P${index + 1}→P${((index + 1) % outline.length) + 1}`,
      length: formatLength(length),
    }
  })
})

function formatLength(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(2)} m`
  return `${Math.round(value)} mm`
}

type SelectedEntity =
  | { type: 'equipment'; item: SceneEquipment }
  | { type: 'row'; item: SceneRow }
  | { type: 'tray'; item: SceneTray }
  | { type: 'column'; item: ColumnItem }
  | { type: 'keepout'; item: KeepoutItem }

const selectedEntity = computed<SelectedEntity | null>(() => {
  const id = selection.value
  if (!id) return null
  const equipment = scene.value.equipment.find((item) => item.id === id)
  if (equipment) return { type: 'equipment', item: equipment }
  const row = scene.value.rows.find((item) => item.id === id)
  if (row) return { type: 'row', item: row }
  const tray = scene.value.trays.find((item) => item.id === id)
  if (tray) return { type: 'tray', item: tray }
  const column = doc.value.items.find(
    (item): item is ColumnItem => item.id === id && item.kind === 'column',
  )
  if (column) return { type: 'column', item: column }
  const keepout = doc.value.items.find(
    (item): item is KeepoutItem => item.id === id && item.kind === 'keepout',
  )
  if (keepout) return { type: 'keepout', item: keepout }
  return null
})

const selectedEntityLabel = computed(() => {
  const entity = selectedEntity.value
  if (!entity) return ''
  if (entity.type === 'row') return `${entity.item.label} 列`
  if (entity.type === 'tray') return entity.item.role === 'main' ? '主干走线架' : '分支走线架'
  return entity.item.label
})

const selectedEntityTypeLabel = computed(() => {
  const entity = selectedEntity.value
  if (!entity) return ''
  if (entity.type === 'equipment') {
    return { cabinet: '机柜', power: '电源', battery: '电池', ac: '空调', feeder: '馈线窗', column: '柱' }[entity.item.kind] ?? entity.item.kind
  }
  return { row: '行带', tray: '走线架', column: '柱', keepout: '禁布' }[entity.type]
})

const changeText = computed(() => {
  const change = lastChange.value
  if (!change) return ''
  const parts: string[] = []
  if (change.added.length) parts.push(`新增 ${change.added.length}`)
  if (change.moved.length) parts.push(`移动 ${change.moved.length}`)
  if (change.removed.length) parts.push(`删除 ${change.removed.length}`)
  if (change.lockedTouched.length) parts.push(`锁定项异动 ${change.lockedTouched.length}`)
  return parts.length ? `${change.label}：${parts.join(' · ')}` : change.label
})

watch(tool, (value) => {
  const map: Partial<Record<ToolMode, StageKey>> = {
    'draw-room': 'room',
    'place-row': 'rows',
    'place-cabinet': 'cabinets',
    'place-power': 'support',
    'place-battery': 'support',
    'place-ac': 'support',
    'place-feeder': 'support',
    'place-column': 'room',
    'place-keepout': 'room',
    'draw-tray': 'trays',
  }
  const next = map[value]
  if (next && next !== stage.value) stage.value = next
})

watch(
  scene,
  (value) => {
    const id = selection.value
    if (!id) return
    const exists =
      value.equipment.some((item) => item.id === id) ||
      value.rows.some((item) => item.id === id) ||
      value.trays.some((item) => item.id === id) ||
      doc.value.items.some((item) => item.id === id)
    if (!exists) selection.value = null
  },
  { deep: false },
)

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
})

function notify(message: string): void {
  toast.value = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 2200)
}

function goStage(next: StageKey): void {
  stage.value = next
  tool.value = 'select'
}

function generateStage(): void {
  generateTo(stage.value)
  notify(`已重新生成「${STAGE_LABELS[stage.value]}」；下游按需继续生成`)
}

function generateNext(): void {
  const target = NEXT_STAGE[stage.value]?.stage ?? stage.value
  generateTo(target)
  notify(`已生成到「${STAGE_LABELS[target]}」；下游按需继续生成`)
}

function eventNumber(event: Event): number {
  return Number((event.target as HTMLInputElement).value)
}

function eventText(event: Event): string {
  return (event.target as HTMLInputElement).value
}

function eventChecked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked
}

function onGoalInput(key: keyof LayoutDoc['goals'], event: Event): void {
  const value = eventNumber(event)
  update((draft) => {
    draft.goals[key] = value
  }, '目标')
}

function onRuleInput(key: keyof LayoutRules, event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value) || value <= 0) return
  update((draft) => {
    draft.rules[key] = value
  }, '规则')
}

function onAutoPerRow(event: Event): void {
  const value = Math.max(0, Math.round(eventNumber(event)))
  update((draft) => {
    draft.auto.perRow = value
  }, '自动策略')
}

function onAutoSide(key: 'powerSide' | 'batterySide', event: Event): void {
  const value = (event.target as HTMLSelectElement).value as 'auto' | 'left' | 'right'
  update((draft) => {
    draft.auto[key] = value
  }, '自动策略')
}

function onAutoAddRow(event: Event): void {
  const value = eventChecked(event)
  update((draft) => {
    draft.auto.autoAddRow = value
  }, '自动策略')
}

function setRectPreset(): void {
  update((draft) => {
    draft.room.outline = [
      { x: 0, y: 0 },
      { x: 12000, y: 0 },
      { x: 12000, y: 8000 },
      { x: 0, y: 8000 },
    ]
  }, '矩形预设')
  notify('已恢复 12×8 m 矩形，柱/禁布保留')
}

function commitOutline(points: Point[]): void {
  if (points.length < 3) return
  update((draft) => {
    draft.room.outline = points.map((point) => ({ ...point }))
  }, '画房间')
  tool.value = 'select'
  notify(`房间轮廓已更新：${points.length} 个顶点`)
}

function commitVertex(index: number, point: Point): void {
  update((draft) => {
    const outline = draft.room.outline
    if (outline[index]) outline[index] = { x: point.x, y: point.y }
  }, '拖顶点')
}

function insertVertex(index: number, point: Point): void {
  update((draft) => {
    const outline = draft.room.outline
    if (index < 0 || index >= outline.length) return
    outline.splice(index + 1, 0, { x: point.x, y: point.y })
  }, '插入顶点')
  notify('已插入顶点')
}

function deleteVertex(index: number): void {
  if (doc.value.room.outline.length <= 3) {
    notify('房间至少保留 3 个顶点')
    return
  }
  update((draft) => {
    draft.room.outline.splice(index, 1)
  }, '删除顶点')
  notify('已删除顶点')
}

function updateVertex(index: number, axis: 'x' | 'y', event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  update((draft) => {
    const point = draft.room.outline[index]
    if (point) point[axis] = value
  }, '改顶点')
}

function addVertex(): void {
  update((draft) => {
    const outline = draft.room.outline
    const last = outline[outline.length - 1]
    const point = last
      ? { x: last.x + 1000, y: last.y }
      : { x: 0, y: 0 }
    outline.push(point)
  }, '加顶点')
  notify('已在末尾追加顶点；可拖动或在顶点表里改坐标')
}

function commitMove(id: string, rect: Rect): void {
  const manual = findManualItem(doc.value, id)
  if (manual) {
    update((draft) => {
      const target = draft.items.find((item) => item.id === id)
      if (!target) return
      if (target.kind === 'row') {
        target.x = rect.x
        target.y = rect.y
        target.length = Math.max(doc.value.rules.cabinetW, rect.w)
      } else if (target.kind !== 'tray') {
        target.rect = { ...target.rect, x: rect.x, y: rect.y }
      }
    }, '移动')
    return
  }

  const equipment = scene.value.equipment.find((item) => item.id === id)
  if (equipment) {
    const next: EquipmentItem = {
      id: makeId(`man-${equipment.kind}`),
      kind: equipment.kind as EquipmentItem['kind'],
      rect: { ...rect },
      label: equipment.label,
      rotation: equipment.rotation,
      locked: true,
      ...(equipment.rowId ? { rowId: equipment.rowId } : {}),
    }
    update((draft) => {
      draft.items.push(next)
    }, '移动并固定')
    selection.value = next.id
    return
  }

  const row = scene.value.rows.find((item) => item.id === id)
  if (row) {
    const next: RowItem = {
      id: makeId('man-row'),
      kind: 'row',
      axis: row.axis,
      x: rect.x,
      y: rect.y,
      length: Math.max(doc.value.rules.cabinetW, rect.w),
      label: row.label,
      angle: row.angle,
      locked: true,
    }
    update((draft) => {
      draft.items.push(next)
    }, '移动并固定行带')
    selection.value = next.id
  }
}

function commitTrayPoint(id: string, index: number, point: Point): void {
  const manual = findManualItem(doc.value, id)
  if (manual && manual.kind === 'tray') {
    update((draft) => {
      const target = draft.items.find((item) => item.id === id)
      if (target && target.kind === 'tray' && target.points[index]) {
        target.points[index] = { x: point.x, y: point.y }
      }
    }, '调整走线架')
    return
  }
  const tray = scene.value.trays.find((item) => item.id === id)
  if (!tray || !tray.points[index]) return
  const points = tray.points.map((item) => ({ ...item }))
  points[index] = { x: point.x, y: point.y }
  const next: TrayItem = {
    id: makeId('man-tray'),
    kind: 'tray',
    points,
    width: tray.width,
    role: tray.role,
    ...(tray.rowId ? { rowId: tray.rowId } : {}),
    locked: true,
  }
  update((draft) => {
    draft.items.push(next)
  }, '调整走线架')
  selection.value = next.id
}

function commitTray(points: Point[]): void {
  if (points.length < 2) return
  const next: TrayItem = {
    id: makeId('man-tray'),
    kind: 'tray',
    points: points.map((point) => ({ ...point })),
    width: doc.value.rules.trayWidth,
    role: 'main',
    locked: true,
  }
  update((draft) => {
    draft.items.push(next)
  }, '画主干')
  tool.value = 'select'
  selection.value = next.id
  notify('主干走线架已添加；分支会自动连接')
}

function place(placeTool: ToolMode, point: Point): void {
  if (placeTool === 'place-cabinet') placeCabinet(point)
  else if (placeTool === 'place-row') placeRow(point)
  else if (placeTool === 'place-power') placeSupport('power', point)
  else if (placeTool === 'place-battery') placeSupport('battery', point)
  else if (placeTool === 'place-ac') placeSupport('ac', point)
  else if (placeTool === 'place-feeder') placeSupport('feeder', point)
  else if (placeTool === 'place-column') placeStructure('column', point)
  else if (placeTool === 'place-keepout') placeStructure('keepout', point)
}

function allLabels(): string[] {
  return doc.value.items.map((item) => ('label' in item ? item.label : ''))
}

function placeCabinet(point: Point): void {
  const { cabinetW, cabinetD } = doc.value.rules
  let best: { row: SceneRow; center: Point; distance: number } | null = null
  for (const row of scene.value.rows) {
    for (const slot of row.slots) {
      if (slot.state === 'locked' || slot.state === 'blocked') continue
      const distance = Math.hypot(point.x - slot.center.x, point.y - slot.center.y)
      if (!best || distance < best.distance) {
        best = { row, center: slot.center, distance }
      }
    }
  }
  const label = nextManualLabel('M', allLabels())
  const id = makeId('man-cab')
  const rect = best
    ? {
        x: Math.round((best.center.x - cabinetW / 2) / 10) * 10,
        y: Math.round((best.center.y - cabinetD / 2) / 10) * 10,
        w: cabinetW,
        h: cabinetD,
      }
    : {
        x: Math.round((point.x - cabinetW / 2) / 100) * 100,
        y: Math.round((point.y - cabinetD / 2) / 100) * 100,
        w: cabinetW,
        h: cabinetD,
      }
  const item: EquipmentItem = {
    id,
    kind: 'cabinet',
    rect,
    label,
    rotation: best ? best.row.angle : 0,
    locked: true,
    ...(best ? { rowId: best.row.id } : {}),
  }
  update((draft) => {
    draft.items.push(item)
  }, '放机柜')
  selection.value = id
  notify(
    best
      ? `机柜 ${label} 已锁定在 ${best.row.label} 列`
      : `机柜 ${label} 已自由放置；自动补足会避开它`,
  )
}

function placeRow(point: Point): void {
  const count = doc.value.auto.perRow > 0 ? doc.value.auto.perRow : 3
  const label = nextRowLabel(scene.value.rows.map((row) => row.label))
  const id = makeId('man-row')
  const row: RowItem = {
    id,
    kind: 'row',
    axis: 'x',
    x: Math.round(point.x / 100) * 100,
    y: Math.round(point.y / 100) * 100,
    length: count * doc.value.rules.cabinetW,
    label,
    angle: 0,
    locked: true,
  }
  update((draft) => {
    draft.items.push(row)
  }, '加行带')
  selection.value = id
}

function supportSize(kind: 'power' | 'battery' | 'ac' | 'feeder'): { w: number; h: number } {
  const rules = doc.value.rules
  if (kind === 'power') return { w: rules.powerD, h: rules.powerW }
  if (kind === 'battery') return { w: rules.batteryD, h: rules.batteryW }
  if (kind === 'ac') return { w: rules.acW, h: rules.acD }
  return { w: 300, h: 300 }
}

function placeSupport(kind: 'power' | 'battery' | 'ac' | 'feeder', point: Point): void {
  const { w, h } = supportSize(kind)
  const prefix = kind === 'power' ? 'P' : kind === 'battery' ? 'B' : kind === 'ac' ? 'AC' : '馈线窗'
  const label = nextManualLabel(prefix, allLabels())
  const id = makeId(`man-${kind}`)
  const item: EquipmentItem = {
    id,
    kind,
    rect: {
      x: Math.round((point.x - w / 2) / 100) * 100,
      y: Math.round((point.y - h / 2) / 100) * 100,
      w,
      h,
    },
    label,
    locked: true,
  }
  update((draft) => {
    draft.items.push(item)
  }, '放配套')
  selection.value = id
}

function placeStructure(kind: 'column' | 'keepout', point: Point): void {
  const w = kind === 'column' ? 400 : 1000
  const h = kind === 'column' ? 400 : 1000
  const label = nextManualLabel(kind === 'column' ? 'C' : '禁布', allLabels())
  const id = makeId(`man-${kind}`)
  const item: ColumnItem | KeepoutItem = {
    id,
    kind,
    rect: {
      x: Math.round((point.x - w / 2) / 100) * 100,
      y: Math.round((point.y - h / 2) / 100) * 100,
      w,
      h,
    },
    label,
    locked: true,
  }
  update((draft) => {
    draft.items.push(item)
  }, kind === 'column' ? '加柱' : '加禁布')
  selection.value = id
}

function createManualFromScene(id: string): LayoutItem | null {
  const equipment = scene.value.equipment.find((item) => item.id === id)
  if (equipment) {
    return {
      id: makeId(`man-${equipment.kind}`),
      kind: equipment.kind as EquipmentItem['kind'],
      rect: { ...equipment.rect },
      label: equipment.label,
      rotation: equipment.rotation,
      locked: true,
      ...(equipment.rowId ? { rowId: equipment.rowId } : {}),
    }
  }
  const row = scene.value.rows.find((item) => item.id === id)
  if (row) {
    return {
      id: makeId('man-row'),
      kind: 'row',
      axis: row.axis,
      x: row.x,
      y: row.y,
      length: row.length,
      label: row.label,
      angle: row.angle,
      locked: true,
    }
  }
  const tray = scene.value.trays.find((item) => item.id === id)
  if (tray) {
    return {
      id: makeId('man-tray'),
      kind: 'tray',
      points: tray.points.map((point) => ({ ...point })),
      width: tray.width,
      role: tray.role,
      ...(tray.rowId ? { rowId: tray.rowId } : {}),
      locked: true,
    }
  }
  return null
}

function promoteSelection(): void {
  const id = selection.value
  if (!id) return
  if (findManualItem(doc.value, id)) {
    notify('已经是手工/锁定项')
    return
  }
  const item = createManualFromScene(id)
  if (!item) return
  update((draft) => {
    draft.items.push(item)
  }, '固定')
  selection.value = item.id
  notify('已固定，后续算法不会移动它')
}

function unlockSelection(): void {
  const id = selection.value
  if (!id) return
  if (!findManualItem(doc.value, id)) {
    notify('自动项未固定；不需要取消')
    return
  }
  update((draft) => {
    draft.items = draft.items.filter((item) => item.id !== id)
  }, '取消固定')
  selection.value = null
  notify('已交还算法，下一次重算会重新安排')
}

function patchSelected(mutator: (item: LayoutItem) => void, label: string): void {
  const id = selection.value
  if (!id) return
  const manual = findManualItem(doc.value, id)
  if (manual) {
    update((draft) => {
      const target = draft.items.find((item) => item.id === id)
      if (target) mutator(target)
    }, label)
    return
  }
  const created = createManualFromScene(id)
  if (!created) return
  mutator(created)
  update((draft) => {
    draft.items.push(created)
  }, label)
  selection.value = created.id
}

function updateSelectedLabel(event: Event): void {
  const label = eventText(event).trim()
  if (!label) return
  patchSelected((item) => {
    if (item.kind !== 'tray') item.label = label
  }, '改标签')
}

function updateSelectedNumber(field: 'x' | 'y' | 'w' | 'h' | 'length', event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  patchSelected((item) => {
    if (item.kind === 'row') {
      if (field === 'x') item.x = value
      else if (field === 'y') item.y = value
      else if (field === 'length') item.length = Math.max(doc.value.rules.cabinetW, value)
      return
    }
    if (item.kind === 'tray') return
    if (field === 'w') item.rect.w = Math.max(100, value)
    else if (field === 'h') item.rect.h = Math.max(100, value)
    else if (field === 'x') item.rect.x = value
    else if (field === 'y') item.rect.y = value
  }, '改几何')
}

function updateSelectedAngle(event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  patchSelected((item) => {
    if (item.kind === 'row') item.angle = value
    else if (
      item.kind === 'cabinet' ||
      item.kind === 'power' ||
      item.kind === 'battery' ||
      item.kind === 'ac' ||
      item.kind === 'feeder'
    ) {
      item.rotation = value
    }
  }, '改角度')
}

function updateSelectedTrayWidth(event: Event): void {
  const value = Math.max(50, eventNumber(event))
  patchSelected((item) => {
    if (item.kind === 'tray') item.width = value
  }, '改走线架宽度')
}

function deleteSelection(): void {
  const id = selection.value
  if (!id) return
  const manual = findManualItem(doc.value, id)
  if (manual) {
    update((draft) => {
      draft.items = draft.items.filter((item) => item.id !== id)
    }, '删除')
    selection.value = null
    return
  }
  const equipment = scene.value.equipment.find((item) => item.id === id)
  if (equipment) {
    const keepout: KeepoutItem = {
      id: makeId('man-keepout'),
      kind: 'keepout',
      rect: { ...equipment.rect },
      label: '手动空位',
      locked: true,
    }
    update((draft) => {
      draft.items.push(keepout)
    }, '删除自动项')
    selection.value = null
    notify('已放置“手动空位”禁布，自动补足不会再把设备放回这里')
    return
  }
  const row = scene.value.rows.find((item) => item.id === id)
  if (row) {
    const keepout: KeepoutItem = {
      id: makeId('man-keepout'),
      kind: 'keepout',
      rect: { x: row.x, y: row.y, w: row.length, h: row.depth },
      label: '手动空位',
      locked: true,
    }
    update((draft) => {
      draft.items.push(keepout)
    }, '删除自动行带')
    selection.value = null
    notify('已用禁布占住该行带，自动布列会避开')
    return
  }
  if (scene.value.trays.some((item) => item.id === id)) {
    notify('自动走线架由行带生成；请先固定再删除，或清空手工走线')
  }
}

function freezeStage(): void {
  const current = stage.value
  const manualIds = new Set(doc.value.items.map((item) => item.id))
  const additions: LayoutItem[] = []
  if (current === 'rows') {
    for (const row of scene.value.rows) {
      if (row.origin !== 'auto') continue
      if (manualIds.has(row.id)) continue
      additions.push({
        id: makeId('man-row'),
        kind: 'row',
        axis: row.axis,
        x: row.x,
        y: row.y,
        length: row.length,
        label: row.label,
        angle: row.angle,
        locked: true,
      })
    }
  } else if (current === 'cabinets') {
    for (const item of scene.value.equipment) {
      if (item.kind !== 'cabinet' || item.origin !== 'auto') continue
      additions.push({
        id: makeId('man-cab'),
        kind: 'cabinet',
        rect: { ...item.rect },
        label: item.label,
        rotation: item.rotation,
        locked: true,
        ...(item.rowId ? { rowId: item.rowId } : {}),
      })
    }
  } else if (current === 'support') {
    for (const item of scene.value.equipment) {
      if (item.kind === 'cabinet' || item.kind === 'column' || item.origin !== 'auto') continue
      additions.push({
        id: makeId(`man-${item.kind}`),
        kind: item.kind,
        rect: { ...item.rect },
        label: item.label,
        rotation: item.rotation,
        locked: true,
      })
    }
  } else if (current === 'trays') {
    for (const tray of scene.value.trays) {
      if (tray.origin !== 'auto') continue
      additions.push({
        id: makeId('man-tray'),
        kind: 'tray',
        points: tray.points.map((point) => ({ ...point })),
        width: tray.width,
        role: tray.role,
        ...(tray.rowId ? { rowId: tray.rowId } : {}),
        locked: true,
      })
    }
  }
  if (additions.length === 0) {
    notify('当前阶段没有可固化的自动项')
    return
  }
  update((draft) => {
    draft.items.push(...additions)
  }, '固化本阶段')
  notify(`已固化 ${additions.length} 项`)
}

function clearStageManual(): void {
  const current = stage.value
  const items = manualItemsOfStage(doc.value, current)
  if (items.length === 0) {
    notify('当前阶段没有手工项')
    return
  }
  if (!window.confirm(`清空 ${STAGE_LABELS[current]} 的 ${items.length} 个手工项？`)) return
  update((draft) => {
    draft.items = draft.items.filter((item) => stageOfItem(item) !== current)
  }, '清空手工项')
  selection.value = null
}

function autoRows(): void {
  update((draft) => {
    draft.auto.perRow = 0
  }, '自动布列')
  notify('已按房间宽度重新提案行带；手工行带保留')
}

function optimize(): void {
  const result = optimizeAuto(doc.value)
  commit(result.doc, '优化未锁定')
  if (mode.value === 'manual') generateAll()
  notify(`优化完成：评分 ${result.before.toFixed(1)} → ${result.after.toFixed(1)}（手工项未移动）`)
}

function locate(ids: string[]): void {
  const id = ids.find((candidate) => {
    return (
      scene.value.equipment.some((item) => item.id === candidate) ||
      scene.value.rows.some((item) => item.id === candidate) ||
      scene.value.trays.some((item) => item.id === candidate) ||
      doc.value.items.some((item) => item.id === candidate)
    )
  })
  if (!id) return
  selection.value = id
  const manual = findManualItem(doc.value, id)
  if (manual) stage.value = stageOfItem(manual)
}

function resetAll(): void {
  if (!window.confirm('重置为默认 12×8 m 房间和 24 台机柜？当前方案会被替换（可撤销）。')) return
  reset()
  selection.value = null
  stage.value = 'room'
  tool.value = 'select'
}

function exportSvg(): void {
  const svg = sceneToSvg(scene.value, doc.value, {
    labels: show.labels,
    trays: show.trays,
    cables: show.cables,
  })
  downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'room-layout.svg')
}

async function exportPng(): Promise<void> {
  const svg = sceneToSvg(scene.value, doc.value, {
    labels: show.labels,
    trays: show.trays,
    cables: show.cables,
  })
  const bbox = scene.value.bbox
  const margin = 900
  const width = Math.max(1, bbox.width)
  const height = Math.max(1, bbox.height)
  const viewBox = `${bbox.minX - margin} ${bbox.minY - margin} ${width + margin * 2} ${height + margin * 2 + 500}`
  const sized = svg.replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`)
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('SVG 渲染失败'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = 1800
    canvas.height = Math.round((1800 * (height + margin * 2 + 500)) / (width + margin * 2))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法创建画布')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (blob) downloadBlob(blob, 'room-layout.png')
  } catch {
    notify('PNG 导出失败，请改用 SVG')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function exportJson(): void {
  const payload = {
    schema: 2,
    exportedAt: new Date().toISOString(),
    doc: exportDoc(),
    scene: scene.value,
  }
  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
    'room-layout.json',
  )
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const parsed: unknown = JSON.parse(text)
    if (importDoc(parsed)) {
      selection.value = null
      notify('已导入并重算')
    } else {
      notify('导入失败：不是有效的布局 JSON')
    }
  } catch {
    notify('导入失败：JSON 解析错误')
  } finally {
    input.value = ''
  }
}

</script>

<style scoped>
.room-layout-page {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.9rem 1rem 1.2rem;
}

.rl-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
  align-items: flex-start;
  justify-content: space-between;
}

.rl-eyebrow {
  margin: 0 0 0.1rem;
  font-family: var(--font-mono);
  font-size: 0.62rem;
  letter-spacing: 0.18em;
  color: var(--color-base-content);
  opacity: 0.5;
}

.rl-title {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.rl-subtitle {
  max-width: 54rem;
  margin: 0.15rem 0 0;
  font-size: 0.76rem;
  color: var(--color-base-content);
  opacity: 0.65;
}

.rl-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  align-items: center;
  justify-content: flex-end;
}

.mode-switch {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid var(--color-base-300);
  border-radius: 0.25rem;
}

.mode-switch button {
  padding: 0.18rem 0.45rem;
  font-size: 0.66rem;
  color: var(--color-base-content);
  background: var(--color-base-100);
  border: 0;
  cursor: pointer;
}

.mode-switch button.is-active {
  color: var(--color-primary-content);
  background: var(--color-primary);
}

.manual-banner {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  align-items: center;
  padding: 0.32rem 0.55rem;
  font-size: 0.68rem;
  color: var(--color-base-content);
  background: color-mix(in oklab, var(--color-info) 8%, var(--color-base-100));
  border: 1px dashed var(--color-base-300);
  border-radius: 0.3rem;
}

.manual-banner.is-dirty {
  border-color: var(--color-warning);
  background: color-mix(in oklab, var(--color-warning) 9%, var(--color-base-100));
}

.manual-banner.is-auto {
  border-style: solid;
  opacity: 0.85;
}

.manual-banner .btn {
  margin-left: auto;
}

.hidden-input {
  display: none;
}

.rl-alert {
  padding: 0.4rem 0.6rem;
  font-size: 0.7rem;
  border-radius: 0.3rem;
}

.rl-grid {
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr) 330px;
  gap: 0.6rem;
  align-items: start;
}

.rl-left,
.rl-right,
.rl-main {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.rl-card {
  padding: 0.55rem 0.6rem;
  background: color-mix(in oklab, var(--color-base-100) 82%, transparent);
  border: 1px solid var(--color-base-300);
  border-radius: 0.35rem;
}

.rl-card-title {
  margin: 0 0 0.35rem;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.rl-details > summary {
  cursor: pointer;
  list-style: none;
}

.rl-details > summary::-webkit-details-marker {
  display: none;
}

.stage-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.22rem;
}

.rl-hint {
  margin: 0.4rem 0 0;
  font-size: 0.64rem;
  line-height: 1.45;
  color: var(--color-base-content);
  opacity: 0.6;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.3rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  min-width: 0;
  font-size: 0.62rem;
  color: var(--color-base-content);
  opacity: 0.8;
}

.field input,
.field select {
  width: 100%;
}

.field-wide {
  margin-top: 0.35rem;
}

.checkbox-field {
  flex-direction: row;
  gap: 0.25rem;
  align-items: center;
  margin-top: 0.9rem;
}

.rl-canvas-wrap {
  height: auto;
  min-height: 0;
}

.rl-status {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  align-items: center;
  padding: 0.28rem 0.45rem;
  font-family: var(--font-mono);
  font-size: 0.62rem;
  color: var(--color-base-content);
  background: var(--color-base-200);
  border: 1px solid var(--color-base-300);
  border-top: 0;
  border-radius: 0 0 0.35rem 0.35rem;
  opacity: 0.75;
}

.rl-change {
  margin-left: auto;
  color: var(--color-primary);
}

.rl-cursor {
  min-width: 5.5rem;
  text-align: right;
  opacity: 0.6;
}

.vertex-head,
.vertex-row {
  display: grid;
  grid-template-columns: 2.1rem minmax(0, 1fr) minmax(0, 1fr) 2rem;
  gap: 0.2rem;
  align-items: center;
}

.vertex-head {
  margin-bottom: 0.2rem;
  font-size: 0.58rem;
  color: var(--color-base-content);
  opacity: 0.55;
}

.vertex-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.vertex-name {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  opacity: 0.7;
}

.vertex-row .btn {
  padding: 0 0.2rem;
}

.edge-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.6rem;
  margin-top: 0.35rem;
  font-size: 0.62rem;
  color: var(--color-base-content);
  opacity: 0.7;
}

.selection-head {
  display: flex;
  gap: 0.4rem;
  align-items: center;
  margin-bottom: 0.35rem;
  font-size: 0.76rem;
}

.selection-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.45rem;
}

.rl-toast {
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  z-index: 40;
  max-width: 22rem;
  padding: 0.45rem 0.6rem;
  font-size: 0.7rem;
  color: var(--color-neutral-content);
  background: var(--color-neutral);
  border-radius: 0.3rem;
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.18);
}

@media (max-width: 1250px) {
  .rl-grid {
    grid-template-columns: 210px minmax(0, 1fr) 300px;
  }
}

@media (max-width: 1050px) {
  .rl-grid {
    grid-template-columns: 1fr;
  }

  .rl-canvas-wrap {
    height: 620px;
  }
}
</style>
