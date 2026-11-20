<template>
  <div class="room-layout-page">
    <header class="rl-head">
      <div>
        <p class="rl-eyebrow">ROOM LAYOUT / INTERACTIVE</p>
        <h1 class="rl-title">{{ toolConfig?.name || '机房平面图生成' }}</h1>
        <p class="rl-subtitle">
          {{
            roomOnly
              ? '第 1 步：基础；第 2 步：静电地板（默认全铺，可跳过/挖不铺区，自动算料）；第 3 步：配套设备（家族/挂墙/空调铜管，机柜让位配套）。'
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
        <details ref="exportMenu" class="export-menu">
          <summary class="btn btn-xs">导出 ▾</summary>
          <div class="export-menu-panel">
            <button type="button" @click="runExport(exportSvg)">SVG 图纸</button>
            <button type="button" @click="runExport(exportPng)">PNG 图片</button>
            <button type="button" @click="runExport(exportJson)">JSON 数据</button>
            <span class="export-menu-sep" aria-hidden="true"></span>
            <button type="button" @click="runExport(exportReportMd)">自查报告（Markdown）</button>
            <button type="button" @click="runExport(exportReportCsv)">自查报告（CSV）</button>
          </div>
        </details>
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
                <option
                  v-for="(text, key) in FLOOR_LOAD_CLASS_LABELS"
                  :key="`fl-${key}`"
                  :value="key"
                >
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
                <option
                  v-for="(text, key) in FLOOR_AREA_KIND_LABELS"
                  :key="`fk-${key}`"
                  :value="key"
                >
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
              <button class="btn btn-xs" type="button" @click="removeFloorPatch(index)">
                删除
              </button>
            </div>
            <p v-if="activeFloor.patches.length === 0" class="rl-hint">
              还没画铺板区：用操作卡里的「画铺板区」在房间内画闭合面；可画多个，自动合并，超出墙外的部分自动裁掉。
            </p>
          </div>
          <div v-if="floorAreas.length" class="floor-area-list">
            <div v-for="area in floorAreas" :key="area.id" class="floor-area-row">
              <span>{{ area.label }} · {{ FLOOR_AREA_KIND_LABELS[area.kind] }}</span>
              <button class="btn btn-xs" type="button" @click="removeFloorArea(area.id)">
                删除
              </button>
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
            <li
              v-for="issue in floorFinish.blockers"
              :key="issue.id"
              class="finish-item is-blocker"
            >
              阻断：{{ issue.message }}
            </li>
            <li
              v-for="issue in floorFinish.warnings"
              :key="issue.id"
              class="finish-item is-warning"
            >
              注意：{{ issue.message }}
            </li>
          </ul>
        </section>

        <section v-if="activeStep === 'support'" class="rl-card support-card">
          <h2 class="rl-card-title">配套设备</h2>
          <div v-if="doc.levels.length > 1" class="level-tabs">
            <button
              v-for="level in doc.levels"
              :key="`support-level-${level.id}`"
              type="button"
              class="level-tab"
              :class="{ 'is-active': level.id === activeLevelId }"
              @click="switchLevel(level.id)"
            >
              {{ level.name }}
            </button>
          </div>
          <div class="field-grid level-fields">
            <label class="field">
              <span>新建电源家族</span>
              <select v-model="powerFamily" class="select select-bordered select-xs">
                <option v-for="(text, key) in POWER_FAMILY_LABELS" :key="`pf-${key}`" :value="key">
                  {{ text }}
                </option>
              </select>
            </label>
            <label class="field">
              <span>外墙洞（馈线窗）</span>
              <span class="rl-readout">{{ exteriorOpenings.length }} 个</span>
            </label>
          </div>

          <p class="rl-hint">
            布放规则：沿墙段自上而下排；落地柜距墙 {{ supportPlan.inset }}、柜间
            {{ supportPlan.gap }}；顺序 配电 → 整流 → 电池 → 空调 → 油机；挂墙设备贴墙按安装高度；
            不铺区不放落地设备。
          </p>
          <div class="support-plan">
            <span class="support-plan-seed">方案 #{{ supportPlan.seed }}</span>
            <span>电源靠{{ supportPlan.powerSide === 'left' ? '左' : '右' }}</span>
            <span>空调靠{{ supportPlan.acWall === 'bottom' ? '下' : '上' }}</span>
            <span>空调间距 {{ supportPlan.acGap }}</span>
          </div>
          <div class="selection-actions">
            <button class="btn btn-xs" type="button" @click="randomizeSupport">随机新方案</button>
            <button class="btn btn-xs btn-ghost" type="button" @click="resetSupportStep">
              重置本步
            </button>
          </div>
          <h3 class="rl-sub-title">已放设备 · {{ supportEquipment.length }}</h3>
          <div class="support-list">
            <div
              v-for="item in supportEquipment"
              :key="item.id"
              class="support-row"
              :class="{ 'is-selected': selection === item.id }"
              @click="selection = item.id"
            >
              <span class="support-row-name">
                {{ item.label }} · {{ supportDisplayName(item.kind, item.props) }}
              </span>
              <span
                class="support-row-meta"
                :title="`${item.label} · ${supportDisplayName(item.kind, item.props)}`"
              >
                {{ MOUNT_LABELS[item.props?.mount ?? 'floor'] }} ·
                {{ Math.round(item.elevation ?? 0) }} · {{ item.props?.weightKg ?? 0 }}kg
              </span>
            </div>
            <p v-if="supportEquipment.length === 0" class="rl-hint">
              还没有配套设备：用下方操作卡逐个放，或点「自动布置本步」。
            </p>
          </div>

          <h3 class="rl-sub-title">空调冷媒铜管</h3>
          <div class="support-list">
            <div v-for="pipe in scene.acPipes" :key="pipe.id" class="support-row">
              <span class="support-row-name">
                {{ pipe.label }} · φ{{ pipe.liquidDiameter }}/φ{{ pipe.gasDiameter }}
              </span>
              <span class="support-row-meta">
                {{ (pipe.length / 1000).toFixed(1) }} m · 冷媒 {{ pipe.refrigerantKg }} kg
              </span>
            </div>
            <p v-if="scene.acPipes.length === 0" class="rl-hint">
              用「画铜管」从空调接到外墙洞或室外；加长铜管会直接抬投资，材料表按米 ×
              液管/气管成对计。
            </p>
          </div>
          <p class="rl-hint">
            铜管合计 {{ acPipeTotal.toFixed(1) }} m · 冷媒追加 {{ acPipeRefrigerant.toFixed(2) }} kg
          </p>

          <h3 class="rl-sub-title">本步自检 · 第 3 步</h3>
          <p
            v-if="supportFinish.blockers.length === 0 && supportFinish.warnings.length === 0"
            class="rl-hint"
          >
            通过：电源类齐全、挂墙高度与服务列已填、空调有铜管路由。
          </p>
          <ul v-else class="finish-list">
            <li
              v-for="issue in supportFinish.blockers"
              :key="issue.id"
              class="finish-item is-blocker"
            >
              阻断：{{ issue.message }}
            </li>
            <li
              v-for="issue in supportFinish.warnings"
              :key="issue.id"
              class="finish-item is-warning"
            >
              注意：{{ issue.message }}
            </li>
          </ul>
        </section>

        <section v-if="activeStep === 'support'" class="rl-card equipment-list-card">
          <h2 class="rl-card-title">设备清单 · {{ equipmentRows.length }} 台（本步）</h2>
          <p v-if="cabinetRowCount > 0 && !showCabinetsLayer" class="rl-hint">
            另有 {{ cabinetRowCount }} 台机柜不计入本步清单——机柜要到「④
            机柜」步骤才上图，届时会自动列进来。
          </p>
          <div class="equipment-table-wrap">
            <table class="equipment-table">
              <thead>
                <tr>
                  <th>序</th>
                  <th>编号</th>
                  <th>名称</th>
                  <th>规格参数</th>
                  <th>安装</th>
                  <th>标高</th>
                  <th>外形 宽×深×高</th>
                  <th>重量</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in equipmentRows" :key="`eq-${row.no}`">
                  <td>{{ row.no }}</td>
                  <td>{{ row.label }}</td>
                  <td>{{ row.name }}</td>
                  <td>{{ row.spec || '—' }}</td>
                  <td>{{ row.mount }}</td>
                  <td>{{ row.elevation }}</td>
                  <td>{{ row.size }}</td>
                  <td>{{ row.weightKg || '—' }}</td>
                </tr>
                <tr v-if="equipmentRows.length === 0">
                  <td colspan="8">还没有设备：先「生成本步」或手工放置。</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 class="rl-sub-title">冷媒铜管 · {{ acPipeRows.length }} 段</h3>
          <div class="equipment-table-wrap">
            <table class="equipment-table">
              <thead>
                <tr>
                  <th>序</th>
                  <th>编号</th>
                  <th>规格</th>
                  <th>长度 m</th>
                  <th>冷媒 kg</th>
                  <th>起点</th>
                  <th>终点</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in acPipeRows" :key="`pipe-${row.no}`">
                  <td>{{ row.no }}</td>
                  <td>{{ row.label }}</td>
                  <td>{{ row.spec }}</td>
                  <td>{{ row.lengthM.toFixed(1) }}</td>
                  <td>{{ row.refrigerantKg }}</td>
                  <td>{{ row.from }}</td>
                  <td>{{ row.to }}</td>
                </tr>
                <tr v-if="acPipeRows.length === 0">
                  <td colspan="7">还没有铜管：用「画铜管」从空调接到室外机/外墙洞。</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p class="rl-hint">
            合计：设备 {{ equipmentRows.length }} 台 · 落地总重 {{ totalEquipmentWeight }} kg · 铜管
            {{ acPipeTotal.toFixed(1) }} m · 冷媒追加 {{ acPipeRefrigerant.toFixed(2) }} kg
          </p>
          <div class="selection-actions">
            <button class="btn btn-xs btn-primary" type="button" @click="exportEquipmentList">
              导出设备清单 CSV
            </button>
          </div>
        </section>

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
              <button class="btn btn-xs" type="button" @click="tool = 'place-ac-outdoor'">
                加室外机
              </button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-generator'">
                加油机
              </button>
              <button class="btn btn-xs" type="button" @click="tool = 'place-ground-bar'">
                加接地排
              </button>
              <button class="btn btn-xs" type="button" @click="tool = 'draw-ac-pipe'">
                画铜管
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
              <label
                v-for="field in activeSupportFields"
                :key="`pp-${String(field.key)}`"
                class="field"
              >
                <span>{{ field.label }}</span>
                <select
                  v-if="field.kind === 'select'"
                  class="select select-bordered select-xs"
                  :value="placementPropText(field.key)"
                  @change="setPlacementProp(field.key, $event)"
                >
                  <option
                    v-for="option in field.options ?? []"
                    :key="option.value"
                    :value="option.value"
                  >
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
          <p class="rl-hint">
            改一次就记住；矩形类可直接在画布上拖出尺寸，单击则用这里的预置尺寸。
          </p>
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
            <label class="field">
              <span>配电柜</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                :value="doc.goals.distributionCount"
                @change="onGoalInput('distributionCount', $event)"
              />
            </label>
            <label class="field">
              <span>油机</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                min="0"
                :value="doc.goals.generatorCount"
                @change="onGoalInput('generatorCount', $event)"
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

      <aside class="rl-right">
        <div class="rl-right-inner">
          <section class="rl-card selection-card">
            <h2 class="rl-card-title">选中项</h2>

            <div v-if="brush" class="brush-chip">
              <span>格式刷：{{ brush.sourceLabel }}</span>
              <button class="btn btn-xs btn-ghost" type="button" @click="exitBrush">退出</button>
            </div>

            <template v-if="multiSelected">
              <div class="selection-head">
                <strong>已选 {{ multiCount }} 项</strong>
                <span class="badge badge-xs">多选</span>
              </div>
              <p class="rl-hint">{{ multiSummary }}</p>
              <p v-if="multiBox" class="rl-hint">
                包围盒 {{ Math.round(multiBox.width) }} × {{ Math.round(multiBox.height) }} mm
              </p>

              <div v-if="multiSize" class="field-grid">
                <label class="field">
                  <span>宽 mm</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    min="100"
                    step="50"
                    :value="multiSize.w ?? ''"
                    :placeholder="multiSize.w === null ? '—' : ''"
                    @change="multiSizeChange('w', $event)"
                  />
                </label>
                <label class="field">
                  <span>深 mm</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    min="100"
                    step="50"
                    :value="multiSize.h ?? ''"
                    :placeholder="multiSize.h === null ? '—' : ''"
                    @change="multiSizeChange('h', $event)"
                  />
                </label>
              </div>

              <div class="multi-align">
                <button class="btn btn-xs" type="button" @click="alignMulti('left')">左对齐</button>
                <button class="btn btn-xs" type="button" @click="alignMulti('hcenter')">
                  水平居中
                </button>
                <button class="btn btn-xs" type="button" @click="alignMulti('right')">
                  右对齐
                </button>
                <button class="btn btn-xs" type="button" @click="alignMulti('top')">上对齐</button>
                <button class="btn btn-xs" type="button" @click="alignMulti('vcenter')">
                  垂直居中
                </button>
                <button class="btn btn-xs" type="button" @click="alignMulti('bottom')">
                  下对齐
                </button>
              </div>

              <div class="selection-actions">
                <button class="btn btn-xs" type="button" @click="rotateMulti">旋转 90°</button>
                <button class="btn btn-xs" type="button" @click="pickBrushFromPrimary">
                  用主选中当格式源
                </button>
                <button class="btn btn-xs btn-ghost" type="button" @click="deleteSelection">
                  删除选中
                </button>
                <button class="btn btn-xs btn-ghost" type="button" @click="clearSelection">
                  取消选择
                </button>
              </div>
              <p class="rl-hint">
                Ctrl/⌘ 单击加选、Shift
                并入、空白拖框框选；拖动集合内任一图元整组平移（自动项会转固定）。
              </p>
            </template>

            <template v-else-if="selectedEntity">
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

              <template v-else-if="selectedEntity.type === 'equipment'">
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
                <template v-if="selectedEntity.item.kind !== 'cabinet'">
                  <h3 class="rl-sub-title">配套属性</h3>
                  <div class="field-grid">
                    <label v-if="selectedEntity.item.kind === 'power'" class="field">
                      <span>家族</span>
                      <select
                        class="select select-bordered select-xs"
                        :value="selectedEntity.item.props?.family ?? 'rectifier'"
                        @change="updateSelectedProp('family', $event)"
                      >
                        <option
                          v-for="(text, key) in POWER_FAMILY_LABELS"
                          :key="`sf-${key}`"
                          :value="key"
                        >
                          {{ text }}
                        </option>
                      </select>
                    </label>
                    <label class="field">
                      <span>安装</span>
                      <select
                        class="select select-bordered select-xs"
                        :value="selectedEntity.item.props?.mount ?? 'floor'"
                        @change="updateSelectedProp('mount', $event)"
                      >
                        <option v-for="(text, key) in MOUNT_LABELS" :key="`sm-${key}`" :value="key">
                          {{ text }}
                        </option>
                      </select>
                    </label>
                    <label v-if="selectedEntity.item.props?.mount === 'wall'" class="field">
                      <span>安装高度</span>
                      <input
                        class="input input-bordered input-xs"
                        type="number"
                        step="100"
                        :value="selectedEntity.item.props?.wallHeight ?? 1300"
                        @change="updateSelectedProp('wallHeight', $event)"
                      />
                    </label>
                    <label class="field">
                      <span>重量 kg</span>
                      <input
                        class="input input-bordered input-xs"
                        type="number"
                        step="10"
                        :value="selectedEntity.item.props?.weightKg ?? 0"
                        @change="updateSelectedProp('weightKg', $event)"
                      />
                    </label>
                    <label class="field">
                      <span>容量 kW</span>
                      <input
                        class="input input-bordered input-xs"
                        type="number"
                        step="1"
                        :value="selectedEntity.item.props?.capacityKw ?? 0"
                        @change="updateSelectedProp('capacityKw', $event)"
                      />
                    </label>
                    <label class="field">
                      <span>型号</span>
                      <input
                        class="input input-bordered input-xs"
                        :value="selectedEntity.item.props?.model ?? ''"
                        @change="updateSelectedParam('model', $event)"
                      />
                    </label>
                    <label
                      v-if="
                        selectedEntity.item.kind === 'power' ||
                        selectedEntity.item.kind === 'battery'
                      "
                      class="field"
                    >
                      <span>额定电压 V</span>
                      <input
                        class="input input-bordered input-xs"
                        type="number"
                        step="1"
                        :value="selectedEntity.item.props?.ratedVoltage ?? 0"
                        @change="updateSelectedParam('ratedVoltage', $event)"
                      />
                    </label>
                    <label v-if="selectedEntity.item.kind === 'power'" class="field">
                      <span>额定电流 A</span>
                      <input
                        class="input input-bordered input-xs"
                        type="number"
                        step="10"
                        :value="selectedEntity.item.props?.ratedCurrentA ?? 0"
                        @change="updateSelectedParam('ratedCurrentA', $event)"
                      />
                    </label>
                    <label v-if="selectedEntity.item.kind === 'power'" class="field">
                      <span>回路数</span>
                      <input
                        class="input input-bordered input-xs"
                        type="number"
                        step="1"
                        :value="selectedEntity.item.props?.circuits ?? 0"
                        @change="updateSelectedParam('circuits', $event)"
                      />
                    </label>
                    <template v-if="selectedEntity.item.kind === 'battery'">
                      <label class="field">
                        <span>组数</span>
                        <input
                          class="input input-bordered input-xs"
                          type="number"
                          step="1"
                          :value="selectedEntity.item.props?.groups ?? 0"
                          @change="updateSelectedParam('groups', $event)"
                        />
                      </label>
                      <label class="field">
                        <span>每组只数</span>
                        <input
                          class="input input-bordered input-xs"
                          type="number"
                          step="1"
                          :value="selectedEntity.item.props?.cells ?? 0"
                          @change="updateSelectedParam('cells', $event)"
                        />
                      </label>
                      <label class="field">
                        <span>单只 Ah</span>
                        <input
                          class="input input-bordered input-xs"
                          type="number"
                          step="10"
                          :value="selectedEntity.item.props?.capacityAh ?? 0"
                          @change="updateSelectedParam('capacityAh', $event)"
                        />
                      </label>
                    </template>
                    <template
                      v-if="
                        selectedEntity.item.kind === 'ac' ||
                        selectedEntity.item.kind === 'ac-outdoor'
                      "
                    >
                      <label class="field">
                        <span>制冷量 kW</span>
                        <input
                          class="input input-bordered input-xs"
                          type="number"
                          step="0.5"
                          :value="selectedEntity.item.props?.coolingKw ?? 0"
                          @change="updateSelectedParam('coolingKw', $event)"
                        />
                      </label>
                      <label class="field">
                        <span>风量 m³/h</span>
                        <input
                          class="input input-bordered input-xs"
                          type="number"
                          step="100"
                          :value="selectedEntity.item.props?.airflowM3h ?? 0"
                          @change="updateSelectedParam('airflowM3h', $event)"
                        />
                      </label>
                      <label class="field">
                        <span>冷媒</span>
                        <input
                          class="input input-bordered input-xs"
                          :value="selectedEntity.item.props?.refrigerant ?? ''"
                          @change="updateSelectedParam('refrigerant', $event)"
                        />
                      </label>
                    </template>
                    <template v-if="selectedEntity.item.kind === 'generator'">
                      <label class="field">
                        <span>油箱 L</span>
                        <input
                          class="input input-bordered input-xs"
                          type="number"
                          step="50"
                          :value="selectedEntity.item.props?.tankLitres ?? 0"
                          @change="updateSelectedParam('tankLitres', $event)"
                        />
                      </label>
                      <label class="field">
                        <span>燃料</span>
                        <select
                          class="select select-bordered select-xs"
                          :value="selectedEntity.item.props?.fuelType ?? 'diesel'"
                          @change="updateSelectedParam('fuelType', $event)"
                        >
                          <option value="diesel">柴油</option>
                          <option value="gas">燃气</option>
                        </select>
                      </label>
                    </template>
                    <label class="field">
                      <span>外形高 mm</span>
                      <input
                        class="input input-bordered input-xs"
                        type="number"
                        step="50"
                        :value="selectedEntity.item.props?.heightMm ?? 0"
                        @change="updateSelectedParam('heightMm', $event)"
                      />
                    </label>
                    <label class="field field-wide">
                      <span>备注</span>
                      <input
                        class="input input-bordered input-xs"
                        :value="selectedEntity.item.props?.remark ?? ''"
                        @change="updateSelectedParam('remark', $event)"
                      />
                    </label>
                  </div>
                  <p class="rl-hint">
                    规格摘要：{{
                      specSummary(
                        selectedEntity.item.kind as SupportKind,
                        selectedEntity.item.props,
                      ) || '—'
                    }}
                  </p>
                  <p class="rl-hint">
                    标高 {{ Math.round(selectedEntity.item.elevation ?? 0) }} mm ·
                    {{ MOUNT_LABELS[selectedEntity.item.props?.mount ?? 'floor'] }} · 端子
                    {{ (selectedEntity.item.props?.terminals ?? []).length }} 个
                  </p>
                </template>
                <p class="rl-hint">
                  {{ selectedEntity.item.origin === 'manual' ? '手工/已固定' : '自动生成' }}
                  <span v-if="selectedEntity.item.rowId"> · {{ selectedEntity.item.rowId }}</span>
                </p>
              </template>

              <template v-else-if="selectedEntity.type === 'pipe'">
                <p class="rl-hint">
                  冷媒铜管 · {{ selectedEntity.item.points.length }} 个折点 · 长度
                  {{ (selectedEntity.item.length / 1000).toFixed(1) }} m · 冷媒
                  {{ selectedEntity.item.refrigerantKg }} kg
                </p>
                <div class="field-grid">
                  <label class="field">
                    <span>液管 φ</span>
                    <input
                      class="input input-bordered input-xs"
                      type="number"
                      step="0.01"
                      :value="selectedEntity.item.liquidDiameter"
                      @change="updatePipeParam('liquidDiameter', $event)"
                    />
                  </label>
                  <label class="field">
                    <span>气管 φ</span>
                    <input
                      class="input input-bordered input-xs"
                      type="number"
                      step="0.01"
                      :value="selectedEntity.item.gasDiameter"
                      @change="updatePipeParam('gasDiameter', $event)"
                    />
                  </label>
                  <label class="field">
                    <span>保温 mm</span>
                    <input
                      class="input input-bordered input-xs"
                      type="number"
                      step="5"
                      :value="selectedEntity.item.insulation"
                      @change="updatePipeParam('insulation', $event)"
                    />
                  </label>
                  <label class="field">
                    <span>路由高 mm</span>
                    <input
                      class="input input-bordered input-xs"
                      type="number"
                      step="50"
                      :value="selectedEntity.item.elevation"
                      @change="updatePipeParam('elevation', $event)"
                    />
                  </label>
                  <label class="field">
                    <span>起点室内机</span>
                    <select
                      class="select select-bordered select-xs"
                      :value="selectedEntity.item.fromEquipmentId ?? ''"
                      @change="updatePipeParam('fromEquipmentId', $event)"
                    >
                      <option value="">（不指定）</option>
                      <option
                        v-for="item in acIndoorUnits"
                        :key="`pipe-from-${item.id}`"
                        :value="item.id"
                      >
                        {{ item.label }}
                      </option>
                    </select>
                  </label>
                  <label class="field">
                    <span>终点</span>
                    <select
                      class="select select-bordered select-xs"
                      :value="pipeEndKey(selectedEntity.item)"
                      @change="updatePipeEnd($event)"
                    >
                      <option value="">（自由端 · 至室外机）</option>
                      <option
                        v-for="item in acOutdoorUnits"
                        :key="`pipe-to-${item.id}`"
                        :value="`eq:${item.id}`"
                      >
                        室外机 {{ item.label }}
                      </option>
                      <option
                        v-for="opening in exteriorOpenings"
                        :key="`pipe-to-open-${opening.id}`"
                        :value="`op:${opening.id}`"
                      >
                        外墙洞 {{ opening.label }}
                      </option>
                    </select>
                  </label>
                </div>
                <p class="rl-hint">
                  铜管按米计价：改管径/路由高度会重算长度与冷媒追加量，材料表同步更新。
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
                      <option
                        v-for="level in doc.levels"
                        :key="`from-${level.id}`"
                        :value="level.id"
                      >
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
                  辅助线：{{
                    selectedEntity.item.label
                  }}，只作吸附目标；可删除，不参与导出图元统计。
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
                  <button class="btn btn-xs" type="button" @click="unlockSelection">
                    取消固定
                  </button>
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
                  'is-selected':
                    selectedEntity?.type === 'vertex' && selectedEntity.index === index,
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
                  'is-selected':
                    selectedEntity?.type === 'edge' && selectedEntity.index === edge.index,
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
              「完成本步」按钮暂不接入：第 1 步只开放自己，等第 3 步配套落地后再接解锁。
            </p>
          </section>

          <section class="rl-card">
            <h2 class="rl-card-title">
              校核 / 问题
              <b v-if="liveBadge" class="live-badge" :title="`${liveBadge} 处布局问题`">{{
                liveBadge > 99 ? '99+' : liveBadge
              }}</b>
            </h2>
            <details class="check-rules">
              <summary>
                规则与阈值<span v-if="checkConfig.disabled.length" class="rules-off"
                  >· {{ checkConfig.disabled.length }} 项已关闭</span
                >
              </summary>
              <div class="check-rules-body">
                <div
                  class="check-threshold-row"
                  v-for="meta in CHECK_THRESHOLD_META"
                  :key="meta.key"
                >
                  <span class="check-threshold-label">{{ meta.label }}</span>
                  <input
                    class="input input-bordered input-xs"
                    type="number"
                    :step="meta.step"
                    :min="meta.min"
                    :max="meta.max"
                    :value="checkConfig.thresholds[meta.key]"
                    @change="onThresholdChange(meta.key, $event)"
                  />
                  <span class="check-threshold-unit">{{ meta.unit }}</span>
                </div>
                <p class="check-rules-hint">阈值存本机，随项目口径调整；不构成规范符合性结论。</p>
                <div class="check-rule-toggles">
                  <label v-for="key in CHECK_RULE_KEYS" :key="key" class="check-rule-toggle">
                    <input
                      type="checkbox"
                      :checked="!checkConfig.disabled.includes(key)"
                      @change="onRuleToggle(key, $event)"
                    />
                    {{ CHECK_RULE_LABELS[key] }}
                  </label>
                </div>
                <button class="btn btn-xs" type="button" @click="resetCheckConfig">
                  恢复默认阈值
                </button>
              </div>
            </details>
            <CheckPanel :checks="visibleChecks" :issues="visibleIssues" @locate="locate" />
          </section>
        </div>
      </aside>
    </div>

    <div v-if="toast" class="rl-toast">{{ toast }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { PhWarning } from '@phosphor-icons/vue'
import { downloadBlob } from '@/utils/download'
import { buildCheckCsv, buildCheckReport } from './checksReport'
import { CHECK_RULE_KEYS, CHECK_RULE_LABELS, CHECK_THRESHOLD_META } from './model/checkConfig'
import { useLayoutSession } from './page/session'
import { useFloorStep } from './page/steps/floor/useFloorStep'
import { useLayoutSelection } from './page/composables/useLayoutSelection'
import { useSupportStep } from './page/steps/support/useSupportStep'
import { useLayoutTools } from './page/composables/useLayoutTools'
import { useRoomStep } from './page/steps/room/useRoomStep'
import { useLayoutChecks } from './page/composables/useLayoutChecks'
import { useLayoutWorkflow } from './page/composables/useLayoutWorkflow'
import { useLayoutPlacement } from './page/composables/useLayoutPlacement'
import { useLayoutItemCommands } from './page/composables/useLayoutItemCommands'
import { useLayoutPanels } from './page/composables/useLayoutPanels'
import { useLayoutExport } from './page/composables/useLayoutExport'
import { useLayoutKeyboard } from './page/composables/useLayoutKeyboard'
import { eventNumber, eventText } from './page/domEvents'
import { sceneToSvg } from './export'
import { findManualItem, makeId, nextManualLabel, nextRowLabel } from './model/doc'
import {
  MOUNT_LABELS,
  POWER_FAMILY_LABELS,
  equipmentListCsv,
  nextSupportLabel,
  propsOf,
  specSummary,
  supportDefault,
  supportDisplayName,
} from './model/support'
import type { PowerFamily, SupportKind, SupportProps } from './model/types'
import {
  FLOOR_AREA_KIND_LABELS,
  FLOOR_HEIGHT_OPTIONS,
  FLOOR_LOAD_CLASS_LABELS,
  FLOOR_PANEL_OPTIONS,
  FLOOR_VENT_OPTIONS,
} from './model/floor'
import {
  levelArea,
  nearestWallEdge,
  OPENING_KIND_GROUPS,
  OPENING_LABELS,
  normalizeOpeningKind,
  stairTargetLevel,
} from './model/levels'
import type {
  ColumnItem,
  EquipmentItem,
  KeepoutItem,
  LayoutDoc,
  LayoutItem,
  OpeningItem,
  OpeningKind,
  RowItem,
  SceneRow,
  StairDirection,
  StageKey,
  ToolMode,
} from './model/types'
import type { Point, Rect } from './types'
import { stepOfStage, stepSpec } from './model/steps'
import RoomCanvas from './canvas/RoomCanvas.vue'
import StepRail from './ui/StepRail.vue'
import CanvasToolbar from './ui/CanvasToolbar.vue'
import CheckPanel from './ui/CheckPanel.vue'
import { toolSpecOf } from './ui/toolSpecs'
import { polygonArea } from './model/geom'
import { CABINET_LEGEND, PIPE_LEGEND, SUPPORT_LEGEND } from './ui/equipmentColors'
import { type PlacementSize } from './ui/usePlacementPrefs'
import {
  decodeSelection,
  encodeEdge,
  encodeVertex,
  isPartSelection,
  isPartSelectionInRange,
} from './model/selection'

const session = useLayoutSession()
const {
  toolConfig,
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
  checkConfig,
  changedIds,
  lastChange,

  update,
  undo,
  redo,

  generateAll,

  setMode,
  importDoc,
  exportDoc,
  placement,
  snapGrid,
  legendCollapsed,
  toggleLegend,
  stage,
  activeStep,
  allSteps,
  roomOnly,
  showDownstream,
  visibleSteps,
  stepLabel,
  activeLevel,
  activeLevelId,
  activeOpenings,
  roomFinish,
  selectionIds,
  selection,
  tool,
  show,
  showEquipmentLayer,
  showCabinetsLayer,
  showRowsLayer,
  showTraysLayer,
  showCablesLayer,
  snapEnabled,
  orthoEnabled,
  canvasRef,
  contentOverflow,
  northPanelOpen,
  fileInput,
  toast,
  notify,
  brush,
} = session
const { placementFor } = placement
const setPlaceField = placement.setField
const resetPlacementFor = placement.reset

const floorStep = useFloorStep(session)
const {
  activeFloor,
  floorHeight,
  floorClearHeight,
  floorPanelKey,
  floorAreas,
  floorBom,
  floorFinish,
  showFloorLegend,
  floorCutKind,
  floorSummary,
  setFloorKind,
  setFloorMode,
  onFloorNumber,
  onFloorPanel,
  onFloorLoadClass,
  onFloorLoss,
  onFloorVent,
  commitFloorCut,
  removeFloorArea,
  commitFloorArea,
  removeFloorPatch,
  clearFloorPatches,
  clearFloorAreas,
} = floorStep

const selectionState = useLayoutSelection(session)
const {
  selectedEntity,
  selectedOpeningSwing,
  selectedEntityLabel,
  selectedEntityTypeLabel,
  multiSelected,
  multiCount,
  multiBox,
  multiSummary,
  multiSize,
  onCanvasSelect,
  onToggleSelect,
  onAddSelect,
  onSelectBox,
  clearSelection,
  commitMoveMany,
  nudgeSelectionBy,
  alignMulti,
  rotateMulti,
  multiSizeChange,
  pickBrushFromPrimary,
  brushTarget,
  exitBrush,
} = selectionState

const itemCommands = useLayoutItemCommands(session)

const supportStep = useSupportStep(session, itemCommands.patchSelected)
const {
  powerFamily,
  supportEquipment,
  supportFinish,
  exteriorOpenings,
  acIndoorUnits,
  acOutdoorUnits,
  equipmentRows,
  cabinetRowCount,
  acPipeRows,
  supportPlan,
  totalEquipmentWeight,
  acPipeTotal,
  acPipeRefrigerant,
  commitAcPipe,
  updateSelectedProp,
  updateSelectedParam,
  updatePipeParam,
  pipeEndKey,
  updatePipeEnd,
  resetSupportStep,
  randomizeSupport,
} = supportStep

const exportApi = useLayoutExport(session, supportStep)
const {
  exportMenu,
  runExport,
  exportEquipmentList,
  exportReportMd,
  exportReportCsv,
  exportSvg,
  exportPng,
  exportJson,
  onFileChange,
} = exportApi

const {
  promoteSelection,
  unlockSelection,
  patchSelected,
  updateSelectedLabel,
  updateSelectedNumber,
  updateSelectedAngle,
  updateSelectedTrayWidth,
  patchStair,
  patchOpening,
  updateStairLevel,
  updateStairDirection,
  updateStairNumber,
  updateOpeningSwing,
  updateOpeningSide,
  updateOpeningKind,
  updateOpeningNumber,
  snapOpeningToWall,
  deleteSelection,
} = itemCommands

const tools = useLayoutTools(session)
const {
  MODE_TOOL_KEYS,
  allowedTools,

  roomActionGroups,
  activeToolLabel,
  activeToolHint,
  activePlaceKind,
  activePlacement,
  placeKindLabel,
  activeSupportKind,
  activeSupportMount,
  activeSupportFields,
  isOpeningPlaceKind,
} = tools

const panels = useLayoutPanels(session, showFloorLegend)
const {
  showEquipmentLegend,
  showPipeLegend,
  legendFlash,
  flashLegend,
  showCanvasLegend,
  roomEdges,
  formatLength,
  changeText,
} = panels

const keyboard = useLayoutKeyboard(session, tools, selectionState)
const {
  cursorWorld,
  isTypingTarget,
  handleNudgeKey,
  onGlobalKeyDown,
  onGlobalKeyUp,
  doUndo,
  doRedo,
} = keyboard

const roomStep = useRoomStep(session)
const {
  setRectPreset,
  switchLevel,
  addLevel,
  copyLevelOutline,
  onLevelName,
  onLevelNumber,
  commitOutline,
  applyMerge,
  applyCut,
  addGuide,
  commitVertex,
  setNorthAngleValue,
  setNorthAngle,
  nudgeNorth,
  commitEdge,
  insertVertex,
  deleteVertex,
  updateVertex,
  addVertex,
  commitMove,
  commitTrayPoint,
  commitTray,

  updateEdgeLength,
  updateEdgeAngle,
  insertVertexOnSelectedEdge,
  deleteSelectedEdge,
  selectedVertexInfo,
} = roomStep

const checks = useLayoutChecks(session)
const {
  visibleChecks,
  visibleIssues,
  onThresholdChange,
  onRuleToggle,
  resetCheckConfig,
  liveBadge,
} = checks

const workflow = useLayoutWorkflow(session)
const {
  nextActionLabel,
  generatedStageLabel,
  goStep,
  generateStage,
  generateNext,
  onGoalInput,
  onRuleInput,
  onAutoPerRow,
  onAutoSide,
  onAutoAddRow,
  freezeStage,
  clearStageManual,
  clearRoomExtras,
  autoRows,
  optimize,
  locate,
  resetAll,
} = workflow

const placementApi = useLayoutPlacement(session, tools)
const {
  placementPropText,
  setPlacementProp,
  resetActiveSupportProps,
  onPlaceNumber,
  resetActivePlacement,
  place,
  placeRect,
  placeStair,
  placeOpening,
  commitOpening,
  placeCabinet,
  placeRow,
  placeSupport,
  placeStructure,
} = placementApi

/* ---------------- 第 3 步 · 配套设备 ---------------- */

/** 生成按钮：第 1 步以外都允许（原来只有 ?allSteps=1 才行） */
const generationAllowed = computed(() => allSteps || activeStep.value !== 'room')

/**
 * 每步该露出哪些画布图层（渐进式显示）。
 * 之前是 showDownstream 一刀切，结果第 3 步把设备全藏了。
 */
/** 画不铺区时用哪种类型：结构面 / 防静电地坪 */

watch(
  scene,
  (value) => {
    const ids = selectionIds.value
    if (!ids.length) return
    const exists = (id: string): boolean => {
      if (isPartSelection(id)) {
        return isPartSelectionInRange(id, activeLevel.value.outline.length)
      }
      return (
        value.equipment.some((item) => item.id === id) ||
        value.rows.some((item) => item.id === id) ||
        value.trays.some((item) => item.id === id) ||
        value.acPipes.some((item) => item.id === id) ||
        doc.value.stairs.some((item) => item.id === id) ||
        doc.value.openings.some((item) => item.id === id) ||
        (doc.value.guides ?? []).some((item) => item.id === id) ||
        doc.value.items.some((item) => item.id === id)
      )
    }
    const next = ids.filter(exists)
    if (next.length !== ids.length) selectionIds.value = next
  },
  { deep: false },
)

watch(historyVersion, () => {
  selectionIds.value = []
})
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

/* 导出合并入口（下拉）：SVG/PNG/JSON + 两类自查报告 */
.export-menu {
  position: relative;
  display: inline-block;
}

.export-menu > summary {
  list-style: none;
  cursor: pointer;
  user-select: none;
}

.export-menu > summary::-webkit-details-marker {
  display: none;
}

.export-menu-panel {
  position: absolute;
  top: calc(100% + 0.25rem);
  right: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  min-width: 11rem;
  padding: 0.2rem;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 0.35rem;
  box-shadow: 0 8px 24px rgb(15 23 42 / 12%);
}

.export-menu-panel button {
  padding: 0.3rem 0.45rem;
  font-size: 0.72rem;
  color: var(--color-base-content);
  text-align: left;
  background: none;
  border: 0;
  border-radius: 0.25rem;
  cursor: pointer;
}

.export-menu-panel button:hover {
  background: var(--color-base-200);
}

.export-menu-sep {
  height: 1px;
  margin: 0.2rem 0.3rem;
  background: var(--color-base-300);
}

/* 校核：实时徽章 + 规则与阈值折叠区 */
.live-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.15rem;
  height: 1.15rem;
  margin-left: 0.35rem;
  padding: 0 0.28rem;
  font-family: var(--font-mono);
  font-size: 0.6rem;
  font-weight: 700;
  color: var(--color-error-content);
  background: var(--color-error);
  border-radius: 999px;
}

.check-rules {
  margin-bottom: 0.35rem;
  font-size: 0.7rem;
  border: 1px solid var(--color-base-300);
  border-radius: 0.25rem;
}

.check-rules > summary {
  padding: 0.3rem 0.4rem;
  cursor: pointer;
  list-style: none;
}

.check-rules > summary::-webkit-details-marker {
  display: none;
}

.rules-off {
  margin-left: 0.3rem;
  opacity: 0.55;
}

.check-rules-body {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.2rem 0.4rem 0.4rem;
  border-top: 1px dashed var(--color-base-300);
}

.check-threshold-row {
  display: grid;
  grid-template-columns: 1fr 5.2rem 2.4rem;
  gap: 0.3rem;
  align-items: center;
}

.check-threshold-label {
  overflow: hidden;
  font-size: 0.66rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.check-threshold-unit {
  font-family: var(--font-mono);
  font-size: 0.6rem;
  opacity: 0.55;
}

.check-rules-hint {
  margin: 0.1rem 0;
  font-size: 0.62rem;
  line-height: 1.4;
  opacity: 0.55;
}

.check-rule-toggles {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.1rem 0.4rem;
  margin: 0.2rem 0;
}

.check-rule-toggle {
  display: flex;
  gap: 0.25rem;
  align-items: center;
  font-size: 0.64rem;
  opacity: 0.85;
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

/* ---------------- 第 2 步 · 静电地板 ---------------- */

.floor-mode {
  display: flex;
  flex-wrap: wrap;
  gap: 0.22rem;
  margin-bottom: 0.3rem;
}

.rl-sub-title {
  margin: 0.5rem 0 0.25rem;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--color-base-content);
  opacity: 0.8;
}

.floor-card .finish-list {
  margin: 0.2rem 0 0;
  padding-left: 0.9rem;
  font-size: 0.66rem;
  line-height: 1.55;
  list-style: disc;
}

.floor-bom {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.62rem;
}

.floor-bom th,
.floor-bom td {
  padding: 0.13rem 0.2rem;
  text-align: left;
  border-bottom: 1px dashed var(--color-base-300);
}

.floor-bom th {
  font-weight: 500;
  color: var(--color-base-content);
  opacity: 0.7;
}

.floor-bom td {
  font-family: var(--font-mono);
  text-align: right;
  white-space: nowrap;
}

.floor-area-list {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  margin-top: 0.35rem;
}

.floor-area-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.3rem;
  padding: 0.12rem 0.2rem;
  font-size: 0.62rem;
  background: var(--color-base-200);
  border-radius: 0.2rem;
}

.support-plan {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.4rem;
  margin-bottom: 0.3rem;
  font-size: 0.58rem;
  opacity: 0.75;
}

.support-plan-seed {
  padding: 0 0.25rem;
  font-family: var(--font-mono);
  background: var(--color-base-200);
  border-radius: 0.2rem;
}

/* ---------------- 设备清单 ---------------- */

.equipment-table-wrap {
  max-height: 16rem;
  overflow: auto;
  border: 1px solid var(--color-base-300);
  border-radius: 0.2rem;
}

.equipment-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.6rem;
}

.equipment-table th,
.equipment-table td {
  padding: 0.12rem 0.25rem;
  text-align: left;
  white-space: nowrap;
  border-bottom: 1px dashed var(--color-base-300);
}

.equipment-table thead th {
  position: sticky;
  top: 0;
  font-weight: 600;
  background: var(--color-base-200);
  z-index: 1;
}

.equipment-table td:nth-child(4) {
  white-space: normal;
}

/* 画布右上角的图例：只在第 2 步及以后出现 */
.floor-legend {
  position: absolute;
  top: 0.45rem;
  right: 0.45rem;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.25rem 0.5rem;
  max-width: 62%;
  padding: 0.22rem 0.45rem;
  font-size: 0.6rem;
  color: var(--color-base-content);
  pointer-events: auto;
  background: color-mix(in oklab, var(--color-base-100) 92%, transparent);
  border: 1px solid var(--color-base-300);
  border-radius: 0.25rem;
}

.floor-legend-title {
  padding: 0;
  color: inherit;
  font: inherit;
  font-weight: 700;
  letter-spacing: 0.04em;
  opacity: 0.7;
  background: none;
  border: 0;
  cursor: pointer;
}

.floor-legend-title:hover {
  color: var(--color-primary);
  opacity: 1;
}

.floor-legend.is-collapsed {
  gap: 0;
  padding: 0.18rem 0.4rem;
}

.floor-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
  padding: 0;
  color: inherit;
  font: inherit;
  background: none;
  border: 0;
  cursor: pointer;
}

