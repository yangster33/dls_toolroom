<template>
  <div class="sheet-page">
    <header class="page-head">
      <div class="page-title">
        <p class="eyebrow">
          <PhFrameCorners weight="fill" aria-hidden="true" />
          SHEET TEMPLATE / GB
        </p>
        <h1>{{ toolConfig?.name || '图框图签生成' }}</h1>
        <p class="page-desc">
          A0~A5 图幅、国标风格图框、交互式图签设计；支持 JSON Schema、SVG、DXF 导出。
        </p>
      </div>
      <div class="page-actions">
        <div class="segmented layout-switch" role="group" aria-label="布局">
          <button
            type="button"
            :class="{ active: panelMode === 'compact' }"
            @click="setPanelMode('compact')"
          >
            精简
          </button>
          <button
            type="button"
            :class="{ active: panelMode === 'full' }"
            @click="setPanelMode('full')"
          >
            完整
          </button>
        </div>
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="!history.length"
          @click="undo"
        >
          <PhArrowCounterClockwise aria-hidden="true" />
          撤销
        </button>
        <button type="button" class="btn btn-sm btn-ghost" :disabled="!future.length" @click="redo">
          <PhArrowClockwise aria-hidden="true" />
          重做
        </button>
        <button type="button" class="btn btn-sm btn-ghost" @click="reset">
          <PhArrowUpRight aria-hidden="true" />
          重置
        </button>
        <button type="button" class="btn btn-sm btn-primary" @click="exportJson">
          <PhFileCode aria-hidden="true" />
          导出 JSON
        </button>
      </div>
    </header>

    <div class="notice">
      <PhInfo weight="fill" aria-hidden="true" />
      <p>
        图幅参考 <span class="readout">GB/T 14689-2008</span>，标题栏参考
        <span class="readout">GB/T 10609.1-2008</span>，字高参考
        <span class="readout">GB/T 14691-1993</span>。内置模板为常用 GB 风格，单元格可自由调整。
      </p>
    </div>

    <div v-if="draftNotice" class="draft-notice">
      <PhWarning weight="fill" aria-hidden="true" />
      <p>
        检测到上次本地草稿有 {{ draftNotice.errors }} 个错误 / {{ draftNotice.warnings }} 个警告，
        已载入默认模板。可以恢复草稿后继续修复。
      </p>
      <button type="button" class="btn btn-xs" @click="restoreDraft">恢复草稿</button>
      <button type="button" class="btn btn-xs btn-ghost" @click="dismissDraft">忽略</button>
    </div>

    <div
      ref="workbenchRef"
      class="workbench"
      :class="{ compact: isCompact }"
      :style="workbenchStyle"
    >
      <div v-if="isCompact" class="compact-bar">
        <div class="compact-field">
          <span class="compact-label">图幅</span>
          <div class="segmented six compact-seg" role="group" aria-label="图幅">
            <button
              v-for="size in paperSizes"
              :key="`bar-${size}`"
              type="button"
              :class="{ active: doc.template.paper.size === size }"
              @click="setPaper(size)"
            >
              {{ size }}
            </button>
          </div>
        </div>
        <div class="segmented compact-seg" role="group" aria-label="方向">
          <button
            type="button"
            :class="{ active: doc.template.paper.orientation === 'landscape' }"
            @click="setOrientation('landscape')"
          >
            横版
          </button>
          <button
            type="button"
            :class="{ active: doc.template.paper.orientation === 'portrait' }"
            @click="setOrientation('portrait')"
          >
            竖版
          </button>
        </div>
        <div class="segmented three compact-seg" role="group" aria-label="图签模板">
          <button
            type="button"
            :class="{ active: activeTemplateKind === 'gb' }"
            @click="setTemplateKind('gb')"
          >
            GB
          </button>
          <button
            type="button"
            :class="{ active: activeTemplateKind === 'simple' }"
            @click="setTemplateKind('simple')"
          >
            简洁
          </button>
          <button
            type="button"
            :class="{ active: activeTemplateKind === 'minimal' }"
            @click="setTemplateKind('minimal')"
          >
            极简
          </button>
        </div>
        <span class="compact-spacer"></span>
        <button type="button" class="btn btn-sm btn-ghost" @click="openLeftDrawer">更多设置</button>
        <button type="button" class="btn btn-sm btn-ghost" @click="openRightDrawer">单元格</button>
        <button type="button" class="btn btn-sm btn-ghost" @click="openRightDrawer">
          校验 {{ errorCount }} 错误 / {{ warningCount }} 警告
        </button>
      </div>

      <div
        v-if="isCompact && hasOpenDrawer"
        class="drawer-backdrop"
        aria-hidden="true"
        @click="closeDrawers"
      ></div>

      <aside
        v-if="!isCompact || leftDrawerOpen"
        class="panel left-panel"
        :class="{ 'drawer-panel': isCompact }"
        @pointerdown.stop
      >
        <div v-if="isCompact" class="drawer-head">
          <h2>设置</h2>
          <button type="button" class="drawer-close" @click="closeDrawers">关闭</button>
        </div>
        <section class="panel-section">
          <div class="panel-head">
            <h2>图幅</h2>
            <span class="panel-hint">{{ paperLabel }}</span>
          </div>
          <div class="segmented six" role="group" aria-label="图幅">
            <button
              v-for="size in paperSizes"
              :key="size"
              type="button"
              :class="{ active: doc.template.paper.size === size }"
              @click="setPaper(size)"
            >
              {{ size }}
            </button>
          </div>
          <div class="segmented" role="group" aria-label="方向">
            <button
              type="button"
              :class="{ active: doc.template.paper.orientation === 'landscape' }"
              @click="setOrientation('landscape')"
            >
              横版
            </button>
            <button
              type="button"
              :class="{ active: doc.template.paper.orientation === 'portrait' }"
              @click="setOrientation('portrait')"
            >
              竖版
            </button>
          </div>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>边距 / 图框</h2>
            <span class="panel-hint">mm</span>
          </div>
          <div class="field-grid two">
            <label class="field">
              <span>装订边</span>
              <input v-model.number="doc.template.margins.binding" type="number" min="0" step="1" />
            </label>
            <label class="field">
              <span>上</span>
              <input v-model.number="doc.template.margins.top" type="number" min="0" step="1" />
            </label>
            <label class="field">
              <span>下</span>
              <input v-model.number="doc.template.margins.bottom" type="number" min="0" step="1" />
            </label>
            <label class="field">
              <span>左</span>
              <input v-model.number="doc.template.margins.left" type="number" min="0" step="1" />
            </label>
            <label class="field">
              <span>右</span>
              <input v-model.number="doc.template.margins.right" type="number" min="0" step="1" />
            </label>
            <label class="field">
              <span>图框线宽</span>
              <input
                v-model.number="doc.template.frame.lineWidth"
                type="number"
                min="0.1"
                step="0.1"
              />
            </label>
          </div>
          <div class="segmented" role="group" aria-label="装订边">
            <button
              type="button"
              :class="{ active: doc.template.bindingEdge === 'left' }"
              @click="setBindingEdge('left')"
            >
              左侧装订
            </button>
            <button
              type="button"
              :class="{ active: doc.template.bindingEdge === 'right' }"
              @click="setBindingEdge('right')"
            >
              右侧装订
            </button>
          </div>
          <div class="check-row">
            <label class="check">
              <input v-model="doc.template.frame.centeringMarks" type="checkbox" />
              对中符号
            </label>
            <label class="check">
              <input v-model="doc.template.frame.zoneMarking" type="checkbox" />
              分区标记
            </label>
          </div>
          <button type="button" class="btn btn-sm btn-ghost wide" @click="applyBindingMargins">
            按装订边重算边距
          </button>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>字体 / 字高</h2>
            <span class="panel-hint">GB/T 14691</span>
          </div>
          <label class="field">
            <span>字体</span>
            <select :value="fontPreset" @change="setFontPreset">
              <option v-for="preset in fontPresets" :key="preset.value" :value="preset.value">
                {{ preset.label }}
              </option>
              <option value="custom">自定义…</option>
            </select>
          </label>
          <label v-if="fontPreset === 'custom'" class="field">
            <span>font-family</span>
            <input
              v-model="doc.template.styles.fontFamily"
              type="text"
              placeholder="如：'Microsoft YaHei', sans-serif"
            />
          </label>
          <div class="font-rows">
            <div v-for="row in fontRows" :key="row.key" class="font-row">
              <span>{{ row.label }}</span>
              <input
                v-model.number="row.style.fontSize"
                type="number"
                min="1"
                max="30"
                step="0.1"
              />
              <label class="font-bold" :title="`${row.label}是否加粗`">
                <input v-model="row.style.bold" type="checkbox" />
                粗
              </label>
              <button
                type="button"
                class="mini-btn"
                title="吸附到标准字高"
                @click="snapFont(row.key)"
              >
                吸附
              </button>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-ghost wide" @click="applyRecommendedFonts">
            按图幅推荐
          </button>
          <p class="hint">标准系列：1.8 / 2.5 / 3.5 / 5 / 7 / 10 / 14 / 20 mm</p>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>图签</h2>
            <span class="panel-hint">{{ titleBlockCells.length }} 单元格</span>
          </div>
          <div class="segmented three" role="group" aria-label="图签模板">
            <button
              type="button"
              :class="{ active: activeTemplateKind === 'gb' }"
              @click="setTemplateKind('gb')"
            >
              GB 风格
            </button>
            <button
              type="button"
              :class="{ active: activeTemplateKind === 'simple' }"
              @click="setTemplateKind('simple')"
            >
              简洁
            </button>
            <button
              type="button"
              :class="{ active: activeTemplateKind === 'minimal' }"
              @click="setTemplateKind('minimal')"
            >
              极简
            </button>
          </div>
          <p class="hint">
            GB
            风格包含更改区、签字区、材料/比例区等标准分区，因此会有跨行/跨列单元格；需要更少合并时可选“简洁”或“极简”。
          </p>
          <div class="field-grid two">
            <label class="field">
              <span>宽</span>
              <input
                v-model.number="doc.template.titleBlock.width"
                type="number"
                min="40"
                step="1"
              />
            </label>
            <label class="field">
              <span>高</span>
              <input
                v-model.number="doc.template.titleBlock.height"
                type="number"
                min="20"
                step="1"
              />
            </label>
          </div>
          <label class="field">
            <span>位置</span>
            <select v-model="doc.template.titleBlock.position">
              <option value="bottom-right">右下</option>
              <option value="bottom-left">左下</option>
              <option value="top-right">右上</option>
              <option value="top-left">左上</option>
            </select>
          </label>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>显示</h2>
            <span class="panel-hint">元素级开关</span>
          </div>
          <div class="view-actions">
            <button type="button" class="mini-btn" @click="setAllView(true)">全部显示</button>
            <button type="button" class="mini-btn" @click="setAllView(false)">全部隐藏</button>
          </div>
          <div v-for="group in viewTree" :key="group.id" class="view-group">
            <div class="view-group-head">
              <span>{{ group.label }}</span>
              <span class="view-group-state" :class="viewGroupState(group)">{{
                viewGroupStateLabel(group)
              }}</span>
              <button type="button" class="mini-btn" @click="toggleParent(group, true)">
                全显
              </button>
              <button type="button" class="mini-btn" @click="toggleParent(group, false)">
                全隐
              </button>
            </div>
            <label v-for="child in group.children" :key="child.id" class="view-item">
              <input
                type="checkbox"
                :checked="isViewVisible(child.id)"
                @change="onViewCheck(child.id, $event)"
              />
              <span>{{ child.label }}</span>
              <span v-if="child.description" class="view-desc">{{ child.description }}</span>
            </label>
          </div>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>导出</h2>
            <span class="panel-hint">纯浏览器</span>
          </div>
          <div class="export-grid">
            <button type="button" class="btn btn-sm span-two" @click="triggerImport">
              <PhUploadSimple aria-hidden="true" />
              导入 JSON
            </button>
            <button type="button" class="btn btn-sm" @click="exportJson">
              <PhFileCode aria-hidden="true" />
              JSON
            </button>
            <button type="button" class="btn btn-sm" @click="exportSchema">
              <PhFileText aria-hidden="true" />
              Schema
            </button>
            <button type="button" class="btn btn-sm" @click="exportSvg">
              <PhFileSvg aria-hidden="true" />
              SVG
            </button>
            <button type="button" class="btn btn-sm btn-primary" @click="exportDxf">
              <PhBlueprint aria-hidden="true" />
              DXF
            </button>
          </div>
          <p class="hint">
            DXF 为 R2007+ ASCII / UTF-8，建议用 AutoCAD、LibreCAD 或 TrueView 打开。
          </p>
          <div class="dxf-settings">
            <label class="check compact">
              <input v-model="dxfCalibrate" type="checkbox" />
              按预览校准 DXF 字高
            </label>
            <label class="field compact-field">
              <span>字高倍率</span>
              <input v-model.number="dxfTextScale" type="number" min="0.5" max="2" step="0.05" />
            </label>
            <p class="hint">
              CAD 的 TEXT 字高按大写字母高度解释；默认按中英文分别校准。仍不一致时可微调倍率。
            </p>
          </div>
        </section>
      </aside>

      <main class="canvas-panel">
        <div class="editor-tabs">
          <button
            type="button"
            :class="{ active: centerTab === 'grid' }"
            @click="setCenterTab('grid')"
          >
            表格编辑
          </button>
          <button
            type="button"
            :class="{ active: centerTab === 'preview' }"
            @click="setCenterTab('preview')"
          >
            图纸预览
          </button>
          <span class="editor-tabs-hint">{{
            isGridMode ? '网格模式 · 行列轨道' : '绝对坐标模式'
          }}</span>
        </div>

        <div v-if="centerTab === 'preview'" class="canvas-toolbar">
          <span class="canvas-status"
            >{{ paperLabel }} · {{ titleBlockCells.length }} 个单元格</span
          >
          <span class="toolbar-spacer"></span>
          <label class="check compact">
            <input v-model="viewState.showGrid" type="checkbox" />
            网格
          </label>
          <label class="check compact">
            <input v-model="snapEnabled" type="checkbox" />
            吸附
          </label>
          <select v-model.number="snapStep" class="snap-select" :disabled="!snapEnabled">
            <option :value="1">1 mm</option>
            <option :value="2">2 mm</option>
            <option :value="5">5 mm</option>
            <option :value="10">10 mm</option>
          </select>
          <button type="button" class="mini-btn" title="缩小" @click="adjustZoom(-0.1)">−</button>
          <span class="zoom-label">{{ zoomLabel }}</span>
          <button type="button" class="mini-btn" title="放大" @click="adjustZoom(0.1)">+</button>
          <button
            type="button"
            class="mini-btn"
            :class="{ active: fitMode }"
            title="整张图纸适应窗口"
            @click="fitToWindow"
          >
            适应
          </button>
          <button type="button" class="mini-btn" @click="focusTitleBlock">聚焦图签</button>
        </div>

        <div v-if="centerTab === 'grid'" class="grid-tab">
          <TitleBlockGridEditor
            v-if="isGridMode"
            :template="doc.template"
            :values="doc.values"
            :selected-cell-id="selectedCellId"
            @select-cell="onSelectCell"
            @begin-edit="onBeginEdit"
            @end-edit="onEndEdit"
            @insert-row="gridInsertRow"
            @delete-row="gridDeleteRow"
            @insert-column="gridInsertColumn"
            @delete-column="gridDeleteColumn"
            @merge="gridMerge"
            @split="gridSplit"
            @resize-column="gridResizeColumn"
            @resize-row="gridResizeRow"
            @equalize-columns="gridEqualizeColumns"
            @equalize-rows="gridEqualizeRows"
            @auto-fit="gridAutoFit"
            @normalize="gridNormalize"
            @add-cell-at="gridAddCellAt"
            @update-field="gridUpdateField"
            @update-cell-text="gridUpdateCellText"
          />
          <div v-else class="grid-empty">
            <p>当前模板还是绝对坐标模式。转换为网格后，可以用 Excel 式行列编辑。</p>
            <button type="button" class="btn btn-sm btn-primary" @click="convertToGrid">
              转换为网格模式
            </button>
          </div>
        </div>

        <div v-else ref="canvasScrollRef" class="canvas-scroll" :class="{ 'is-fit': fitMode }">
          <SheetCanvas
            :template="doc.template"
            :values="doc.values"
            :selected-cell-id="selectedCellId"
            :zoom="zoom"
            :fit="fitMode"
            :show-grid="viewState.showGrid"
            :snap-step="snapEnabled ? snapStep : 0.1"
            :view-state="viewState"
            :readonly="isGridMode"
            @select-cell="onSelectCell"
            @begin-edit="onBeginEdit"
            @update-cell="onCanvasUpdateCell"
            @end-edit="onEndEdit"
            @toggle-group="toggleView"
          />
        </div>

        <div class="canvas-footer">
          <span v-if="centerTab === 'grid'"
            >在表格中选中单元格；用工具栏增删行列、合并拆分、自动对齐。</span
          >
          <span v-else>点击单元格选中；拖动移动；右下角手柄缩放；方向键微调。</span>
          <span :class="['issue-badge', errorCount ? 'error' : warningCount ? 'warning' : 'ok']">
            {{ errorCount }} 错误 / {{ warningCount }} 警告
          </span>
        </div>
      </main>

      <aside
        v-if="!isCompact || rightDrawerOpen"
        class="panel right-panel"
        :class="{ 'drawer-panel': isCompact }"
        @pointerdown.stop
      >
        <div v-if="isCompact" class="drawer-head">
          <h2>单元格 / 校验</h2>
          <button type="button" class="drawer-close" @click="closeDrawers">关闭</button>
        </div>
        <section class="panel-section">
          <div class="panel-head">
            <h2>单元格</h2>
            <span v-if="editCell" class="panel-hint">{{ selectedCellPosition }}</span>
          </div>
          <template v-if="editCell">
            <div class="segmented two" role="group" aria-label="内容来源">
              <button
                type="button"
                :class="{ active: contentMode === 'field' }"
                @click="setContentMode('field')"
              >
                预设字段
              </button>
              <button
                type="button"
                :class="{ active: contentMode === 'text' }"
                @click="setContentMode('text')"
              >
                自定义文字
              </button>
            </div>
            <template v-if="contentMode === 'field'">
              <label class="field">
                <span>字段</span>
                <select :value="editCell.field || ''" @change="setCellField">
                  <option value="">（未绑定）</option>
                  <option v-for="field in fieldDefinitions" :key="field.key" :value="field.key">
                    {{ field.label }}
                  </option>
                </select>
              </label>
              <label v-if="editCell.field" class="field">
                <span>内容</span>
                <input
                  :value="doc.values[editCell.field] ?? ''"
                  type="text"
                  placeholder="填写字段值"
                  @input="setFieldValue"
                />
              </label>
            </template>
            <label v-else class="field">
              <span>文字</span>
              <input
                :value="contentText"
                type="text"
                placeholder="填写单元格文字"
                @input="setContentText"
              />
            </label>
            <p class="hint">
              {{
                contentMode === 'field'
                  ? '预设字段在整张图签共享，改一处会同步所有绑定单元格。'
                  : '自定义文字只写入当前单元格。'
              }}
            </p>
            <label class="field">
              <span>文字样式</span>
              <select :value="editCell.textStyle || 'body'" @change="setCellTextStyle">
                <option v-for="key in textStyleKeys" :key="key" :value="key">{{ key }}</option>
              </select>
            </label>
            <div class="field">
              <span>对齐</span>
              <div class="segmented three" role="group" aria-label="水平对齐">
                <button
                  v-for="align in alignOptions"
                  :key="align.value"
                  type="button"
                  :class="{ active: (editCell.align || 'center') === align.value }"
                  @click="setCellAlign(align.value)"
                >
                  {{ align.label }}
                </button>
              </div>
            </div>
            <label class="check">
              <input type="checkbox" :checked="editCell.border !== false" @change="setCellBorder" />
              显示边框
            </label>
            <div class="cell-actions">
              <button type="button" class="btn btn-sm btn-ghost" @click="duplicateCell">
                <PhCopy aria-hidden="true" />
                复制
              </button>
              <button type="button" class="btn btn-sm btn-ghost" @click="deleteCell">
                <PhTrash aria-hidden="true" />
                删除
              </button>
            </div>
          </template>
          <template v-else>
            <p class="hint">在表格或预览中点击一个单元格，或添加新单元格。</p>
            <button type="button" class="btn btn-sm btn-primary wide" @click="addCell">
              <PhPlus aria-hidden="true" />
              {{ isGridMode ? '在空位添加单元格' : '添加单元格' }}
            </button>
          </template>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>校验</h2>
            <span class="panel-hint">{{ issues.length }} 项</span>
          </div>
          <div v-if="!issues.length" class="ok-box">
            <PhCheckCircle weight="fill" aria-hidden="true" />
            结构、边距、字高、文字溢出检查通过
          </div>
          <ul v-else class="issue-list">
            <li
              v-for="(issue, index) in issues"
              :key="index"
              :class="issue.severity"
              @click="issue.cellId && onSelectCell(issue.cellId)"
            >
              <PhWarning v-if="issue.severity !== 'info'" weight="fill" aria-hidden="true" />
              <PhInfo v-else weight="fill" aria-hidden="true" />
              <span>{{ issue.message }}</span>
            </li>
          </ul>
        </section>
      </aside>
    </div>

    <div v-if="status" class="status-toast">{{ status }}</div>
    <input
      ref="fileInputRef"
      type="file"
      accept=".json,application/json"
      class="hidden-file"
      @change="onImportFile"
    />
  </div>
