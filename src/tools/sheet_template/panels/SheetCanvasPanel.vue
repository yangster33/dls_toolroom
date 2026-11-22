<template>
  <main class="canvas-panel">
    <div class="editor-tabs">
      <button type="button" :class="{ active: centerTab === 'grid' }" @click="setCenterTab('grid')">
        图签编辑
      </button>
      <button
        type="button"
        :class="{ active: centerTab === 'preview' }"
        @click="setCenterTab('preview')"
      >
        图纸预览
      </button>
      <span class="editor-tabs-hint">{{
        centerTab === 'preview' ? '图纸预览 · 图框只读' : '图签编辑 · 行列轨道'
      }}</span>
    </div>

    <div v-if="centerTab === 'preview'" class="canvas-toolbar">
      <span class="canvas-status">{{ paperLabel }} · {{ titleBlockCells.length }} 个单元格</span>
      <span class="toolbar-spacer"></span>
      <label class="check compact">
        <input :checked="showGrid" type="checkbox" @change="onGridToggle" />
        网格
      </label>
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
        :template="doc.template"
        :selected-cell-id="selectedCellId"
        @select-cell="selectCell"
        @select-cells="selectCells"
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
        @update-cell-text="gridUpdateCellText"
      />
    </div>

    <div
      v-else
      ref="canvasScrollRef"
      class="canvas-scroll"
      :class="{ 'is-fit': fitMode, 'is-panning': isPanning }"
      @wheel.prevent="onCanvasWheel"
      @pointerdown.capture="onCanvasPanStart"
    >
      <SheetCanvas
        :template="doc.template"
        :selected-cell-id="selectedCellId"
        :zoom="zoom"
        :fit="fitMode"
        :show-grid="viewState.showGrid"
        :view-state="viewState"
        @select-cell="selectCell"
        @toggle-group="toggleView"
      />
    </div>

    <div class="canvas-footer">
      <span v-if="centerTab === 'grid'"
        >在表格中选中单元格；用工具栏增删行列、合并拆分、自动对齐。</span
      >
      <span v-else>图纸预览只读展示；修改图签请回到“图签编辑”。</span>
      <span :class="['issue-badge', errorCount ? 'error' : warningCount ? 'warning' : 'ok']">
        {{ errorCount }} 错误 / {{ warningCount }} 警告
      </span>
    </div>
  </main>
</template>

<script setup lang="ts">
import SheetCanvas from '../SheetCanvas.vue'
import TitleBlockGridEditor from '../TitleBlockGridEditor.vue'
import { useSheetEditorContext } from '../editor/editorContext'
import { useCanvasPan } from './useCanvasPan'

const {
  doc,
  centerTab,
  setCenterTab,
  paperLabel,
  titleBlockCells,
  selectedCellId,
  selectCell,
  selectCells,
  onBeginEdit,
  onEndEdit,
  showGrid,
  onGridToggle,
  adjustZoom,
  zoomLabel,
  zoom,
  fitMode,
  fitToWindow,
  focusTitleBlock,
  gridInsertRow,
  gridDeleteRow,
  gridInsertColumn,
  gridDeleteColumn,
  gridMerge,
  gridSplit,
  gridResizeColumn,
  gridResizeRow,
  gridEqualizeColumns,
  gridEqualizeRows,
  gridAutoFit,
  gridNormalize,
  gridAddCellAt,
  gridUpdateCellText,
  canvasScrollRef,
  viewState,
  toggleView,
  errorCount,
  warningCount,
  currentFitZoom,
  setZoom,
} = useSheetEditorContext()

const { isPanning, onCanvasWheel, onCanvasPanStart } = useCanvasPan({
  canvasScrollRef,
  zoom,
  fitMode,
  currentFitZoom,
  setZoom,
})
</script>
