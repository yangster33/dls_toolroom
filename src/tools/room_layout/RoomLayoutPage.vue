<template>
  <div class="room-layout-page">
    <header class="rl-head">
      <div>
        <p class="rl-eyebrow">ROOM LAYOUT / INTERACTIVE</p>
        <h1 class="rl-title">{{ toolConfig?.name || '机房平面图生成' }}</h1>
        <p class="rl-subtitle">
          {{
            roomOnly
              ? '第 1 步：画房间轮廓（可 1~2 层），加柱/禁布、楼梯与门/窗/外墙洞；后续步骤按验收逐步开放。'
              : '开发预览：房间 → 配套 → 机柜 → 走线架 → 线缆；只显示已实现步骤。'
          }}
        </p>
      </div>
      <div class="rl-actions">
        <div v-if="showDownstream" class="mode-switch" role="group" aria-label="生成模式">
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
        <button
          v-if="showDownstream && mode === 'manual'"
          class="btn btn-xs btn-primary"
          type="button"
          @click="generateAll"
        >
          生成全部
        </button>
        <button
          class="btn btn-xs"
          type="button"
          :disabled="!canUndo"
          :title="canUndo ? `撤销：${undoLabel}（Ctrl+Z）` : '没有可撤销的操作'"
          @click="doUndo"
        >
          撤销{{ canUndo ? `：${undoLabel}` : '' }}
        </button>
        <button
          class="btn btn-xs"
          type="button"
          :disabled="!canRedo"
          :title="canRedo ? `重做：${redoLabel}（Ctrl+Shift+Z）` : '没有可重做的操作'"
          @click="doRedo"
        >
          重做{{ canRedo ? `：${redoLabel}` : '' }}
        </button>
        <button v-if="showDownstream" class="btn btn-xs" type="button" @click="optimize">
          优化未锁定
        </button>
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
      <span
        >方案示意，需工程师按项目规范复核；默认规则为 GB 50174 / GB 51194 / GB 50311 常用值。</span
      >
    </div>

    <div
      v-if="showDownstream && mode === 'manual'"
      class="manual-banner"
      :class="{ 'is-dirty': dirty }"
    >
      <span v-if="dirty">有未应用的修改；点阶段里的「生成」或「生成全部」后下游才更新。</span>
      <span v-else-if="through === 0">手动模式：先画房间，再点「生成机柜列」。</span>
      <span v-else>手动模式：已生成到「{{ generatedStageLabel }}」；继续编辑后点生成。</span>
      <button class="btn btn-xs" type="button" @click="generateAll">生成全部</button>
    </div>
    <div v-else-if="showDownstream" class="manual-banner is-auto">
      自动接力：画布编辑会立即重算下游；手工项仍锁定。
    </div>

    <div class="rl-grid">
      <aside class="rl-left">
        <section class="rl-card">
          <h2 class="rl-card-title">工作流</h2>
          <StepRail :step="activeStep" :steps="visibleSteps" :scene="scene" @update:step="goStep" />
        </section>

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

        <section class="rl-card">
          <h2 class="rl-card-title">
            {{ stepLabel }} · 操作
            <span class="current-tool">当前工具：{{ activeToolLabel }}</span>
          </h2>
          <div class="stage-actions">
            <button
              v-if="showDownstream && mode === 'manual' && stage !== 'room'"
              class="btn btn-xs btn-primary"
              type="button"
              @click="generateStage"
            >
              生成本步
            </button>
            <button
              v-if="showDownstream && mode === 'manual'"
              class="btn btn-xs stage-generate"
              :class="{ 'btn-primary': stage === 'room' }"
              type="button"
              @click="generateNext"
            >
              {{ nextActionLabel }}
            </button>
            <template v-if="activeStep === 'room'">
              <div
                v-for="group in roomActionGroups"
                :key="`act-${group.key}`"
                class="action-group"
              >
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
            <template v-else-if="stage === 'rows'">
              <button class="btn btn-xs" type="button" @click="autoRows">自动布列</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-row'">加一行</button>
              <button class="btn btn-xs" type="button" @click="freezeStage">固化行带</button>
              <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">
                清空手工行带
              </button>
            </template>
            <template v-else-if="stage === 'cabinets'">
              <button class="btn btn-xs" type="button" @click="tool = 'place-cabinet'">
                放机柜
              </button>
              <button
                class="btn btn-xs"
                type="button"
                :disabled="!selection"
                @click="promoteSelection"
              >
                固定选中
              </button>
              <button class="btn btn-xs" type="button" @click="freezeStage">固化机柜</button>
              <button class="btn btn-xs btn-ghost" type="button" @click="clearStageManual">
                清空手工柜
              </button>
            </template>
            <template v-else-if="stage === 'support'">
              <button class="btn btn-xs" type="button" @click="tool = 'place-power'">加电源</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-battery'">
                加电池
              </button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-ac'">加空调</button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-feeder'">
                加馈线窗
              </button>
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
              <button class="btn btn-xs btn-primary" type="button" @click="optimize">
                优化未锁定
              </button>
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

        <section
          v-if="activeStep === 'room' && activePlacement && activePlaceKind"
          class="rl-card place-panel"
        >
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
          <p class="rl-hint">
            改一次就记住；矩形类可直接在画布上拖出尺寸，单击则用这里的预置尺寸。
          </p>
          <button class="btn btn-xs" type="button" @click="resetActivePlacement">恢复默认</button>
        </section>

        <section v-if="showDownstream" class="rl-card">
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

        <details v-if="showDownstream" class="rl-card rl-details">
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

        <details v-if="showDownstream" class="rl-card rl-details">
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
              <select
                class="select select-bordered select-xs"
                :value="doc.auto.powerSide"
                @change="onAutoSide('powerSide', $event)"
              >
                <option value="auto">自动</option>
                <option value="left">左</option>
                <option value="right">右</option>
              </select>
            </label>
            <label class="field">
              <span>电池侧</span>
              <select
                class="select select-bordered select-xs"
                :value="doc.auto.batterySide"
                @change="onAutoSide('batterySide', $event)"
              >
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
            :show-rows="showDownstream"
            :show-equipment="showDownstream"
            :show-trays="showDownstream && show.trays"
            :show-cables="showDownstream && show.cables"
            :show-dimensions="show.dimensions"
            :stale="mode === 'manual' && dirty"
            @select="selection = $event"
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
              <button class="north-panel-close" type="button" @click="northPanelOpen = false">
                ×
              </button>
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

      <aside class="rl-right">
        <div class="rl-right-inner">
          <section class="rl-card selection-card">
          <h2 class="rl-card-title">选中项</h2>
          <template v-if="selectedEntity">
            <div class="selection-head">
              <strong>{{ selectedEntityLabel }}</strong>
              <span class="badge badge-xs">{{ selectedEntityTypeLabel }}</span>
            </div>

            <template v-if="selectedEntity.type === 'edge'">
              <div class="field-grid">
                <label class="field">
                  <span>长度 mm</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    min="100"
                    step="50"
                    :value="Math.round(selectedEntity.length)"
                    @change="updateEdgeLength"
                  />
                </label>
                <label class="field">
                  <span>方向 °</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    step="5"
                    :value="selectedEntity.angle.toFixed(1)"
                    @change="updateEdgeAngle"
                  />
                </label>
                <label class="field">
                  <span>墙厚 mm（整层）</span>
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
              <div class="selection-actions">
                <button class="btn btn-xs" type="button" @click="insertVertexOnSelectedEdge">
                  中点插顶点
                </button>
                <button class="btn btn-xs btn-ghost" type="button" @click="deleteSelectedEdge">
                  删这条边
                </button>
              </div>
              <p class="rl-hint">
                改长度/方向时终点沿边移动，相邻边跟着伸缩；在画布上拖动这条边则是整体平移、相邻边角度不变。墙厚是整层属性。
              </p>
            </template>

            <template v-else-if="selectedEntity.type === 'vertex'">
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.point.x"
                    @change="updateVertex(selectedEntity.index, 'x', $event)"
                  />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.point.y"
                    @change="updateVertex(selectedEntity.index, 'y', $event)"
                  />
                </label>
                <template v-if="selectedVertexInfo">
                  <label class="field">
                    <span>内角 °</span>
                    <input
                      class="input input-bordered input-xs"
                      type="text"
                      :value="selectedVertexInfo.angle.toFixed(1)"
                      readonly
                    />
                  </label>
                  <label class="field">
                    <span>邻边 mm</span>
                    <input
                      class="input input-bordered input-xs"
                      type="text"
                      :value="`${Math.round(selectedVertexInfo.prevLength)} / ${Math.round(selectedVertexInfo.nextLength)}`"
                      readonly
                    />
                  </label>
                </template>
              </div>
              <div class="selection-actions">
                <button
                  class="btn btn-xs btn-ghost"
                  type="button"
                  @click="deleteVertex(selectedEntity.index)"
                >
                  删这个顶点
                </button>
              </div>
            </template>

            <template v-else-if="showDownstream && selectedEntity.type === 'row'">
              <label class="field">
                <span>标签</span>
                <input
                  class="input input-bordered input-xs"
                  :value="selectedEntity.item.label"
                  @change="updateSelectedLabel"
                />
              </label>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.x"
                    @change="updateSelectedNumber('x', $event)"
                  />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.y"
                    @change="updateSelectedNumber('y', $event)"
                  />
                </label>
                <label class="field">
                  <span>长度</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.length"
                    @change="updateSelectedNumber('length', $event)"
                  />
                </label>
                <label class="field">
                  <span>角度°</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    step="15"
                    :value="selectedEntity.item.angle ?? 0"
                    @change="updateSelectedAngle"
                  />
                </label>
              </div>
            </template>

            <template v-else-if="showDownstream && selectedEntity.type === 'equipment'">
              <label class="field">
                <span>标签</span>
                <input
                  class="input input-bordered input-xs"
                  :value="selectedEntity.item.label"
                  @change="updateSelectedLabel"
                />
              </label>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.x"
                    @change="updateSelectedNumber('x', $event)"
                  />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.y"
                    @change="updateSelectedNumber('y', $event)"
                  />
                </label>
                <label class="field">
                  <span>宽</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.w"
                    @change="updateSelectedNumber('w', $event)"
                  />
                </label>
                <label class="field">
                  <span>深</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.h"
                    @change="updateSelectedNumber('h', $event)"
                  />
                </label>
                <label class="field">
                  <span>角度°</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    step="15"
                    :value="selectedEntity.item.rotation"
                    @change="updateSelectedAngle"
                  />
                </label>
              </div>
              <p class="rl-hint">
                {{ selectedEntity.item.origin === 'manual' ? '手工/已固定' : '自动生成' }}
                <span v-if="selectedEntity.item.rowId"> · {{ selectedEntity.item.rowId }}</span>
              </p>
            </template>

            <template v-else-if="selectedEntity.type === 'stair'">
              <div class="field-grid">
                <label class="field">
                  <span>起层</span>
                  <select
                    class="select select-bordered select-xs"
                    :value="selectedEntity.item.fromLevelId"
                    @change="updateStairLevel('fromLevelId', $event)"
                  >
                    <option v-for="level in doc.levels" :key="`from-${level.id}`" :value="level.id">
                      {{ level.name }}
                    </option>
                  </select>
                </label>
                <label class="field">
                  <span>到层</span>
                  <select
                    class="select select-bordered select-xs"
                    :value="selectedEntity.item.toLevelId"
                    @change="updateStairLevel('toLevelId', $event)"
                  >
                    <option v-for="level in doc.levels" :key="`to-${level.id}`" :value="level.id">
                      {{ level.name }}
                    </option>
                  </select>
                </label>
                <label class="field">
                  <span>方向</span>
                  <select
                    class="select select-bordered select-xs"
                    :value="selectedEntity.item.direction"
                    @change="updateStairDirection"
                  >
                    <option value="up">上行</option>
                    <option value="down">下行</option>
                    <option value="both">双向</option>
                  </select>
                </label>
                <label class="field">
                  <span>梯宽 mm</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    min="100"
                    step="50"
                    :value="selectedEntity.item.width"
                    @change="updateStairNumber('width', $event)"
                  />
                </label>
              </div>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.x"
                    @change="updateStairNumber('x', $event)"
                  />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.y"
                    @change="updateStairNumber('y', $event)"
                  />
                </label>
                <label class="field">
                  <span>宽</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.w"
                    @change="updateStairNumber('w', $event)"
                  />
                </label>
                <label class="field">
                  <span>深</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.h"
                    @change="updateStairNumber('h', $event)"
                  />
                </label>
              </div>
              <p class="rl-hint">楼梯首版只做矩形符号；踏步、扶手、洞口后补。</p>
            </template>

            <template v-else-if="selectedEntity.type === 'opening'">
              <label class="field">
                <span>类型</span>
                <select
                  class="select select-bordered select-xs"
                  :value="selectedEntity.item.openingKind"
                  @change="updateOpeningKind"
                >
                  <optgroup
                    v-for="group in OPENING_KIND_GROUPS"
                    :key="`ok-${group.label}`"
                    :label="group.label"
                  >
                    <option v-for="kind in group.kinds" :key="kind" :value="kind">
                      {{ OPENING_LABELS[kind] }}
                    </option>
                  </optgroup>
                </select>
              </label>
              <div v-if="selectedOpeningSwing" class="field-grid">
                <label class="field">
                  <span>合页侧</span>
                  <select
                    class="select select-bordered select-xs"
                    :value="selectedEntity.item.swing ?? 'left'"
                    @change="updateOpeningSwing"
                  >
                    <option value="left">左</option>
                    <option value="right">右</option>
                  </select>
                </label>
                <label class="field">
                  <span>开向</span>
                  <select
                    class="select select-bordered select-xs"
                    :value="selectedEntity.item.side ?? 'in'"
                    @change="updateOpeningSide"
                  >
                    <option value="in">朝内</option>
                    <option value="out">朝外</option>
                  </select>
                </label>
              </div>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.point.x"
                    @change="updateOpeningNumber('x', $event)"
                  />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.point.y"
                    @change="updateOpeningNumber('y', $event)"
                  />
                </label>
                <label class="field">
                  <span>洞宽 mm</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    min="100"
                    step="50"
                    :value="selectedEntity.item.width"
                    @change="updateOpeningNumber('width', $event)"
                  />
                </label>
                <label class="field">
                  <span>角度°</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    step="15"
                    :value="selectedEntity.item.angle"
                    @change="updateOpeningNumber('angle', $event)"
                  />
                </label>
              </div>
              <button class="btn btn-xs" type="button" @click="snapOpeningToWall">贴墙</button>
            </template>

            <template v-else-if="selectedEntity.type === 'guide'">
              <p class="rl-hint">
                辅助线：{{ selectedEntity.item.label }}，只作吸附目标；可删除，不参与导出图元统计。
              </p>
            </template>

            <template
              v-else-if="selectedEntity.type === 'column' || selectedEntity.type === 'keepout'"
            >
              <label class="field">
                <span>标签</span>
                <input
                  class="input input-bordered input-xs"
                  :value="selectedEntity.item.label"
                  @change="updateSelectedLabel"
                />
              </label>
              <div class="field-grid">
                <label class="field">
                  <span>X</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.x"
                    @change="updateSelectedNumber('x', $event)"
                  />
                </label>
                <label class="field">
                  <span>Y</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.y"
                    @change="updateSelectedNumber('y', $event)"
                  />
                </label>
                <label class="field">
                  <span>宽</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.w"
                    @change="updateSelectedNumber('w', $event)"
                  />
                </label>
                <label class="field">
                  <span>深</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :value="selectedEntity.item.rect.h"
                    @change="updateSelectedNumber('h', $event)"
                  />
                </label>
              </div>
            </template>

            <template v-else-if="showDownstream && selectedEntity.type === 'tray'">
              <p class="rl-hint">
                走线架：{{ selectedEntity.item.role === 'main' ? '主干' : '分支' }} ·
                {{ selectedEntity.item.points.length }} 个点
              </p>
              <label class="field">
                <span>宽度</span>
                <input
                  class="input input-bordered input-xs"
                  type="number"
                  min="50"
                  :value="selectedEntity.item.width"
                  @change="updateSelectedTrayWidth($event)"
                />
              </label>
            </template>

            <div
              v-if="selectedEntity.type !== 'edge' && selectedEntity.type !== 'vertex'"
              class="selection-actions"
            >
              <template
                v-if="
                  selectedEntity.type !== 'stair' &&
                  selectedEntity.type !== 'opening' &&
                  selectedEntity.type !== 'guide'
                "
              >
                <button class="btn btn-xs" type="button" @click="promoteSelection">固定</button>
                <button class="btn btn-xs" type="button" @click="unlockSelection">取消固定</button>
              </template>
              <button class="btn btn-xs btn-error" type="button" @click="deleteSelection">
                删除
              </button>
            </div>
          </template>
          <p v-else class="rl-hint">
            {{
              roomOnly
                ? '单击柱/禁布查看属性；拖顶点可修改房间轮廓。'
                : '在画布上单击设备、行带或走线架查看属性；拖顶点可修改房间轮廓。'
            }}
          </p>
        </section>

        <details class="rl-card rl-details" open>
          <summary class="rl-card-title">房间顶点 / 边长</summary>
          <div class="vertex-head"><span>点</span><span>X</span><span>Y</span><span></span></div>
          <div class="vertex-list">
            <div
              v-for="(point, index) in activeLevel.outline"
              :key="`v-${index}`"
              class="vertex-row"
              :class="{
                'is-selected': selectedEntity?.type === 'vertex' && selectedEntity.index === index,
              }"
              @click="selection = encodeVertex(index)"
            >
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
              <button class="btn btn-xs btn-ghost" type="button" @click="deleteVertex(index)">
                删
              </button>
            </div>
          </div>
          <div class="edge-list">
            <span
              v-for="edge in roomEdges"
              :key="edge.key"
              :class="{
                'is-selected': selectedEntity?.type === 'edge' && selectedEntity.index === edge.index,
              }"
              @click="selection = encodeEdge(edge.index)"
            >
              {{ edge.label }} <strong>{{ edge.length }}</strong>
            </span>
          </div>
          <button class="btn btn-xs" type="button" @click="addVertex">加顶点</button>
        </details>


        <section v-if="activeStep === 'room'" class="rl-card step-finish">
          <h2 class="rl-card-title">本步自检 · 第 1 步</h2>
          <p
            v-if="roomFinish.blockers.length === 0 && roomFinish.warnings.length === 0"
            class="rl-hint"
          >
            几何成立：轮廓有效、楼梯端点正确、门窗已贴墙。
          </p>
          <ul v-else class="finish-list">
            <li
              v-for="issue in roomFinish.blockers"
              :key="issue.id"
              class="finish-item is-blocker"
            >
              阻断：{{ issue.message }}
            </li>
            <li
              v-for="issue in roomFinish.warnings"
              :key="issue.id"
              class="finish-item is-warning"
            >
              注意：{{ issue.message }}
            </li>
          </ul>
          <p class="rl-hint">
            「完成本步」按钮暂不接入：第 1 步只开放自己，等第 2 步配套落地后再接解锁。
          </p>
        </section>

        <section class="rl-card">
          <h2 class="rl-card-title">校核 / 问题</h2>
          <CheckPanel :checks="visibleChecks" :issues="visibleIssues" @locate="locate" />
        </section>
      </div>
      </aside>
    </div>

    <div v-if="toast" class="rl-toast">{{ toast }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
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
import {
  activeLevel as activeLevelOf,
  createLevel as createLevelForDoc,
  levelArea,
  levelHoles,
  nearestWallEdge,
  OPENING_KIND_GROUPS,
  OPENING_LABELS,
  SWING_OPENING_KINDS,
  normalizeOpeningKind,
  setLevelOutline,
  stairTargetLevel,
} from './model/levels'
import { cutRing, mergeWithRing } from './model/polygons'
import type { FinishResult } from './model/finish'
import type {
  ColumnItem,
  EquipmentItem,
  GuideItem,
  KeepoutItem,
  LayoutDoc,
  LayoutItem,
  OpeningItem,
  OpeningKind,
  RowItem,
  SceneEquipment,
  SceneRow,
  SceneStair,
  SceneTray,
  StairDirection,
  StageKey,
  TrayItem,
  ToolMode,
} from './model/types'
import type { LayoutRules, Point, Rect } from './types'
import {
  availableSteps,
  hasAllStepsFlag,
  stageOfStep,
  stepOfStage,
  stepSpec,
  type StepKey,
  type StepSpec,
} from './model/steps'
import RoomCanvas from './canvas/RoomCanvas.vue'
import StepRail from './ui/StepRail.vue'
import CanvasToolbar from './ui/CanvasToolbar.vue'
import CheckPanel from './ui/CheckPanel.vue'
import { actionToolsFor, toolSpecOf } from './ui/toolSpecs'
import {
  PLACE_KIND_LABELS,
  usePlacementPrefs,
  type PlaceKind,
  type PlacementSize,
} from './ui/usePlacementPrefs'
import { useViewPrefs } from './ui/useViewPrefs'
import {
  decodeSelection,
  encodeEdge,
  encodeVertex,
  isPartSelection,
  isPartSelectionInRange,
} from './model/selection'

const toolConfig = getToolById('room_layout')
const EMPTY_FINISH: FinishResult = { blockers: [], warnings: [] }
const {
  doc,
  scene,
  mode,
  through,
  dirty,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  historyVersion,
  changedIds,
  lastChange,
  commit,
  update,
  undo,
  redo,
  reset,
  generateTo,
  generateAll,
  setActiveLevel,
  setMode,
  importDoc,
  exportDoc,
} = useRoomLayoutDoc()

const {
  placeKindOf,
  placementFor,
  setField: setPlaceField,
  reset: resetPlacementFor,
} = usePlacementPrefs()

/** 吸附网格步长（mm）：与缩放解耦，存本地 */
const { snapGrid } = useViewPrefs()

const stage = ref<StageKey>('room')
const activeStep = ref<StepKey>('room')
const allSteps = hasAllStepsFlag()
const roomOnly = computed(() => !allSteps)
const showDownstream = computed(() => !roomOnly.value)
const visibleSteps = computed<StepSpec[]>(() => (allSteps ? availableSteps() : [stepSpec('room')]))
const stepLabel = computed(() => stepSpec(activeStep.value).label)
const activeLevel = computed(() => activeLevelOf(doc.value, doc.value.activeLevelId))
const activeLevelId = computed(() => activeLevel.value.id)
const activeOpenings = computed(() =>
  doc.value.openings.filter((opening) => opening.levelId === activeLevelId.value),
)
const roomFinish = computed(() => stepSpec('room').finish?.(doc.value) ?? EMPTY_FINISH)
/** 模式类工具（选择/手型/尺子/量角器）任何步骤都可用 */
const MODE_TOOL_KEYS: ToolMode[] = ['select', 'pan', 'measure', 'measure-angle']
const allowedTools = computed<ToolMode[] | undefined>(() => {
  if (!roomOnly.value) return undefined
  const base = stepSpec('room').tools
  return [...MODE_TOOL_KEYS, ...base.filter((key) => !MODE_TOOL_KEYS.includes(key))]
})
const tool = ref<ToolMode>('select')
const selection = ref<string | null>(null)
const cursorWorld = ref<Point | null>(null)
const show = reactive({
  grid: true,
  labels: true,
  trays: true,
  cables: true,
  dimensions: true,
  angles: false,
  guides: true,
})
const snapEnabled = ref(true)
/** 正交绘制：默认关；开着时按住 Shift 临时自由角度。 */
const orthoEnabled = ref(false)
const canvasRef = ref<{ fit: () => void; zoomBy: (factor: number) => void } | null>(null)
/** 画布内容是否越出视口（只在状态栏提示，不自动跟随） */
const contentOverflow = ref(false)
/** 指北针角度调节面板 */
const northPanelOpen = ref(false)
/**
 * 右栏与左栏同构：普通流 + 内部卡片顺序排布，随页面一起滚动。
 * （曾尝试 fixed 固定，会和左栏、图签打架；按反馈回到与左栏一致。）
 */
/* 预览跟随：页面正常滚动，滚过网格顶部后把预览固定到头部下方（占位不塌陷） */
const fileInput = ref<HTMLInputElement | null>(null)
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null
/** 空格临时手型：记住按下前的工具。 */
const spacePrevTool = ref<ToolMode | null>(null)

const roomActionTools = computed(() => actionToolsFor(stepSpec('room').tools))

/** 房间操作按 toolSpecs 的 group 归类，避免十来颗按钮平铺成一片 */
const ACTION_GROUP_LABELS: Record<string, string> = {
  room: '轮廓 / 辅助',
  structure: '构件',
  opening: '门窗',
}
const roomActionGroups = computed(() => {
  const groups: Array<{ key: string; label: string; tools: typeof roomActionTools.value }> = []
  for (const spec of roomActionTools.value) {
    const key = spec.group
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.tools.push(spec)
    else groups.push({ key, label: ACTION_GROUP_LABELS[key] ?? key, tools: [spec] })
  }
  return groups
})
const activeToolLabel = computed(() => toolSpecOf(tool.value).label)
const activeToolHint = computed(() => toolSpecOf(tool.value).hint)
const activePlaceKind = computed<PlaceKind | null>(() => placeKindOf(tool.value))
const activePlacement = computed<PlacementSize | null>(() => placementFor(tool.value))
const placeKindLabel = computed(() =>
  activePlaceKind.value ? PLACE_KIND_LABELS[activePlaceKind.value] : '',
)
const isOpeningPlaceKind = computed(
  () =>
    activePlaceKind.value === 'door' ||
    activePlaceKind.value === 'window' ||
    activePlaceKind.value === 'feeder-window',
)

const STAGE_LABELS: Record<StageKey, string> = {
  room: '房间轮廓',
  rows: '机柜列',
  cabinets: '机柜',
  support: '配套设备',
  trays: '走线架',
  cables: '线缆 / 校核',
}

const visibleChecks = computed(() =>
  roomOnly.value
    ? scene.value.checks.filter((check) => check.key === 'room-area')
    : scene.value.checks,
)
const visibleIssues = computed(() =>
  roomOnly.value
    ? scene.value.issues.filter((issue) => issue.stage === 'room')
    : scene.value.issues,
)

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
  const outline = activeLevel.value.outline
  return outline.map((point, index) => {
    const next = outline[(index + 1) % outline.length]!
    const length = Math.hypot(next.x - point.x, next.y - point.y)
    return {
      index,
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
  | { type: 'stair'; item: SceneStair }
  | { type: 'opening'; item: OpeningItem }
  | { type: 'guide'; item: GuideItem }
  | { type: 'column'; item: ColumnItem }
  | { type: 'keepout'; item: KeepoutItem }
  | { type: 'edge'; index: number; length: number; angle: number }
  | { type: 'vertex'; index: number; point: Point }

const selectedEntity = computed<SelectedEntity | null>(() => {
  const id = selection.value
  if (!id) return null
  const part = decodeSelection(id)
  if (part) {
    const outline = activeLevel.value.outline
    if (part.kind === 'vertex') {
      const point = outline[part.index]
      return point ? { type: 'vertex', index: part.index, point } : null
    }
    const start = outline[part.index]
    const end = outline[(part.index + 1) % outline.length]
    if (!start || !end) return null
    const length = Math.hypot(end.x - start.x, end.y - start.y)
    const angle = ((Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI + 360) % 360
    return { type: 'edge', index: part.index, length, angle }
  }
  const equipment = scene.value.equipment.find((item) => item.id === id)
  if (equipment) return { type: 'equipment', item: equipment }
  const row = scene.value.rows.find((item) => item.id === id)
  if (row) return { type: 'row', item: row }
  const tray = scene.value.trays.find((item) => item.id === id)
  if (tray) return { type: 'tray', item: tray }
  const stair = scene.value.stairs.find((item) => item.id === id)
  if (stair) return { type: 'stair', item: stair }
  const opening = doc.value.openings.find((item) => item.id === id)
  if (opening) return { type: 'opening', item: opening }
  const guide = (doc.value.guides ?? []).find((item) => item.id === id)
  if (guide) return { type: 'guide', item: guide }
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

const outlineVertexCount = computed(() => activeLevel.value.outline.length)

/** 选中的门窗类型是否带开启弧（单开/双开/平开），决定是否显示合页与开向控件 */
const selectedOpeningSwing = computed(() => {
  const entity = selectedEntity.value
  if (!entity || entity.type !== 'opening') return false
  return SWING_OPENING_KINDS.includes(entity.item.openingKind)
})

const selectedEntityLabel = computed(() => {
  const entity = selectedEntity.value
  if (!entity) return ''
  if (entity.type === 'vertex') return `P${entity.index + 1}`
  if (entity.type === 'edge') {
    return `P${entity.index + 1}→P${((entity.index + 1) % outlineVertexCount.value) + 1}`
  }
  if (entity.type === 'row') return `${entity.item.label} 列`
  if (entity.type === 'tray') return entity.item.role === 'main' ? '主干走线架' : '分支走线架'
  return entity.item.label
})

const selectedEntityTypeLabel = computed(() => {
  const entity = selectedEntity.value
  if (!entity) return ''
  if (entity.type === 'vertex') return '墙顶点'
  if (entity.type === 'edge') return '墙边'
  if (entity.type === 'equipment') {
    return (
      {
        cabinet: '机柜',
        power: '电源',
        battery: '电池',
        ac: '空调',
        feeder: '馈线窗',
        column: '柱',
      }[entity.item.kind] ?? entity.item.kind
    )
  }
  if (entity.type === 'opening') return OPENING_LABELS[entity.item.openingKind]
  return { row: '行带', tray: '走线架', stair: '楼梯', guide: '辅助线', column: '柱', keepout: '禁布' }[
    entity.type
  ]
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
    'draw-room-merge': 'room',
    'draw-room-cut': 'room',
    'draw-guide': 'room',
    'place-row': 'rows',
    'place-cabinet': 'cabinets',
    'place-power': 'support',
    'place-battery': 'support',
    'place-ac': 'support',
    'place-feeder': 'support',
    'place-column': 'room',
    'place-keepout': 'room',
    'place-stair': 'room',
    'place-door': 'room',
    'place-window': 'room',
    'place-feeder-window': 'room',
    'draw-tray': 'trays',
  }
  const next = map[value]
  if (next) {
    stage.value = next
    const nextStep = stepOfStage(next)
    if (nextStep !== activeStep.value) activeStep.value = nextStep
  }
})

watch(
  scene,
  (value) => {
    const id = selection.value
    if (!id) return
    if (isPartSelection(id)) {
      if (!isPartSelectionInRange(id, activeLevel.value.outline.length)) selection.value = null
      return
    }
    const exists =
      value.equipment.some((item) => item.id === id) ||
      value.rows.some((item) => item.id === id) ||
      value.trays.some((item) => item.id === id) ||
      doc.value.stairs.some((item) => item.id === id) ||
      doc.value.openings.some((item) => item.id === id) ||
      (doc.value.guides ?? []).some((item) => item.id === id) ||
      doc.value.items.some((item) => item.id === id)
    if (!exists) selection.value = null
  },
  { deep: false },
)

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
  window.removeEventListener('keydown', onGlobalKeyDown)
  window.removeEventListener('keyup', onGlobalKeyUp)
})

watch(historyVersion, () => {
  selection.value = null
})

function isTypingTarget(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null
  if (!target) return false
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return true
  if (target.isContentEditable) return true
  return target.closest('button, a, [role="button"]') !== null
}

function onGlobalKeyDown(event: KeyboardEvent): void {
  if (isTypingTarget(event)) return
  const mod = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()
  if (mod && key === 'z') {
    event.preventDefault()
    if (event.shiftKey) doRedo()
    else doUndo()
    return
  }
  if (mod && key === 'y') {
    event.preventDefault()
    doRedo()
    return
  }
  if (!mod && !event.altKey && key === 'f') {
    event.preventDefault()
    canvasRef.value?.fit()
    return
  }
  if (event.code === 'Space' && !event.repeat && spacePrevTool.value === null && tool.value !== 'pan') {
    spacePrevTool.value = tool.value
    tool.value = 'pan'
    event.preventDefault()
  }
}

function onGlobalKeyUp(event: KeyboardEvent): void {
  if (event.code !== 'Space') return
  if (spacePrevTool.value === null) return
  tool.value = spacePrevTool.value
  spacePrevTool.value = null
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeyDown)
  window.addEventListener('keyup', onGlobalKeyUp)

})

function doUndo(): void {
  if (!canUndo.value) return
  undo()
  selection.value = null
}

function doRedo(): void {
  if (!canRedo.value) return
  redo()
  selection.value = null
}

function onPlaceNumber(field: keyof PlacementSize, event: Event): void {
  const kind = activePlaceKind.value
  if (!kind) return
  setPlaceField(kind, field, eventNumber(event))
}

function resetActivePlacement(): void {
  resetPlacementFor(tool.value)
  notify(`已恢复「${activeToolLabel.value}」的默认尺寸`)
}

function notify(message: string): void {
  toast.value = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 2200)
}

function goStep(next: StepKey): void {
  activeStep.value = next
  stage.value = stageOfStep(next)
  tool.value = 'select'
  selection.value = null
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
    patchActiveOutline(draft, (outline) => {
      outline.splice(0, outline.length, { x: 0, y: 0 }, { x: 12000, y: 0 }, { x: 12000, y: 8000 }, { x: 0, y: 8000 })
    })
  }, '矩形预设')
  notify(`已把${activeLevel.value.name}恢复为 12×8 m 矩形，柱/禁布保留`)
}

