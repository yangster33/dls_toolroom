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
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { PhWarning } from '@phosphor-icons/vue'
import { downloadBlob } from '@/utils/download'
import { buildCheckCsv, buildCheckReport } from './checksReport'
import {
  CHECK_RULE_KEYS,
  CHECK_RULE_LABELS,
  CHECK_THRESHOLD_META,
  mergeCheckConfig,
  type CheckRuleKey,
  type CheckThresholdKey,
} from './model/checkConfig'
import { getToolById } from '@/tools/toolData'
import { useRoomLayoutDoc } from './useRoomLayoutDoc'
import { sceneToSvg } from './export'
import { optimizeAuto } from './engine/optimizer'
import { supportPlanOf } from './engine/support'
import {
  findManualItem,
  makeId,
  manualItemsOfStage,
  nextManualLabel,
  nextRowLabel,
  stageOfItem,
} from './model/doc'
import {
  MOUNT_LABELS,
  POWER_FAMILY_LABELS,
  equipmentListCsv,
  equipmentListRows,
  nextSupportLabel,
  propsOf,
  specSummary,
  supportDefault,
  supportParamFields,
  supportDisplayName,
  type EquipmentListRow,
} from './model/support'
import type {
  AcPipeItem,
  MountKind,
  PowerFamily,
  SceneAcPipe,
  SupportKind,
  SupportProps,
} from './model/types'
import {
  FLOOR_AREA_KIND_LABELS,
  FLOOR_HEIGHT_OPTIONS,
  FLOOR_LOAD_CLASS_LABELS,
  FLOOR_PANEL_OPTIONS,
  FLOOR_VENT_OPTIONS,
  floorOf,
  floorLabel,
  nextFloorAreaLabel,
} from './model/floor'
import type { FloorArea, FloorAreaKind, FloorLoadClass, FloorPanelSpec } from './model/types'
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
import { polygonArea } from './model/geom'
import { CABINET_LEGEND, PIPE_LEGEND, SUPPORT_LEGEND } from './ui/equipmentColors'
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
import {
  ALIGN_LABELS,
  addToSelection,
  alignSelection,
  idsInBox,
  moveItemsBy,
  normalizeSelection,
  rotateSelection,
  selectionBox,
  toggleInSelection,
  type AlignMode,
} from './model/multiSelect'
import { applyBrush, brushLabel, extractBrush, type BrushStyle } from './model/formatBrush'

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
  checkConfig,
  setCheckConfig,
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

const placement = usePlacementPrefs()
const { placeKindOf, placementFor } = placement
const setPlaceField = placement.setField
const resetPlacementFor = placement.reset

/** 吸附网格步长（mm）：与缩放解耦，存本地 */
const { snapGrid, legendCollapsed, toggleLegend } = useViewPrefs()

const stage = ref<StageKey>('room')
/** 当前步骤：与会话偏好一起记忆，刷新后回到原步骤（对标 DCDesigner 的"F5 不回到第一步"）。 */
const STEP_STORAGE_KEY = 'dls.room_layout.step.v1'
function readStoredStep(): StepKey {
  try {
    const raw = localStorage.getItem(STEP_STORAGE_KEY)
    if (!raw) return 'room'
    const found = availableSteps().find((step) => step.key === raw)
    return found ? found.key : 'room'
  } catch {
    return 'room'
  }
}
const activeStep = ref<StepKey>(readStoredStep())
const allSteps = hasAllStepsFlag()
const roomOnly = computed(() => !allSteps)
const showDownstream = computed(() => !roomOnly.value)
/**
 * 已解锁到第几步：第 0 步脚手架默认放行到第 2 步（第 2 步静电地板已落地）。
 * 「完成本步」按钮与内容解锁仍待第 3 步配套之后接，这里只是把已实现的步骤露出来。
 */
const unlockedStep = ref(3)
const visibleSteps = computed<StepSpec[]>(() => {
  const steps = availableSteps()
  return allSteps ? steps : steps.filter((step) => step.no <= unlockedStep.value)
})
const stepLabel = computed(() => stepSpec(activeStep.value).label)
const activeLevel = computed(() => activeLevelOf(doc.value, doc.value.activeLevelId))
const activeLevelId = computed(() => activeLevel.value.id)
const activeOpenings = computed(() =>
  doc.value.openings.filter((opening) => opening.levelId === activeLevelId.value),
)
const roomFinish = computed(() => stepSpec('room').finish?.(doc.value) ?? EMPTY_FINISH)

/* ---------------- 第 2 步 · 静电地板 ---------------- */

const activeFloor = computed(() => floorOf(activeLevel.value))
const floorKind = computed(() => activeFloor.value.kind)
const floorHeight = computed(() => (floorKind.value === 'none' ? 0 : activeFloor.value.height))
const floorClearHeight = computed(() => Math.max(0, activeLevel.value.height - floorHeight.value))
const floorPanelKey = computed(
  () => `${activeFloor.value.panel.w}x${activeFloor.value.panel.d}x${activeFloor.value.panel.t}`,
)
const floorAreas = computed<FloorArea[]>(() => activeFloor.value.areas)
const floorBom = computed(() => scene.value.floor?.bom ?? null)
const floorFinish = computed(() => stepSpec('floor').finish?.(doc.value) ?? EMPTY_FINISH)
/** 地板图例：只在第 2 步及以后出现（跳过地板时不出现） */
const showFloorLegend = computed(() => {
  if (activeStep.value === 'room') return false
  const floor = scene.value.floor
  return Boolean(floor && floor.kind !== 'none')
})
const showEquipmentLegend = computed(() => showEquipmentLayer.value)
const showPipeLegend = computed(() => scene.value.acPipes.length > 0)
const legendFlash = ref<{ key: string; nonce: number } | null>(null)
function flashLegend(key: string): void {
  legendFlash.value = { key, nonce: Date.now() }
}
const showCanvasLegend = computed(
  () => showFloorLegend.value || showEquipmentLegend.value || showPipeLegend.value,
)

/* ---------------- 第 3 步 · 配套设备 ---------------- */

/** 新建电源类时用哪个家族（整流/配电/列头） */
const powerFamily = ref<PowerFamily>('rectifier')
const supportEquipment = computed(() =>
  scene.value.equipment.filter(
    (item): item is typeof item & { kind: SupportKind } =>
      item.kind !== 'cabinet' && item.kind !== 'column',
  ),
)
const supportFinish = computed(
  () => stepSpec('support').finish?.(doc.value, scene.value) ?? EMPTY_FINISH,
)
const exteriorOpenings = computed(() =>
  doc.value.openings.filter((opening) => opening.openingKind === 'feeder-window'),
)
const acIndoorUnits = computed(() => scene.value.equipment.filter((item) => item.kind === 'ac'))
const acOutdoorUnits = computed(() =>
  scene.value.equipment.filter((item) => item.kind === 'ac-outdoor'),
)
/**
 * 设备清单只列「当前步骤画布上真的显示」的设备：
 * 第 3 步只显示配套，机柜要等第 4 步才上图，就单独给一行摘要而不进表。
 */