</template>

<script setup lang="ts">
import {
  PhArrowClockwise,
  PhArrowCounterClockwise,
  PhArrowUpRight,
  PhBlueprint,
  PhCheckCircle,
  PhCopy,
  PhFileCode,
  PhFileSvg,
  PhFileText,
  PhFrameCorners,
  PhInfo,
  PhPlus,
  PhTrash,
  PhUploadSimple,
  PhWarning,
} from '@phosphor-icons/vue'
import { nextTick, ref, watch } from 'vue'
import { getToolById } from '@/tools/toolData'
import SheetCanvas from './SheetCanvas.vue'
import TitleBlockGridEditor from './TitleBlockGridEditor.vue'
import { useSheetEditor } from './useSheetEditor'
import { useSheetViewport } from './useSheetViewport'

const toolConfig = getToolById('sheet_template')
const workbenchRef = ref<HTMLElement | null>(null)
const { workbenchStyle, measure: measureWorkbench } = useSheetViewport({ workbenchRef })

const {
  status,
  doc,
  activeTemplateKind,
  selectedCellId,
  zoom,
  fitMode,
  snapEnabled,
  snapStep,
  history,
  future,
  canvasScrollRef,
  viewState,
  centerTab,
  panelMode,
  isCompact,
  hasOpenDrawer,
  leftDrawerOpen,
  rightDrawerOpen,
  draftNotice,
  issues,
  errorCount,
  warningCount,
  titleBlockCells,
  isGridMode,
  editCell,
  contentMode,
  contentText,
  selectedCellPosition,
  paperLabel,
  zoomLabel,
  textStyleKeys,
  fieldDefinitions,
  fontPreset,
  viewTree,
  fontRows,
  paperSizes,
  fontPresets,
  alignOptions,
  setPanelMode,
  openLeftDrawer,
  openRightDrawer,
  closeDrawers,
  setFontPreset,
  setContentMode,
  setContentText,
  setCellField,
  setFieldValue,
  setCellTextStyle,
  setCellAlign,
  setCellBorder,
  setPaper,
  setOrientation,
  setBindingEdge,
  applyBindingMargins,
  applyRecommendedFonts,
  snapFont,
  setTemplateKind,
  onCanvasUpdateCell,
  onBeginEdit,
  onEndEdit,
  undo,
  redo,
  reset,
  restoreDraft,
  dismissDraft,
  isViewVisible,
  toggleView,
  onViewCheck,
  toggleParent,
  setAllView,
  viewGroupState,
  viewGroupStateLabel,
  addCell,
  deleteCell,
  duplicateCell,
  adjustZoom,
  fitToWindow,
  focusTitleBlock,
  gridInsertRow,
  gridDeleteRow,
  gridInsertColumn,
  gridDeleteColumn,
  gridAddCellAt,
  gridUpdateField,
  gridUpdateCellText,
  gridMerge,
  gridSplit,
  gridResizeColumn,
  gridResizeRow,
  gridEqualizeColumns,
  gridEqualizeRows,
  gridAutoFit,
  gridNormalize,
  convertToGrid,
  setCenterTab,
  fileInputRef,
  dxfCalibrate,
  dxfTextScale,
  exportJson,
  exportSchema,
  exportSvg,
  exportDxf,
  triggerImport,
  onImportFile,
} = useSheetEditor()

function onSelectCell(id: string | null): void {
  selectedCellId.value = id
  if (isCompact.value && id && centerTab.value === 'preview') openRightDrawer()
}

watch([isCompact, () => draftNotice.value], () => {
  void nextTick(measureWorkbench)
})
</script>

<style scoped src="./SheetTemplatePage.css"></style>