/** 在草稿上改当前层（或指定层）轮廓，并同步 room.outline 别名。 */
function patchActiveOutline(
  draft: LayoutDoc,
  mutate: (outline: Point[]) => void,
  levelId = draft.activeLevelId,
): void {
  const level = draft.levels.find((item) => item.id === levelId) ?? draft.levels[0]!
  const outline = level.outline.map((point) => ({ ...point }))
  mutate(outline)
  setLevelOutline(draft, outline, level.id)
}

function switchLevel(id: string): void {
  if (doc.value.activeLevelId === id) return
  setActiveLevel(id)
  selection.value = null
  tool.value = 'select'
  const next = doc.value.levels.find((level) => level.id === id)
  notify(`已切到「${next?.name ?? id}」（切楼层不进撤销栈）`)
}

function addLevel(): void {
  if (doc.value.levels.length >= 2) {
    notify('首版最多 2 层')
    return
  }
  let created = ''
  update((draft) => {
    const level = createLevelForDoc(draft)
    draft.levels.push(level)
    draft.activeLevelId = level.id
    created = level.name
  }, '加层')
  selection.value = null
  notify(`已新增「${created}」，默认复制 1F 轮廓`)
}

function copyLevelOutline(): void {
  const first = doc.value.levels[0]
  if (!first) return
  update((draft) => {
    const level = draft.levels.find((item) => item.id === draft.activeLevelId) ?? draft.levels[0]!
    setLevelOutline(draft, first.outline, level.id)
  }, '复制轮廓')
  notify(`已把 ${first.name} 轮廓复制到${activeLevel.value.name}`)
}