const equipmentRows = computed<EquipmentListRow[]>(() =>
  equipmentListRows(
    doc.value,
    showCabinetsLayer.value
      ? scene.value.equipment
      : scene.value.equipment.filter((item) => item.kind !== 'cabinet'),
  ),
)
const cabinetRowCount = computed(
  () => scene.value.equipment.filter((item) => item.kind === 'cabinet').length,
)
const acPipeRows = computed(() =>
  scene.value.acPipes.map((pipe, index) => ({
    no: index + 1,
    label: pipe.label,
    spec: `液管 φ${pipe.liquidDiameter} / 气管 φ${pipe.gasDiameter} / 保温 ${pipe.insulation}mm`,
    lengthM: pipe.length / 1000,
    refrigerantKg: pipe.refrigerantKg,
    from: acIndoorUnits.value.find((item) => item.id === pipe.fromEquipmentId)?.label ?? '—',
    to:
      acOutdoorUnits.value.find((item) => item.id === pipe.toEquipmentId)?.label ??
      (pipe.toOpeningId ? '外墙洞' : '至室外机（自由端）'),
  })),
)
const supportPlan = computed(() => supportPlanOf(doc.value))
const totalEquipmentWeight = computed(() =>
  equipmentRows.value
    .filter((row) => row.mount !== '挂墙' && row.name !== '空调室外机')
    .reduce((sum, row) => sum + row.weightKg, 0),
)
const acPipeItems = computed(() =>
  doc.value.items.filter((item): item is AcPipeItem => item.kind === 'ac-pipe'),
)
const acPipeTotal = computed(
  () => scene.value.acPipes.reduce((sum, pipe) => sum + pipe.length, 0) / 1000,
)
const acPipeRefrigerant = computed(() =>
  scene.value.acPipes.reduce((sum, pipe) => sum + pipe.refrigerantKg, 0),
)
/** 生成按钮：第 1 步以外都允许（原来只有 ?allSteps=1 才行） */
const generationAllowed = computed(() => allSteps || activeStep.value !== 'room')

/**
 * 每步该露出哪些画布图层（渐进式显示）。
 * 之前是 showDownstream 一刀切，结果第 3 步把设备全藏了。
 */
const stepLayers = computed(() => {
  const step = activeStep.value
  const none = { rows: false, equipment: false, cabinets: false, trays: false, cables: false }
  if (step === 'room' || step === 'floor') return none
  if (step === 'support') return { ...none, equipment: true }
  if (step === 'cabinets') return { ...none, rows: true, equipment: true, cabinets: true }
  if (step === 'trays')
    return { rows: true, equipment: true, cabinets: true, trays: true, cables: false }
  return { rows: true, equipment: true, cabinets: true, trays: true, cables: true }
})
const showEquipmentLayer = computed(() => allSteps || stepLayers.value.equipment)
const showCabinetsLayer = computed(() => allSteps || stepLayers.value.cabinets)
const showRowsLayer = computed(() => allSteps || stepLayers.value.rows)
const showTraysLayer = computed(() => allSteps || (stepLayers.value.trays && show.trays))
const showCablesLayer = computed(() => allSteps || (stepLayers.value.cables && show.cables))
/** 画不铺区时用哪种类型：结构面 / 防静电地坪 */
const floorCutKind = ref<FloorAreaKind>('none')
const floorSummary = computed(() => {
  if (floorKind.value === 'none') return `${activeLevel.value.name}：不铺地板（已跳过第 2 步）。`
  const area = floorBom.value ? (floorBom.value.areaMm2 / 1e6).toFixed(1) : '0.0'
  const elevation = activeLevel.value.elevation + floorHeight.value
  return `${activeLevel.value.name}：${floorLabel(activeLevel.value)} · 有效面积 ${area} m² · 地板面标高 ${elevation} mm`
})

function floorOfActive(draft: LayoutDoc) {
  const level = draft.levels.find((item) => item.id === draft.activeLevelId)
  if (!level) return null
  if (!level.floor) level.floor = floorOf(level)
  return level.floor
}

function setFloorKind(kind: 'raised' | 'none'): void {
  update(
    (draft) => {
      const floor = floorOfActive(draft)
      if (!floor) return
      floor.kind = kind
      if (kind === 'raised' && floor.mode !== 'manual') floor.mode = 'full'
    },
    kind === 'none' ? '跳过静电地板' : '铺静电地板',
  )
  notify(kind === 'none' ? '已跳过本步：不铺地板，标高按楼面计算' : '已恢复铺地板')
}

function setFloorMode(mode: 'full' | 'manual'): void {
  update(
    (draft) => {
      const floor = floorOfActive(draft)
      if (!floor) return
      floor.kind = 'raised'
      floor.mode = mode
    },
    mode === 'manual' ? '切到手工铺板区' : '切到默认全铺',
  )
  notify(
    mode === 'manual' ? '手工铺板区：用「画铺板区」画范围，超出墙外会自动裁掉' : '已切回默认全铺',
  )
}

function onFloorNumber(field: 'height', event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.height = Math.max(0, Math.round(value / 10) * 10)
  }, '改地板高度')
}

function onFloorPanel(event: Event): void {
  const raw = eventText(event)
  const [w, d, t] = raw.split('x').map((piece) => Number(piece))
  if (!w || !d) return
  update((draft) => {
    const floor = floorOfActive(draft)
    if (!floor) return
    floor.panel = {
      ...floor.panel,
      w: Math.max(100, w),
      d: Math.max(100, d),
      t: Math.max(1, t || floor.panel.t),
    } satisfies FloorPanelSpec
  }, '改板块规格')
}

function onFloorLoadClass(event: Event): void {
  const value = eventText(event) as FloorLoadClass
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.loadClass = value
  }, '改承载等级')
}

function onFloorLoss(event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.lossRate = Math.min(0.5, Math.max(0, Math.round(value) / 100))
  }, '改损耗率')
}

function onFloorVent(event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value)) return
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.ventRatio = Math.min(1, Math.max(0, Math.round(value) / 100))
  }, '改通风率')
}