.floor-legend-item:hover,
.floor-legend-item:focus-visible {
  color: var(--color-primary);
  outline: none;
}

.floor-legend-item:active {
  transform: scale(0.97);
}

.floor-swatch {
  display: inline-block;
  width: 1.05rem;
  height: 0.7rem;
  border-radius: 1px;
}

.floor-swatch.is-paved {
  background: rgb(148 163 184 / 22%);
  border: 1px solid rgb(100 116 139 / 45%);
}

.floor-swatch.is-unpaved {
  background: #fbfaf6;
  border: 1px dashed rgb(148 163 184 / 80%);
}

.floor-swatch.is-line {
  height: 0;
  background: transparent;
  border-radius: 0;
}

/* ---------------- 第 3 步 · 配套设备 ---------------- */

.support-list {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  max-height: 11rem;
  margin-bottom: 0.15rem;
  overflow-y: auto;
}

.support-row {
  display: flex;
  flex-direction: column;
  gap: 0.05rem;
  padding: 0.14rem 0.22rem;
  font-size: 0.62rem;
  background: var(--color-base-200);
  border-radius: 0.2rem;
  cursor: pointer;
}

.support-row.is-selected {
  outline: 1px solid var(--color-primary);
}

.support-row-name {
  line-height: 1.3;
}

.support-row-meta {
  font-family: var(--font-mono);
  font-size: 0.56rem;
  opacity: 0.6;
}

.rl-readout {
  font-family: var(--font-mono);
  font-size: 0.64rem;
  text-align: right;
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

.multi-align {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.25rem;
  margin-top: 0.45rem;
}

.brush-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem;
  padding: 0.25rem 0.4rem;
  margin-bottom: 0.4rem;
  font-size: 0.72rem;
  color: var(--color-base-content);
  background: color-mix(in oklab, var(--color-primary) 12%, transparent);
  border: 1px solid color-mix(in oklab, var(--color-primary) 35%, transparent);
  border-radius: 0.3rem;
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