function onLevelName(event: Event): void {
  const name = eventText(event).trim()
  if (!name) return
  update((draft) => {
    const level = draft.levels.find((item) => item.id === draft.activeLevelId)
    if (level) level.name = name
  }, '改楼层名')
}

function onLevelNumber(field: 'elevation' | 'height' | 'wallThickness', event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  update((draft) => {
    const level = draft.levels.find((item) => item.id === draft.activeLevelId)
    if (!level) return
    if (field === 'elevation') level.elevation = value
    if (field === 'height') level.height = Math.max(1000, value)
    if (field === 'wallThickness') level.wallThickness = Math.max(100, value)
  }, '改楼层参数')
}

function commitOutline(points: Point[]): void {
  if (points.length < 3) return
  update((draft) => {
    setLevelOutline(draft, points)
  }, '画房间')
  tool.value = 'select'
  notify(`房间轮廓已更新：${points.length} 个顶点`)
}

function currentPolygon(): { outer: Point[]; holes: Point[][] } {
  return { outer: activeLevel.value.outline, holes: levelHoles(activeLevel.value) }
}

function applyMerge(points: Point[]): void {
  if (points.length < 3) return
  const result = mergeWithRing(currentPolygon(), points)
  if (!result.ok || !result.result) {
    notify(`合并失败：${result.reason ?? '未知原因'}`)
    return
  }
  const merged = result.result
  update((draft) => {
    const level = draft.levels.find((item) => item.id === draft.activeLevelId) ?? draft.levels[0]!
    level.outline = merged.outer.map((point) => ({ ...point }))
    level.voids = merged.holes.map((hole) => hole.map((point) => ({ ...point })))
    if (level.id === draft.levels[0]!.id) {
      draft.room.outline = level.outline.map((point) => ({ ...point }))
    }
  }, '合并面')
  tool.value = 'select'
  notify(`已合并，当前 ${merged.holes.length} 个洞`)
}