function commitFloorCut(points: Point[]): void {
  if (points.length < 3) return
  update((draft) => {
    const floor = floorOfActive(draft)
    if (!floor) return
    floor.areas = [
      ...floor.areas,
      {
        id: makeId('floor-area'),
        kind: floorCutKind.value,
        ring: points.map((point) => ({ ...point })),
        label: nextFloorAreaLabel(floor.areas),
      },
    ]
  }, '画不铺区')
  tool.value = 'select'
  notify('已挖掉一块不铺区，材料表已重算')
}

function removeFloorArea(id: string): void {
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.areas = floor.areas.filter((area) => area.id !== id)
  }, '删不铺区')
}

function commitFloorArea(points: Point[]): void {
  if (points.length < 3) return
  let switched = false
  update((draft) => {
    const floor = floorOfActive(draft)
    if (!floor) return
    if (floor.mode !== 'manual') {
      floor.mode = 'manual'
      switched = true
    }
    floor.patches = [...floor.patches, points.map((point) => ({ ...point }))]
  }, '画铺板区')
  tool.value = 'select'
  notify(
    switched
      ? '已切到手工铺板区并加上这一片；再画会自动合并，墙外部分自动裁掉'
      : '铺板区已加上；多个面自动合并，墙外部分自动裁掉',
  )
}

function commitAcPipe(points: Point[]): void {
  if (points.length < 2) return
  const rules = doc.value.rules
  const start = points[0]!
  const end = points[points.length - 1]!
  let fromEquipmentId: string | undefined
  let bestDistance = Number.POSITIVE_INFINITY
  for (const item of scene.value.equipment) {
    if (item.kind !== 'ac') continue
    const center = { x: item.rect.x + item.rect.w / 2, y: item.rect.y + item.rect.h / 2 }
    const distance = Math.hypot(center.x - start.x, center.y - start.y)
    if (distance < bestDistance && distance <= 6000) {
      bestDistance = distance
      fromEquipmentId = item.id
    }
  }
  let toEquipmentId: string | undefined
  let bestOutdoor = Number.POSITIVE_INFINITY
  for (const item of scene.value.equipment) {
    if (item.kind !== 'ac-outdoor') continue
    const center = { x: item.rect.x + item.rect.w / 2, y: item.rect.y + item.rect.h / 2 }
    const distance = Math.hypot(center.x - end.x, center.y - end.y)
    if (distance < bestOutdoor && distance <= 4000) {
      bestOutdoor = distance
      toEquipmentId = item.id
    }
  }
  let toOpeningId: string | undefined
  let bestOpening = Number.POSITIVE_INFINITY
  for (const opening of exteriorOpenings.value) {
    const distance = Math.hypot(opening.point.x - end.x, opening.point.y - end.y)
    if (distance < bestOpening && distance <= 3000) {
      bestOpening = distance
      toOpeningId = opening.id
    }
  }
  const index = acPipeItems.value.length + 1
  const item: AcPipeItem = {
    id: makeId('ac-pipe'),
    kind: 'ac-pipe',
    levelId: activeLevelId.value,
    points: points.map((point) => ({ ...point })),
    medium: 'refrigerant',
    liquidDiameter: rules.acPipeLiquid,
    gasDiameter: rules.acPipeGas,
    insulation: 20,
    elevation: rules.acPipeElevation,
    label: `Φ${rules.acPipeLiquid}-${index}`,
    locked: true,
    ...(fromEquipmentId ? { fromEquipmentId } : {}),
    ...(toEquipmentId ? { toEquipmentId } : {}),
    ...(!toEquipmentId && toOpeningId ? { toOpeningId } : {}),
  }
  update((draft) => {
    draft.items.push(item)
  }, '画铜管')
  tool.value = 'select'
  notify('铜管已添加；长度与冷媒追加量已按液/气管成对计入材料表')
}

function updateSelectedProp(
  field: 'family' | 'mount' | 'wallHeight' | 'weightKg' | 'capacityKw',
  event: Event,
): void {
  const raw = eventText(event)
  patchSelected((item) => {
    if (
      item.kind === 'cabinet' ||
      item.kind === 'row' ||
      item.kind === 'tray' ||
      item.kind === 'ac-pipe'
    )
      return
    if (item.kind === 'column' || item.kind === 'keepout') return
    const props = item.props ?? { mount: 'floor' as const }
    if (field === 'family') {
      if (item.kind !== 'power') return
      props.family = raw as PowerFamily
    } else if (field === 'mount') {
      props.mount = raw === 'wall' ? 'wall' : 'floor'
      if (props.mount === 'wall') props.wallHeight = props.wallHeight ?? 1300
    } else {
      const value = Number(raw)
      if (!Number.isFinite(value)) return
      if (field === 'wallHeight') props.wallHeight = Math.max(0, value)
      if (field === 'weightKg') props.weightKg = Math.max(0, value)
      if (field === 'capacityKw') props.capacityKw = Math.max(0, value)
    }
    item.props = props
  }, '改配套属性')
}

type NumericPropKey =
  | 'ratedVoltage'
  | 'ratedCurrentA'
  | 'circuits'
  | 'groups'
  | 'cells'
  | 'capacityAh'
  | 'coolingKw'
  | 'airflowM3h'
  | 'tankLitres'
  | 'heightMm'

function updateSelectedParam(
  field: NumericPropKey | 'model' | 'refrigerant' | 'remark' | 'fuelType',
  event: Event,
): void {
  const raw = eventText(event)
  patchSelected((item) => {
    if (
      item.kind === 'cabinet' ||
      item.kind === 'row' ||
      item.kind === 'tray' ||
      item.kind === 'ac-pipe'
    )
      return
    if (item.kind === 'column' || item.kind === 'keepout') return
    const props = item.props ?? { mount: 'floor' as const }
    if (field === 'model' || field === 'refrigerant' || field === 'remark') {
      if (raw.trim()) props[field] = raw.trim()
      else delete props[field]
    } else if (field === 'fuelType') {
      props.fuelType = raw === 'gas' ? 'gas' : 'diesel'
    } else {
      const value = Number(raw)
      if (!Number.isFinite(value)) return
      props[field] = Math.max(0, value)
    }
    item.props = props
  }, '改设备参数')
}

function updatePipeParam(
  field: 'liquidDiameter' | 'gasDiameter' | 'insulation' | 'elevation' | 'fromEquipmentId',
  event: Event,
): void {
  const raw = eventText(event)
  update((draft) => {
    const pipe = draft.items.find((item) => item.id === selection.value)
    if (!pipe || pipe.kind !== 'ac-pipe') return
    if (field === 'fromEquipmentId') {
      if (raw) pipe.fromEquipmentId = raw
      else delete pipe.fromEquipmentId
      return
    }
    const value = Number(raw)
    if (!Number.isFinite(value)) return
    if (field === 'insulation' || field === 'elevation') pipe[field] = Math.max(0, value)
    else pipe[field] = Math.max(1, value)
    if (field === 'liquidDiameter') {
      const suffix = pipe.label.split('-').pop() ?? '1'
      pipe.label = `Φ${pipe.liquidDiameter}-${suffix}`
    }
  }, '改铜管参数')
}