function applyCut(points: Point[]): void {
  if (points.length < 3) return
  const result = cutRing(currentPolygon(), points)
  if (!result.ok || !result.result) {
    notify(`挖洞失败：${result.reason ?? '未知原因'}`)
    return
  }
  const cut = result.result
  update((draft) => {
    const level = draft.levels.find((item) => item.id === draft.activeLevelId) ?? draft.levels[0]!
    level.outline = cut.outer.map((point) => ({ ...point }))
    level.voids = cut.holes.map((hole) => hole.map((point) => ({ ...point })))
    if (level.id === draft.levels[0]!.id) {
      draft.room.outline = level.outline.map((point) => ({ ...point }))
    }
  }, '挖洞')
  tool.value = 'select'
  notify(`已挖洞，当前 ${cut.holes.length} 个洞`)
}

function addGuide(points: Point[]): void {
  if (points.length < 2) return
  const start = points[0]!
  const end = points[1]!
  if (Math.hypot(end.x - start.x, end.y - start.y) < 1) return
  const level = activeLevel.value
  const label = nextManualLabel(
    '辅助线',
    (doc.value.guides ?? []).map((guide) => guide.label),
  )
  const id = makeId('guide')
  update((draft) => {
    if (!draft.guides) draft.guides = []
    draft.guides.push({
      id,
      kind: 'guide',
      levelId: level.id,
      points: [
        { x: start.x, y: start.y },
        { x: end.x, y: end.y },
      ],
      label,
      locked: true,
    })
  }, '画辅助线')
  selection.value = id
}

function commitVertex(index: number, point: Point): void {
  update((draft) => {
    patchActiveOutline(draft, (outline) => {
      if (outline[index]) outline[index] = { x: point.x, y: point.y }
    })
  }, '拖顶点')
}

function setNorthAngleValue(value: number): void {
  if (!Number.isFinite(value)) return
  const next = ((Math.round(value * 10) / 10) % 360 + 360) % 360
  update((draft) => {
    draft.northAngle = next
  }, '转指北针')
}

function setNorthAngle(event: Event): void {
  setNorthAngleValue(eventNumber(event))
}

function nudgeNorth(delta: number): void {
  setNorthAngleValue((doc.value.northAngle ?? 0) + delta)
}

function commitEdge(payload: { index: number; outline: Point[] }): void {
  if (payload.outline.length < 3) return
  update((draft) => {
    setLevelOutline(draft, payload.outline)
  }, '拖墙边')
  notify(`已调整 P${payload.index + 1}→P${((payload.index + 1) % payload.outline.length) + 1} 墙边，相邻边自动伸缩`)
}

function insertVertex(index: number, point: Point): void {  update((draft) => {
    patchActiveOutline(draft, (outline) => {
      if (index < 0 || index >= outline.length) return
      outline.splice(index + 1, 0, { x: point.x, y: point.y })
    })
  }, '插入顶点')
  notify('已插入顶点')
}