function pipeEndKey(pipe: SceneAcPipe): string {
  if (pipe.toEquipmentId) return `eq:${pipe.toEquipmentId}`
  if (pipe.toOpeningId) return `op:${pipe.toOpeningId}`
  return ''
}

function updatePipeEnd(event: Event): void {
  const raw = eventText(event)
  update((draft) => {
    const pipe = draft.items.find((item) => item.id === selection.value)
    if (!pipe || pipe.kind !== 'ac-pipe') return
    delete pipe.toEquipmentId
    delete pipe.toOpeningId
    if (raw.startsWith('eq:')) pipe.toEquipmentId = raw.slice(3)
    else if (raw.startsWith('op:')) pipe.toOpeningId = raw.slice(3)
  }, '改铜管终点')
}

function removeFloorPatch(index: number): void {
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.patches = floor.patches.filter((_, position) => position !== index)
  }, '删铺板区')
}

function clearFloorPatches(): void {
  if (activeFloor.value.patches.length === 0) return
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.patches = []
  }, '清空铺板区')
  notify('铺板区已清空')
}

function clearFloorAreas(): void {
  if (floorAreas.value.length === 0) return
  update((draft) => {
    const floor = floorOfActive(draft)
    if (floor) floor.areas = []
  }, '清空不铺区')
  notify('不铺区已清空，恢复全铺')
}

/** 模式类工具（选择/手型/尺子/量角器）任何步骤都可用 */
const MODE_TOOL_KEYS: ToolMode[] = ['select', 'format-brush', 'pan', 'measure', 'measure-angle']
const allowedTools = computed<ToolMode[] | undefined>(() => {
  // 开发预览保持“全部工具”的旧行为，正式入口按当前步骤过滤。
  if (allSteps) return undefined
  const base = stepSpec(activeStep.value).tools
  return [...MODE_TOOL_KEYS, ...base.filter((key) => !MODE_TOOL_KEYS.includes(key))]
})
const tool = ref<ToolMode>('select')
/** 多选集合（有序，最后一个 = 主选中）；单值 `selection` 是它的兼容视图。 */
const selectionIds = ref<string[]>([])
const selection = computed<string | null>({
  get: () => selectionIds.value[selectionIds.value.length - 1] ?? null,
  set: (id: string | null) => {
    selectionIds.value = id ? [id] : []
  },
})
/** 格式刷：已拾取的规格 + 源名称（null = 未拾取） */
const brush = ref<{ style: BrushStyle; sourceLabel: string } | null>(null)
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
const canvasRef = ref<{
  fit: () => void
  zoomBy: (factor: number) => void
  flashNudge: (id: string) => void
} | null>(null)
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
const SUPPORT_PLACE_KINDS = [
  'power',
  'battery',
  'ac',
  'ac-outdoor',
  'generator',
  'ground-bar',
] as const
const activeSupportKind = computed<SupportKind | null>(() =>
  activePlaceKind.value &&
  (SUPPORT_PLACE_KINDS as readonly string[]).includes(activePlaceKind.value)
    ? (activePlaceKind.value as SupportKind)
    : null,
)
const activeSupportMount = computed<MountKind>(() => {
  const kind = activeSupportKind.value
  if (!kind || !activePlaceKind.value) return 'floor'
  const remembered = placement.propFor(activePlaceKind.value).mount
  if (remembered === 'wall' || remembered === 'floor') return remembered
  return supportDefault(kind, kind === 'power' ? powerFamily.value : undefined, doc.value).mount
})
const activeSupportFields = computed(() => {
  const kind = activeSupportKind.value
  if (!kind) return []
  return supportParamFields(kind, activeSupportMount.value)
})
const isOpeningPlaceKind = computed(
  () =>
    activePlaceKind.value === 'door' ||
    activePlaceKind.value === 'window' ||
    activePlaceKind.value === 'feeder-window',
)

const STAGE_LABELS: Record<StageKey, string> = {
  room: '基础',
  rows: '机柜列',
  cabinets: '机柜',
  support: '配套设备',
  trays: '走线架',
  cables: '线缆 / 校核',
}

const visibleChecks = computed(() => {
  const simpleStep = activeStep.value === 'room' || activeStep.value === 'floor'
  if (!roomOnly.value) return scene.value.checks
  return simpleStep
    ? scene.value.checks.filter((check) => check.key === 'room-area')
    : scene.value.checks
})
const visibleIssues = computed(() => {
  if (!roomOnly.value) return scene.value.issues
  const stages = stepSpec(activeStep.value).stages
  return scene.value.issues.filter((issue) => stages.includes(issue.stage))
})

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
  | { type: 'pipe'; item: SceneAcPipe }
  | { type: 'stair'; item: SceneStair }
  | { type: 'opening'; item: OpeningItem }
  | { type: 'guide'; item: GuideItem }
  | { type: 'column'; item: ColumnItem }
  | { type: 'keepout'; item: KeepoutItem }
  | { type: 'edge'; index: number; length: number; angle: number }
  | { type: 'vertex'; index: number; point: Point }

function entityOf(id: string | null): SelectedEntity | null {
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
  const pipe = scene.value.acPipes.find((item) => item.id === id)
  if (pipe) return { type: 'pipe', item: pipe }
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
}

const selectedEntity = computed(() => entityOf(selection.value))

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
  if (entity.type === 'pipe') return entity.item.label
  return entity.item.label
})

function entityTypeLabelOf(entity: SelectedEntity | null): string {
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
        'ac-outdoor': '空调室外机',
        generator: '油机',
        'ground-bar': '接地排',
        column: '柱',
      }[entity.item.kind] ?? entity.item.kind
    )
  }
  if (entity.type === 'opening') return OPENING_LABELS[entity.item.openingKind]
  return {
    row: '行带',
    tray: '走线架',
    pipe: '冷媒铜管',
    stair: '楼梯',
    guide: '辅助线',
    column: '柱',
    keepout: '禁布',
  }[entity.type]
}

const selectedEntityTypeLabel = computed(() => entityTypeLabelOf(selectedEntity.value))

/* ---------------- 多选（选择层地基） ---------------- */