function deleteVertex(index: number): void {
  if (activeLevel.value.outline.length <= 3) {
    notify('房间至少保留 3 个顶点')
    return
  }
  update((draft) => {
    patchActiveOutline(draft, (outline) => {
      outline.splice(index, 1)
    })
  }, '删除顶点')
  notify('已删除顶点')
}

function updateVertex(index: number, axis: 'x' | 'y', event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  update((draft) => {
    patchActiveOutline(draft, (outline) => {
      const point = outline[index]
      if (point) point[axis] = value
    })
  }, '改顶点')
}

function addVertex(): void {
  update((draft) => {
    patchActiveOutline(draft, (outline) => {
      const last = outline[outline.length - 1]
      outline.push(last ? { x: last.x + 1000, y: last.y } : { x: 0, y: 0 })
    })
  }, '加顶点')
  notify('已在末尾追加顶点；可拖动或在顶点表里改坐标')
}

function commitMove(id: string, rect: Rect): void {
  const stair = doc.value.stairs.find((item) => item.id === id)
  if (stair) {
    update((draft) => {
      const target = draft.stairs.find((item) => item.id === id)
      if (!target) return
      target.rect = {
        ...target.rect,
        x: rect.x,
        y: rect.y,
        w: Math.max(100, rect.w),
        h: Math.max(100, rect.h),
      }
    }, '移动楼梯')
    return
  }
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
  else if (placeTool === 'place-stair') placeStair(point)
}

function centeredRect(point: Point, w: number, h: number): Rect {
  return {
    x: Math.round((point.x - w / 2) / 100) * 100,
    y: Math.round((point.y - h / 2) / 100) * 100,
    w: Math.round(w),
    h: Math.round(h),
  }
}

/** 拖拽画出的矩形直接落到对应图元（旋转角为 0）。 */
function placeRect(placeTool: ToolMode, rect: Rect): void {
  const center = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
  if (placeTool === 'place-column') placeStructure('column', center, rect)
  else if (placeTool === 'place-keepout') placeStructure('keepout', center, rect)
  else if (placeTool === 'place-stair') placeStair(center, rect)
  else if (placeTool === 'place-power') placeSupport('power', center, rect)
  else if (placeTool === 'place-battery') placeSupport('battery', center, rect)
  else if (placeTool === 'place-ac') placeSupport('ac', center, rect)
  else if (placeTool === 'place-feeder') placeSupport('feeder', center, rect)
}

function placeStair(point: Point, rectOverride?: Rect): void {
  const levelId = activeLevelId.value
  const placement = placementFor('place-stair')
  const label = nextManualLabel(
    '楼梯',
    doc.value.stairs.map((stair) => stair.label),
  )
  const id = makeId('stair')
  update((draft) => {
    const level = draft.levels.find((item) => item.id === levelId) ?? draft.levels[0]!
    draft.stairs.push({
      id,
      kind: 'stair',
      levelId: level.id,
      rect: rectOverride
        ? { ...rectOverride }
        : centeredRect(point, placement?.w ?? 2400, placement?.h ?? 2400),
      fromLevelId: level.id,
      toLevelId: stairTargetLevel(draft, level.id),
      direction: 'up',
      width: placement?.width ?? 1200,
      label,
      locked: true,
    })
  }, '放楼梯')
  tool.value = 'select'
  selection.value = id
  notify(
    doc.value.levels.length < 2
      ? '楼梯已放置；只有一层时只是符号，可先加 2F'
      : '楼梯已放置，可在右侧改起止楼层',
  )
}

function roundedOpening(point: Point, angle: number): { point: Point; angle: number } {
  return {
    point: { x: Math.round(point.x), y: Math.round(point.y) },
    angle: Math.round(angle * 10) / 10,
  }
}

function placeOpening(payload: {
  kind: OpeningKind
  point: Point
  angle: number
  wallEdgeIndex: number
  width: number
}): void {
  const level = activeLevel.value
  const prefix = OPENING_LABELS[payload.kind]
  const label = nextManualLabel(
    prefix,
    doc.value.openings.map((opening) => opening.label),
  )
  const id = makeId('opening')
  const pose = roundedOpening(payload.point, payload.angle)
  update((draft) => {
    draft.openings.push({
      id,
      kind: 'opening',
      levelId: level.id,
      openingKind: payload.kind,
      point: pose.point,
      angle: pose.angle,
      width: Math.max(100, Math.round(payload.width)),
      wallEdgeIndex: payload.wallEdgeIndex,
      label,
      locked: true,
    })
  }, `放${prefix}`)
  selection.value = id
  notify(`${prefix}已贴墙放置；拖动可沿墙移动`)
}

function commitOpening(
  id: string,
  point: Point,
  angle: number,
  wallEdgeIndex: number,
): void {
  const pose = roundedOpening(point, angle)
  update((draft) => {
    const opening = draft.openings.find((item) => item.id === id)
    if (!opening) return
    opening.point = pose.point
    opening.angle = pose.angle
    opening.wallEdgeIndex = wallEdgeIndex
  }, '移动门窗')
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

function supportSize(
  kind: 'power' | 'battery' | 'ac' | 'feeder',
): { w: number; h: number; rotation: number } {
  const placement = placementFor(`place-${kind}` as ToolMode)
  if (placement) return { w: placement.w, h: placement.h, rotation: placement.rotation }
  const rules = doc.value.rules
  if (kind === 'power') return { w: rules.powerD, h: rules.powerW, rotation: 0 }
  if (kind === 'battery') return { w: rules.batteryD, h: rules.batteryW, rotation: 0 }
  if (kind === 'ac') return { w: rules.acW, h: rules.acD, rotation: 0 }
  return { w: 300, h: 300, rotation: 0 }
}

function placeSupport(
  kind: 'power' | 'battery' | 'ac' | 'feeder',
  point: Point,
  rectOverride?: Rect,
): void {
  const size = supportSize(kind)
  const { w, h } = rectOverride ?? { w: size.w, h: size.h }
  const prefix = kind === 'power' ? 'P' : kind === 'battery' ? 'B' : kind === 'ac' ? 'AC' : '馈线窗'
  const label = nextManualLabel(prefix, allLabels())
  const id = makeId(`man-${kind}`)
  const item: EquipmentItem = {
    id,
    kind,
    rect: rectOverride ?? centeredRect(point, w, h),
    label,
    rotation: rectOverride ? 0 : size.rotation,
    locked: true,
  }
  update((draft) => {
    draft.items.push(item)
  }, '放配套')
  selection.value = id
}

function placeStructure(
  kind: 'column' | 'keepout',
  point: Point,
  rectOverride?: Rect,
): void {
  const placement = placementFor(kind === 'column' ? 'place-column' : 'place-keepout')
  const w = rectOverride?.w ?? placement?.w ?? (kind === 'column' ? 400 : 1000)
  const h = rectOverride?.h ?? placement?.h ?? (kind === 'column' ? 400 : 1000)
  const label = nextManualLabel(kind === 'column' ? 'C' : '禁布', allLabels())
  const id = makeId(`man-${kind}`)
  const item: ColumnItem | KeepoutItem = {
    id,
    kind,
    rect: rectOverride ?? centeredRect(point, w, h),
    label,
    locked: true,
  }
  update(
    (draft) => {
      draft.items.push(item)
    },
    kind === 'column' ? '加柱' : '加禁布',
  )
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

function patchStair(
  mutator: (stair: NonNullable<LayoutDoc['stairs'][number]>) => void,
  label: string,
): void {
  const id = selection.value
  if (!id) return
  update((draft) => {
    const target = draft.stairs.find((item) => item.id === id)
    if (target) mutator(target)
  }, label)
}

function patchOpening(mutator: (opening: OpeningItem) => void, label: string): void {
  const id = selection.value
  if (!id) return
  update((draft) => {
    const target = draft.openings.find((item) => item.id === id)
    if (target) mutator(target)
  }, label)
}

function updateStairLevel(field: 'fromLevelId' | 'toLevelId', event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  patchStair((stair) => {
    stair[field] = value
  }, '改楼梯楼层')
}

function updateStairDirection(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as StairDirection
  patchStair((stair) => {
    stair.direction = value
  }, '改楼梯方向')
}

function updateStairNumber(
  field: 'width' | 'x' | 'y' | 'w' | 'h',
  event: Event,
): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  patchStair((stair) => {
    if (field === 'width') {
      stair.width = Math.max(100, value)
      return
    }
    if (field === 'w') stair.rect.w = Math.max(100, value)
    else if (field === 'h') stair.rect.h = Math.max(100, value)
    else if (field === 'x') stair.rect.x = value
    else stair.rect.y = value
  }, '改楼梯')
}

function updateOpeningSwing(event: Event): void {
  const swing = (event.target as HTMLSelectElement).value === 'right' ? 'right' : 'left'
  patchOpening((opening) => {
    opening.swing = swing
  }, '改合页侧')
}

function updateOpeningSide(event: Event): void {
  const side = (event.target as HTMLSelectElement).value === 'out' ? 'out' : 'in'
  patchOpening((opening) => {
    opening.side = side
  }, '改开启方向')
}

function updateOpeningKind(event: Event): void {
  const kind = normalizeOpeningKind((event.target as HTMLSelectElement).value)
  patchOpening((opening) => {
    opening.openingKind = kind
    if (!opening.label.startsWith(OPENING_LABELS[kind])) {
      opening.label = `${OPENING_LABELS[kind]}${opening.label.replace(/^[^\d]*/, '')}`
    }
  }, '改门窗类型')
}

function updateOpeningNumber(field: 'x' | 'y' | 'width' | 'angle', event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  patchOpening((opening) => {
    if (field === 'width') opening.width = Math.max(100, value)
    else if (field === 'angle') opening.angle = value
    else opening.point[field] = value
  }, '改门窗')
}

function snapOpeningToWall(): void {
  const entity = selectedEntity.value
  if (!entity || entity.type !== 'opening') return
  const edge = nearestWallEdge(activeLevel.value.outline, entity.item.point)
  if (!edge) return
  commitOpening(entity.item.id, edge.point, edge.angle, edge.index)
  notify('已贴到最近的墙边')
}

/** 选中边的两个端点（世界坐标） */
function selectedEdgeEnds(): { start: Point; end: Point; index: number } | null {
  const entity = selectedEntity.value
  if (!entity || entity.type !== 'edge') return null
  const outline = activeLevel.value.outline
  const start = outline[entity.index]
  const end = outline[(entity.index + 1) % outline.length]
  if (!start || !end) return null
  return { start, end, index: entity.index }
}

/** 改边长：起点不动，终点沿边方向移动；相邻边随之伸缩 */
function updateEdgeLength(event: Event): void {
  const ends = selectedEdgeEnds()
  const value = eventNumber(event)
  if (!ends || !Number.isFinite(value) || value < 100) return
  const length = Math.hypot(ends.end.x - ends.start.x, ends.end.y - ends.start.y) || 1
  const dir = {
    x: (ends.end.x - ends.start.x) / length,
    y: (ends.end.y - ends.start.y) / length,
  }
  const nextPoint = { x: ends.start.x + dir.x * value, y: ends.start.y + dir.y * value }
  update((draft) => {
    patchActiveOutline(draft, (outline) => {
      outline[(ends.index + 1) % outline.length] = nextPoint
    })
  }, '改墙边长度')
  notify(`P${ends.index + 1}→P${((ends.index + 1) % activeLevel.value.outline.length) + 1} 已改为 ${formatLength(value)}`)
}

/** 改方向角：绕起点旋转终点，长度不变 */
function updateEdgeAngle(event: Event): void {
  const ends = selectedEdgeEnds()
  const value = eventNumber(event)
  if (!ends || !Number.isFinite(value)) return
  const length = Math.hypot(ends.end.x - ends.start.x, ends.end.y - ends.start.y) || 1
  const rad = (value * Math.PI) / 180
  const nextPoint = {
    x: ends.start.x + Math.cos(rad) * length,
    y: ends.start.y + Math.sin(rad) * length,
  }
  update((draft) => {
    patchActiveOutline(draft, (outline) => {
      outline[(ends.index + 1) % outline.length] = nextPoint
    })
  }, '改墙边方向')
}

function insertVertexOnSelectedEdge(): void {
  const ends = selectedEdgeEnds()
  if (!ends) return
  insertVertex(ends.index, {
    x: (ends.start.x + ends.end.x) / 2,
    y: (ends.start.y + ends.end.y) / 2,
  })
}

function deleteSelectedEdge(): void {
  const ends = selectedEdgeEnds()
  if (!ends) return
  deleteVertex((ends.index + 1) % activeLevel.value.outline.length)
}

/** 选中顶点：内角与两条相邻边长（只读展示） */
const selectedVertexInfo = computed(() => {
  const entity = selectedEntity.value
  if (!entity || entity.type !== 'vertex') return null
  const outline = activeLevel.value.outline
  const count = outline.length
  const prev = outline[(entity.index - 1 + count) % count]
  const next = outline[(entity.index + 1) % count]
  if (!prev || !next) return null
  const v1 = { x: prev.x - entity.point.x, y: prev.y - entity.point.y }
  const v2 = { x: next.x - entity.point.x, y: next.y - entity.point.y }
  const l1 = Math.hypot(v1.x, v1.y) || 1
  const l2 = Math.hypot(v2.x, v2.y) || 1
  const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2)))
  return {
    angle: (Math.acos(cos) * 180) / Math.PI,
    prevLength: l1,
    nextLength: l2,
  }
})

function deleteSelection(): void {
  const id = selection.value
  if (!id) return
  const part = decodeSelection(id)
  if (part) {
    const count = activeLevel.value.outline.length
    if (part.kind === 'vertex') deleteVertex(part.index)
    else deleteVertex((part.index + 1) % count)
    return
  }
  if ((doc.value.guides ?? []).some((item) => item.id === id)) {
    update((draft) => {
      draft.guides = (draft.guides ?? []).filter((item) => item.id !== id)
    }, '删除辅助线')
    selection.value = null
    return
  }
  if (doc.value.stairs.some((item) => item.id === id)) {
    update((draft) => {
      draft.stairs = draft.stairs.filter((item) => item.id !== id)
    }, '删除楼梯')
    selection.value = null
    return
  }
  if (doc.value.openings.some((item) => item.id === id)) {
    update((draft) => {
      draft.openings = draft.openings.filter((item) => item.id !== id)
    }, '删除门窗')
    selection.value = null
    return
  }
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

/** 清空当前层的门窗与楼梯（柱/禁布由「清空柱/禁布」处理）。 */
function clearRoomExtras(): void {
  const count = activeOpenings.value.length + doc.value.stairs.length
  if (count === 0) {
    notify('当前没有门窗/楼梯')
    return
  }
  if (!window.confirm(`清空当前层的 ${count} 个门窗/楼梯？`)) return
  update((draft) => {
    draft.openings = draft.openings.filter((item) => item.levelId !== draft.activeLevelId)
    draft.stairs = draft.stairs.filter((item) => item.levelId !== draft.activeLevelId)
  }, '清空门窗/楼梯')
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
      scene.value.stairs.some((item) => item.id === candidate) ||
      doc.value.openings.some((item) => item.id === candidate) ||
      (doc.value.guides ?? []).some((item) => item.id === candidate) ||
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
    schema: 3,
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
      // 换文档是显式时机：重新冻结视图基准并回到适应
      canvasRef.value?.fit()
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
  gap: 0.45rem;
  padding: 0.6rem 1rem 0.9rem;
}
.rl-head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  justify-content: space-between;
}