const multiSelected = computed(() => selectionIds.value.length > 1)
const multiCount = computed(() => selectionIds.value.length)
const multiBox = computed(() =>
  multiSelected.value
    ? selectionBox(doc.value, scene.value, selectionIds.value, activeLevelId.value)
    : null,
)
const multiSummary = computed(() => {
  const counts = new Map<string, number>()
  for (const id of selectionIds.value) {
    const label = entityTypeLabelOf(entityOf(id)) || '对象'
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts.entries()].map(([label, count]) => `${label}×${count}`).join(' · ')
})

/** 多选共同尺寸：全是矩形类且宽/深一致时给具体值，否则 null（显示「—」）。 */
const multiSize = computed<{ w: number | null; h: number | null } | null>(() => {
  const ids = selectionIds.value
  if (ids.length < 2) return null
  const widths = new Set<number>()
  const heights = new Set<number>()
  for (const id of ids) {
    const entity = entityOf(id)
    if (!entity) return null
    if (
      entity.type !== 'equipment' &&
      entity.type !== 'column' &&
      entity.type !== 'keepout' &&
      entity.type !== 'stair'
    ) {
      return null
    }
    // 转了 90° 的对象，外接盒宽深与 rect 宽深互换，不能直接改
    if (entity.type === 'equipment' && (entity.item.rotation ?? 0) % 180 !== 0) return null
    const box = itemBoxOf(id)
    if (!box) return null
    widths.add(Math.round(box.width))
    heights.add(Math.round(box.height))
  }
  return {
    w: widths.size === 1 ? [...widths][0]! : null,
    h: heights.size === 1 ? [...heights][0]! : null,
  }
})

function itemBoxOf(id: string) {
  return selectionBox(doc.value, scene.value, [id], activeLevelId.value)
}

/** 画布 `select`：单选替换；格式刷工具下点空白 = 退出格式刷 */
function onCanvasSelect(id: string | null): void {
  if (id === null && tool.value === 'format-brush' && brush.value) {
    exitBrush()
    return
  }
  selection.value = id
}

/** Ctrl 单击：切换去留 */
function onToggleSelect(id: string): void {
  if (id.startsWith('#')) {
    selectionIds.value = [id]
    return
  }
  selectionIds.value = toggleInSelection(selectionIds.value, id)
}

/** Shift 单击：并入集合 */
function onAddSelect(id: string): void {
  if (id.startsWith('#')) {
    selectionIds.value = [id]
    return
  }
  selectionIds.value = addToSelection(selectionIds.value, id)
}

/** 空白拖框 */
function onSelectBox(rect: Rect): void {
  const ids = idsInBox(doc.value, scene.value, rect, activeLevelId.value)
  selectionIds.value = normalizeSelection(ids)
  if (ids.length) notify(`框选 ${ids.length} 项`)
}

function clearSelection(): void {
  selectionIds.value = []
}

/** 批量操作后把"自动项转固定"的旧 id 映射到新 id，保证选中态不丢。 */
function remapSelection(replacements: Array<{ from: string; to: string }>): void {
  if (!replacements.length) return
  const map = new Map(replacements.map((entry) => [entry.from, entry.to]))
  selectionIds.value = selectionIds.value.map((id) => map.get(id) ?? id)
}

/** 整组拖动（画布松手一次提交） */
function commitMoveMany(ids: string[], dx: number, dy: number): void {
  const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
  const outcome = moveItemsBy(draft, scene.value, ids, dx, dy, makeId)
  if (!outcome.moved.length && !outcome.fixed.length) return
  commit(draft, '整组移动')
  remapSelection(outcome.replacements)
  if (outcome.fixed.length) {
    notify(`整组移动：${outcome.fixed.length} 个自动项已转固定`)
  }
}

/** 集合整体微调（方向键）：1s 内同键合并为一步撤销 */
function nudgeSelectionBy(ids: string[], dx: number, dy: number): boolean {
  const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
  const outcome = moveItemsBy(draft, scene.value, ids, dx, dy, makeId)
  if (!outcome.moved.length && !outcome.fixed.length) return false
  commit(draft, '微调', { coalesce: `nudge:${[...ids].sort().join(',')}` })
  remapSelection(outcome.replacements)
  return true
}

/** 六向对齐 */
function alignMulti(mode: AlignMode): void {
  const ids = [...selectionIds.value]
  if (ids.length < 2) return
  const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
  const outcome = alignSelection(draft, scene.value, ids, mode, makeId, activeLevelId.value)
  if (!outcome.moved.length && !outcome.fixed.length) {
    notify(`${ALIGN_LABELS[mode]}：没有可移动的对象（门窗随墙）`)
    return
  }
  commit(draft, ALIGN_LABELS[mode])
  remapSelection(outcome.replacements)
  notify(`${ALIGN_LABELS[mode]}：${outcome.moved.length + outcome.fixed.length} 项`)
}

/** 批量旋转 90°（设备类） */
function rotateMulti(): void {
  const ids = [...selectionIds.value]
  if (ids.length < 2) return
  const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
  const result = rotateSelection(draft, scene.value, ids, makeId)
  if (!result.rotated.length && !result.fixed.length) {
    notify('选中的图元不支持旋转（行带 / 走线架 / 门窗）')
    return
  }
  commit(draft, '批量旋转 90°')
  remapSelection(result.replacements)
  notify(`已旋转 ${result.rotated.length + result.fixed.length} 项`)
}

/** 多值尺寸统一下发（只对手工项与楼梯生效） */
function multiSizeChange(field: 'w' | 'h', event: Event): void {
  const value = eventNumber(event)
  if (!Number.isFinite(value) || value < 100) return
  const ids = new Set(selectionIds.value)
  let changed = 0
  let skipped = 0
  update((draft) => {
    for (const item of draft.items) {
      if (!ids.has(item.id)) continue
      if (item.kind === 'row' || item.kind === 'tray' || item.kind === 'ac-pipe') {
        skipped += 1
        continue
      }
      if ('rotation' in item && (item.rotation ?? 0) % 180 !== 0) {
        skipped += 1
        continue
      }
      item.rect = { ...item.rect, [field]: Math.max(100, value) }
      changed += 1
    }
    for (const stair of draft.stairs) {
      if (!ids.has(stair.id)) continue
      stair.rect = { ...stair.rect, [field]: Math.max(100, value) }
      changed += 1
    }
  }, '批量改尺寸')
  const auto = selectionIds.value.length - changed - skipped
  if (auto > 0) notify(`已改 ${changed} 项；${auto} 个自动项需先拖动固定`)
}

/* ---------------- 格式刷 ---------------- */

function pickBrush(id: string): boolean {
  const style = extractBrush(doc.value, scene.value, id)
  if (!style) {
    notify('这个对象不能作格式源（辅助线 / 行带没有可刷的规格）')
    return false
  }
  brush.value = { style, sourceLabel: entityTypeLabelOf(entityOf(id)) || style.label }
  notify(`格式刷：已拾取「${brushLabel(style)}」，点同类图元套用`)
  return true
}

/** 多选卡：把主选中当格式源 */
function pickBrushFromPrimary(): void {
  const id = selection.value
  if (!id) return
  if (pickBrush(id)) tool.value = 'format-brush'
}

function brushTarget(id: string): void {
  if (!brush.value) {
    pickBrush(id)
    return
  }
  const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
  const result = applyBrush(draft, scene.value, id, brush.value.style, makeId)
  if (!result.ok) {
    notify(result.reason ?? '不能套用这个格式')
    return
  }
  commit(draft, '格式刷')
  notify(result.created ? '格式已套用（该自动项已转固定）' : '格式已套用')
}

function exitBrush(): void {
  brush.value = null
  if (tool.value === 'format-brush') tool.value = 'select'
}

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
  if (value !== 'format-brush') brush.value = null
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
    'place-generator': 'support',
    'place-ground-bar': 'support',
    'draw-ac-pipe': 'support',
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

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer)
  if (liveTimer) clearTimeout(liveTimer)
  window.removeEventListener('keydown', onGlobalKeyDown)
  window.removeEventListener('keyup', onGlobalKeyUp)
})

watch(historyVersion, () => {
  selectionIds.value = []
})

watch(activeStep, (next) => {
  try {
    localStorage.setItem(STEP_STORAGE_KEY, next)
  } catch {
    // 存储不可用时忽略：仅内存记忆
  }
})

function isTypingTarget(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null
  if (!target) return false
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return true
  if (target.isContentEditable) return true
  return target.closest('button, a, [role="button"]') !== null
}

/** 单键切工具（只列当前步骤开放的工具，避免按了没反应的"幽灵快捷键"）。 */
const TOOL_KEYS: Record<string, ToolMode> = {
  v: 'select',
  s: 'format-brush',
  h: 'pan',
  m: 'measure',
  w: 'draw-room',
  g: 'draw-guide',
  c: 'place-column',
  d: 'place-door',
  n: 'place-window',
  t: 'draw-tray',
  r: 'place-row',
  b: 'place-cabinet',
  p: 'place-power',
  a: 'place-ac',
}

/** 方向键微调：1mm / Alt 10mm / Shift 100mm；多选时整组生效。返回是否处理。 */
function handleNudgeKey(event: KeyboardEvent): boolean {
  const ids = selectionIds.value.filter((id) => !id.startsWith('#'))
  if (!ids.length) return false
  const step = event.shiftKey ? 100 : event.altKey ? 10 : 1
  const delta = {
    ArrowUp: [0, step],
    ArrowDown: [0, -step],
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
  }[event.key] as [number, number] | undefined
  if (!delta) return false
  event.preventDefault()
  if (!nudgeSelectionBy(ids, delta[0], delta[1])) {
    notify('该图元不支持方向键微调（门窗随墙移动）')
  } else {
    // 微调后 1s 内的尺寸/净距气泡（多选取主选中）
    canvasRef.value?.flashNudge(ids[ids.length - 1]!)
  }
  return true
}