.rl-eyebrow {
  margin: 0 0 0.05rem;
  font-family: var(--font-mono);
  font-size: 0.58rem;
  letter-spacing: 0.16em;
  color: var(--color-base-content);
  opacity: 0.5;
}

.rl-title {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.rl-subtitle {
  max-width: 54rem;
  margin: 0.1rem 0 0;
  font-size: 0.7rem;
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
  padding: 0.22rem 0.5rem;
  font-size: 0.66rem;
  line-height: 1.35;
  border-radius: 0.3rem;
}

.rl-grid {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr) 248px;
  gap: 0.45rem;
  align-items: start;
  /* 粘附行程要给底部图签留位：--sheet-footer-h 由 DlsMainLayout 实测回写 */
  min-height: calc(100dvh + var(--sheet-footer-h, 48px) + 3rem);
}

.rl-left,
.rl-right,
.rl-main {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  min-width: 0;
}

/* 方案 A：workbench 内 sticky。网格加最小高度给粘附行程，sticky 在网格底部停住，
   网格之后才是公共图签条，因此不会被遮挡 */
.rl-main {
  position: sticky;
  top: 4.5rem;
  align-self: start;
  /*
   * 占满视口：sticky 吸顶后（top 4.5rem）画布底部正好落在视口底部，
   * 状态栏贴在下方。不要再用"页头占高"去削画布——那样滚到工作台也长不高。
   */
  height: calc(100dvh - 5.25rem);
  min-height: 360px;
}

/* 右栏与左栏同构：普通流，随页面滚动 */
.rl-right-inner {
  display: contents;
}

.selection-card {
  position: static;
}

.rl-card {
  padding: 0.45rem 0.5rem;
  background: color-mix(in oklab, var(--color-base-100) 82%, transparent);
  border: 1px solid var(--color-base-300);
  border-radius: 0.35rem;
}

.rl-card-title {
  margin: 0 0 0.3rem;
  font-size: 0.68rem;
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

.current-tool {
  margin-left: 0.4rem;
  font-size: 0.6rem;
  font-weight: 500;
  letter-spacing: 0;
  opacity: 0.6;
}

.action-group {
  display: flex;
  grid-column: 1 / -1;
  flex-direction: column;
  gap: 0.15rem;
}

.action-group-label {
  font-size: 0.55rem;
  letter-spacing: 0.06em;
  color: var(--color-base-content);
  opacity: 0.55;
}

.action-group-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem;
}

.stage-actions .btn.is-active {
  color: var(--color-primary-content);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.place-panel .field-grid {
  margin-bottom: 0.25rem;
}

.level-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.22rem;
  margin-bottom: 0.3rem;
}

.level-tab {
  padding: 0.16rem 0.45rem;
  font-size: 0.66rem;
  color: var(--color-base-content);
  background: var(--color-base-200);
  border: 1px solid var(--color-base-300);
  border-radius: 0.2rem;
  cursor: pointer;
}

.level-tab.is-active {
  color: var(--color-primary-content);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.level-fields {
  margin-bottom: 0.25rem;
}

.step-finish .finish-list {
  margin: 0.2rem 0 0;
  padding-left: 0.9rem;
  font-size: 0.66rem;
  line-height: 1.55;
}

.finish-item.is-blocker {
  color: var(--color-error);
}

.finish-item.is-warning {
  color: var(--color-warning);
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
  gap: 0.1rem;
  min-width: 0;
  font-size: 0.58rem;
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
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 220px;
  height: auto;
}

.rl-canvas-wrap > :first-child {
  flex: 1;
  min-height: 0;
}

/*
 * 视图控件钉在画布左下：margin-top:auto 推到画布底部，sticky bottom 保证
 * 画布底部超出视口时贴在可见区域的底部（不用 JS 跟随）。
 */
.north-panel {
  position: absolute;
  right: 0.5rem;
  /* 抬到指北针上方，别把罗盘盖住 */
  bottom: 7rem;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  width: 11rem;
  padding: 0.4rem 0.45rem;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 0.3rem;
  box-shadow: 0 2px 8px rgb(0 0 0 / 10%);
}

.north-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.66rem;
  font-weight: 700;
}

.north-panel-close {
  width: 1.1rem;
  height: 1.1rem;
  font-size: 0.8rem;
  line-height: 1;
  cursor: pointer;
  background: transparent;
  border: 0;
}

.north-panel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem;
}

.canvas-view-controls {
  position: sticky;
  bottom: 0.4rem;
  left: 0.5rem;
  align-self: flex-start;
  margin-top: auto;
  z-index: 3;
  display: flex;
  gap: 0.3rem;
  align-items: center;
  padding: 0.15rem 0.25rem;
  background: color-mix(in oklab, var(--color-base-100) 88%, transparent);
  border: 1px solid var(--color-base-300);
  border-radius: 0.25rem;
  box-shadow: 0 1px 3px rgb(0 0 0 / 6%);
}

.view-group {
  display: flex;
  gap: 2px;
  align-items: center;
}

.view-divider {
  width: 1px;
  height: 1.1rem;
  background: var(--color-base-300);
}

.view-btn {
  min-width: 1.5rem;
  padding: 0.05rem 0.3rem;
  font-size: 0.68rem;
  line-height: 1.2;
  color: var(--color-base-content);
  cursor: pointer;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 0.2rem;
}

.view-btn:hover {
  color: var(--color-primary-content);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.view-btn-wide {
  min-width: 2.4rem;
}

.rl-status {
  display: flex;
  flex-wrap: nowrap;
  gap: 0.55rem;
  align-items: center;
  padding: 0.2rem 0.45rem;
  overflow: hidden;
  font-family: var(--font-mono);
  font-size: 0.56rem;
  white-space: nowrap;
  color: var(--color-base-content);
  background: var(--color-base-200);
  border: 1px solid var(--color-base-300);
  border-top: 0;
  border-radius: 0 0 0.35rem 0.35rem;
  opacity: 0.8;
}

.rl-status-hint {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--color-primary);
}

.rl-status-fit {
  flex: 0 0 auto;
  padding: 0 0.3rem;
  font: inherit;
  color: var(--color-primary-content);
  cursor: pointer;
  background: var(--color-primary);
  border: 0;
  border-radius: 0.2rem;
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

.edge-list span {
  padding: 0 0.15rem;
  cursor: pointer;
  border-radius: 0.15rem;
}

.edge-list span:hover {
  background: var(--color-base-200);
}

.edge-list span.is-selected {
  color: var(--color-primary-content);
  background: var(--color-primary);
  opacity: 1;
}

.vertex-row {
  cursor: pointer;
}

.vertex-row.is-selected {
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  border-radius: 0.2rem;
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
    grid-template-columns: 196px minmax(0, 1fr) 250px;
  }
}

@media (max-width: 1050px) {
  .rl-grid {
    grid-template-columns: 1fr;
    min-height: 0;
  }

  .rl-main {
    position: static;
    height: auto;
    min-height: 0;
  }

  .rl-canvas-wrap {
    flex: none;
    height: 460px;
  }
}
</style>