function onGlobalKeyDown(event: KeyboardEvent): void {
  if (isTypingTarget(event)) return
  if (event.key === 'Escape' && brush.value) {
    event.preventDefault()
    exitBrush()
    return
  }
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
  if (!mod && handleNudgeKey(event)) return
  if (!mod && !event.altKey && !event.shiftKey && TOOL_KEYS[key]) {
    const next = TOOL_KEYS[key]!
    if (next === 'format-brush' && tool.value === 'format-brush') {
      event.preventDefault()
      exitBrush()
      return
    }
    const allowed = stepSpec(activeStep.value).tools
    if (allowed.includes(next) || MODE_TOOL_KEYS.includes(next)) {
      event.preventDefault()
      tool.value = next
      notify(`工具：${toolSpecOf(next).label}`)
    }
    return
  }
  if (
    event.code === 'Space' &&
    !event.repeat &&
    spacePrevTool.value === null &&
    tool.value !== 'pan'
  ) {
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

function placementPropText(key: keyof SupportProps): string {
  const kind = activeSupportKind.value
  if (!kind || !activePlaceKind.value) return ''
  const remembered = placement.propFor(activePlaceKind.value)[key]
  if (remembered !== undefined) return String(remembered)
  const preset = supportDefault(kind, kind === 'power' ? powerFamily.value : undefined, doc.value)
  const fallback = (preset as unknown as Record<string, unknown>)[key as string]
  if (fallback !== undefined) return String(fallback)
  if (key === 'mount') return activeSupportMount.value
  if (key === 'family' && kind === 'power') return powerFamily.value
  return ''
}

function setPlacementProp(key: keyof SupportProps, event: Event): void {
  const kind = activeSupportKind.value
  const placeKind = activePlaceKind.value
  if (!kind || !placeKind) return
  const target = event.target as HTMLInputElement | HTMLSelectElement
  const raw = target.value
  if (key === 'family') {
    const family = raw as PowerFamily
    placement.setProp(placeKind, 'family', family)
    powerFamily.value = family
    return
  }
  if (key === 'mount') {
    placement.setProp(placeKind, 'mount', raw === 'wall' ? 'wall' : 'floor')
    return
  }
  if (key === 'fuelType') {
    placement.setProp(placeKind, 'fuelType', raw === 'gas' ? 'gas' : 'diesel')
    return
  }
  if (key === 'model' || key === 'refrigerant' || key === 'remark') {
    placement.setProp(placeKind, key, raw)
    return
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) return
  placement.setProp(placeKind, key, Math.max(0, value))
}

function resetActiveSupportProps(): void {
  placement.resetProps(tool.value)
  notify('已清空该设备的预置参数，恢复默认值')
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

/* ---------------- 校核配置（阈值 / 开关） ---------------- */

function onThresholdChange(key: CheckThresholdKey, event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  setCheckConfig(
    mergeCheckConfig({
      thresholds: { ...checkConfig.value.thresholds, [key]: value },
      disabled: checkConfig.value.disabled,
    }),
  )
}

function onRuleToggle(key: CheckRuleKey, event: Event): void {
  const on = (event.target as HTMLInputElement).checked
  const disabled = new Set<string>(checkConfig.value.disabled)
  if (on) disabled.delete(key)
  else disabled.add(key)
  setCheckConfig(
    mergeCheckConfig({
      thresholds: checkConfig.value.thresholds,
      disabled: [...disabled],
    }),
  )
}

function resetCheckConfig(): void {
  setCheckConfig(mergeCheckConfig(null))
  notify('校核阈值已恢复默认')
}

/* ---------------- 实时检查徽章（防抖 900ms + 只报增量） ---------------- */

const LIVE_CHECK_KEYS = ['overlap', 'inside'] as const
const liveBadge = ref(0)
const livePrev = ref<Set<string> | null>(null)
let liveTimer: ReturnType<typeof setTimeout> | null = null

watch(
  () => scene.value.checks,
  (checks) => {
    if (liveTimer) clearTimeout(liveTimer)
    liveTimer = setTimeout(() => {
      liveTimer = null
      const keys = new Set<string>()
      for (const check of checks) {
        if (!(LIVE_CHECK_KEYS as readonly string[]).includes(check.key)) continue
        for (const issue of check.issues ?? []) {
          keys.add(`${check.key}:${issue.elementIds.join(',')}`)
        }
      }
      liveBadge.value = keys.size
      const prev = livePrev.value
      if (prev) {
        const added = [...keys].filter((key) => !prev.has(key)).length
        if (added > 0) notify(`新增 ${added} 处布局问题`)
        else if (!keys.size && prev.size) notify('布局问题已全部解决')
      }
      livePrev.value = keys
    }, 900)
  },
)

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

/** 第 3 步：清空本步手工布置（配套 + 铜管），回到“未布置”的干净状态。 */
function resetSupportStep(): void {
  update((draft) => {
    draft.items = draft.items.filter(
      (item) =>
        item.kind !== 'ac-pipe' &&
        item.kind !== 'power' &&
        item.kind !== 'battery' &&
        item.kind !== 'ac' &&
        item.kind !== 'ac-outdoor' &&
        item.kind !== 'generator' &&
        item.kind !== 'ground-bar',
    )
    draft.goals.powerCount = 4
    draft.goals.distributionCount = 1
    draft.goals.batteryCount = 4
    draft.goals.acCount = 4
    draft.goals.generatorCount = 0
    draft.auto.supportSeed = 20261118
  }, '重置配套设备')
  selection.value = null
  notify('配套设备已重置：手工配套与铜管已清空，目标恢复默认')
}

/** 第 3 步：换一个种子 → 一套新的布放方案（电源侧/空调墙/间距都变）。 */
function randomizeSupport(): void {
  update((draft) => {
    // 手工项会挡住新方案，随机前先清掉本步手工配套与铜管
    draft.items = draft.items.filter(
      (item) =>
        item.kind !== 'ac-pipe' &&
        item.kind !== 'power' &&
        item.kind !== 'battery' &&
        item.kind !== 'ac' &&
        item.kind !== 'ac-outdoor' &&
        item.kind !== 'generator' &&
        item.kind !== 'ground-bar',
    )
    draft.auto.supportSeed = Math.floor(Math.random() * 900_000_000) + 1
    draft.auto.powerSide = 'auto'
    draft.auto.batterySide = 'auto'
  }, '随机配套方案')
  if (mode.value === 'manual') generateTo('support')
  selection.value = null
  const plan = supportPlanOf(doc.value)
  notify(
    `新方案 #${plan.seed}：电源靠${plan.powerSide === 'left' ? '左' : '右'}、空调靠${
      plan.acWall === 'bottom' ? '下' : '上'
    }、起始 ${plan.inset}、柜距 ${plan.gap}`,
  )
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
      outline.splice(
        0,
        outline.length,
        { x: 0, y: 0 },
        { x: 12000, y: 0 },
        { x: 12000, y: 8000 },
        { x: 0, y: 8000 },
      )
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
  const next = (((Math.round(value * 10) / 10) % 360) + 360) % 360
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
  notify(
    `已调整 P${payload.index + 1}→P${((payload.index + 1) % payload.outline.length) + 1} 墙边，相邻边自动伸缩`,
  )
}

function insertVertex(index: number, point: Point): void {
  update((draft) => {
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
      } else if (target.kind !== 'tray' && target.kind !== 'ac-pipe') {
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
  else if (placeTool === 'place-ac-outdoor') placeSupport('ac-outdoor', point)
  else if (placeTool === 'place-generator') placeSupport('generator', point)
  else if (placeTool === 'place-ground-bar') placeSupport('ground-bar', point)
  else if (placeTool === 'place-column') placeStructure('column', point)
  else if (placeTool === 'place-keepout') placeStructure('keepout', point)
  else if (placeTool === 'place-stair') placeStair(point)
}

function centeredRect(point: Point, w: number, h: number): Rect {
  // 只取整到 mm：光标已经被吸附引擎对齐到参考线，这里再按 100 mm 取整会把对齐结果推走
  return {
    x: Math.round(point.x - w / 2),
    y: Math.round(point.y - h / 2),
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
  else if (placeTool === 'place-ac-outdoor') placeSupport('ac-outdoor', center, rect)
  else if (placeTool === 'place-generator') placeSupport('generator', center, rect)
  else if (placeTool === 'place-ground-bar') placeSupport('ground-bar', center, rect)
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

function commitOpening(id: string, point: Point, angle: number, wallEdgeIndex: number): void {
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
  kind: 'power' | 'battery' | 'ac' | 'ac-outdoor' | 'generator' | 'ground-bar',
): {
  w: number
  h: number
  rotation: number
} {
  const placement = placementFor(`place-${kind}` as ToolMode)
  if (placement) return { w: placement.w, h: placement.h, rotation: placement.rotation }
  const preset = supportDefault(kind, kind === 'power' ? powerFamily.value : undefined, doc.value)
  return { w: preset.w, h: preset.d, rotation: 0 }
}

function placeSupport(
  kind: 'power' | 'battery' | 'ac' | 'ac-outdoor' | 'generator' | 'ground-bar',
  point: Point,
  rectOverride?: Rect,
): void {
  const size = supportSize(kind)
  const { w, h } = rectOverride ?? { w: size.w, h: size.h }
  const family = kind === 'power' ? powerFamily.value : undefined
  const rect = rectOverride ?? centeredRect(point, w, h)
  const label = nextSupportLabel(kind, family, new Set(allLabels()), rect)
  const id = makeId(`man-${kind}`)
  const remembered = activePlaceKind.value === kind ? placement.propFor(kind) : {}
  const preset = supportDefault(kind, family, doc.value)
  const props = propsOf(
    kind,
    {
      ...preset,
      ...remembered,
      ...(family ? { family } : {}),
      mount: remembered.mount ?? preset.mount,
    } as SupportProps,
    doc.value,
  )
  const item: EquipmentItem = {
    id,
    kind,
    rect,
    label,
    rotation: rectOverride ? 0 : size.rotation,
    props,
    locked: true,
  }
  update((draft) => {
    draft.items.push(item)
  }, '放配套')
  selection.value = id
}

function placeStructure(kind: 'column' | 'keepout', point: Point, rectOverride?: Rect): void {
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
    if (item.kind === 'tray' || item.kind === 'ac-pipe') return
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
      item.kind === 'generator' ||
      item.kind === 'ground-bar'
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

function updateStairNumber(field: 'width' | 'x' | 'y' | 'w' | 'h', event: Event): void {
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
  notify(
    `P${ends.index + 1}→P${((ends.index + 1) % activeLevel.value.outline.length) + 1} 已改为 ${formatLength(value)}`,
  )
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

/** 单个图元在草稿里的删除语义：直接删 / 转换布占位 / 跳过。 */
function removeInDraft(draft: LayoutDoc, id: string): 'removed' | 'keepout' | 'skip' {
  if ((draft.guides ?? []).some((item) => item.id === id)) {
    draft.guides = (draft.guides ?? []).filter((item) => item.id !== id)
    return 'removed'
  }
  if (draft.stairs.some((item) => item.id === id)) {
    draft.stairs = draft.stairs.filter((item) => item.id !== id)
    return 'removed'
  }
  if (draft.openings.some((item) => item.id === id)) {
    draft.openings = draft.openings.filter((item) => item.id !== id)
    return 'removed'
  }
  if (findManualItem(draft, id)) {
    draft.items = draft.items.filter((item) => item.id !== id)
    return 'removed'
  }
  const equipment = scene.value.equipment.find((item) => item.id === id)
  if (equipment) {
    draft.items.push({
      id: makeId('man-keepout'),
      kind: 'keepout',
      rect: { ...equipment.rect },
      label: '手动空位',
      locked: true,
    })
    return 'keepout'
  }
  const row = scene.value.rows.find((item) => item.id === id)
  if (row) {
    draft.items.push({
      id: makeId('man-keepout'),
      kind: 'keepout',
      rect: { x: row.x, y: row.y, w: row.length, h: row.depth },
      label: '手动空位',
      locked: true,
    })
    return 'keepout'
  }
  return 'skip'
}

function deleteSelection(): void {
  const ids = selectionIds.value.filter((id) => !id.startsWith('#'))
  if (!ids.length) {
    // 墙边/顶点是单值零件，沿用原来的删点语义
    const id = selection.value
    if (!id) return
    const part = decodeSelection(id)
    if (!part) return
    const count = activeLevel.value.outline.length
    if (part.kind === 'vertex') deleteVertex(part.index)
    else deleteVertex((part.index + 1) % count)
    return
  }
  const counts = { removed: 0, keepout: 0, skip: 0 }
  update(
    (draft) => {
      for (const id of ids) counts[removeInDraft(draft, id)] += 1
    },
    ids.length > 1 ? '批量删除' : '删除',
  )
  selectionIds.value = []
  if (ids.length > 1) {
    const done = counts.removed + counts.keepout
    notify(`已删除 ${done} 项${counts.skip ? `，${counts.skip} 项自动走线架跳过` : ''}`)
  } else if (counts.keepout) {
    notify('已放置“手动空位”禁布，自动补足不会再把设备放回这里')
  } else if (counts.skip) {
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

function exportEquipmentList(): void {
  const rows = equipmentRows.value
  const pad = (value: number) => String(value).padStart(2, '0')
  const now = new Date()
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
  const quote = (cell: unknown) => `"${String(cell ?? '').replace(/"/g, '""')}"`
  const lines: string[] = []
  lines.push(quote('机房平面图设备清单'))
  lines.push(`${quote('项目')},${quote(doc.value.name || '未命名')}`)
  lines.push(`${quote('导出时间')},${quote(stamp)}`)
  lines.push(
    `${quote('设备合计')},${quote(`${rows.length} 台（铜管 ${acPipeRows.value.length} 段）`)}`,
  )
  lines.push('')
  // 一、类别汇总：按「名称 + 规格」聚合，给报价/采购用
  lines.push(quote('一、类别汇总'))
  lines.push(['类别', '规格参数', '数量', '合计重量(kg)'].map(quote).join(','))
  const summary = new Map<string, { name: string; spec: string; count: number; weight: number }>()
  for (const row of rows) {
    const key = `${row.name}\u0000${row.spec}`
    const entry = summary.get(key) ?? { name: row.name, spec: row.spec, count: 0, weight: 0 }
    entry.count += 1
    entry.weight += row.weightKg || 0
    summary.set(key, entry)
  }
  for (const entry of [...summary.values()].sort((a, b) => b.count - a.count)) {
    lines.push([entry.name, entry.spec, entry.count, Math.round(entry.weight)].map(quote).join(','))
  }
  lines.push('')
  // 二、设备明细
  lines.push(quote('二、设备明细'))
  lines.push(equipmentListCsv(rows))
  if (acPipeRows.value.length > 0) {
    lines.push('')
    lines.push(quote('三、空调铜管'))
    lines.push(['序号', '编号', '规格', '长度(m)', '冷媒(kg)', '起点', '终点'].map(quote).join(','))
    for (const pipe of acPipeRows.value) {
      lines.push(
        [
          pipe.no,
          pipe.label,
          pipe.spec,
          pipe.lengthM.toFixed(1),
          pipe.refrigerantKg,
          pipe.from,
          pipe.to,
        ]
          .map(quote)
          .join(','),
      )
    }
  }
  downloadBlob(
    new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
    'room-layout-equipment.csv',
  )
  notify(`设备清单已导出：${rows.length} 台设备 · ${acPipeRows.value.length} 段铜管`)
}

const exportMenu = ref<HTMLDetailsElement | null>(null)

/** 导出下拉：执行动作后自动收起（对标 DCDesigner 的合并导出入口）。 */
function runExport(action: () => void | Promise<void>): void {
  const result = action()
  const close = () => {
    if (exportMenu.value) exportMenu.value.open = false
  }
  if (result instanceof Promise) void result.finally(close)
  else close()
}

/** 自查报告（Markdown）：概览 + 检查项 + 逐条问题 + 免责。 */
function exportReportMd(): void {
  const md = buildCheckReport(doc.value, scene.value.checks, { tool: toolConfig?.name })
  downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), 'room-layout-自查报告.md')
}

/** 自查报告（CSV，带 BOM 便于 Excel 直接打开）。 */
function exportReportCsv(): void {
  const csv = buildCheckCsv(doc.value, scene.value.checks, { tool: toolConfig?.name })
  downloadBlob(
    new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }),
    'room-layout-自查报告.csv',
  )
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
