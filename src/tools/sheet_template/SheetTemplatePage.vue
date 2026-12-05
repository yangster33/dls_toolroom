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
          A0~A5 与 A3+1 / A3+1/2 加长横版、国标风格图框、交互式图签设计；支持 JSON、DXF
          与图纸页导出。
        </p>
      </div>
      <div class="page-actions">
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

    <div class="workbench">
      <SheetCanvasPanel />

      <aside class="panel inspector">
        <p class="scope-note">
          {{
            centerTab === 'preview'
              ? '图纸预览：这里只显示图幅、边距与图框设置；修改图签请切到“图签编辑”。'
              : '图签编辑：这里只显示图签与单元格设置；图幅和边距请切到“图纸预览”。'
          }}
        </p>

        <SheetCellPanel v-if="showCellPanel" />
        <SheetPaperPanel v-if="showFrameSettings" />
        <SheetFontPanel :zone="showFrameSettings" :title="showTitleSettings" />
        <SheetTitleBlockPanel v-if="showTitleSettings" />
        <SheetDisplayPanel />
        <SheetIssuesPanel />
        <SheetExportPanel />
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
  PhFileCode,
  PhFrameCorners,
  PhInfo,
  PhWarning,
} from '@phosphor-icons/vue'
import { provide } from 'vue'
import { getToolById } from '@/tools/toolData'
import { SHEET_EDITOR_KEY } from './editor/editorContext'
import { useSheetEditor } from './useSheetEditor'
import SheetCanvasPanel from './panels/SheetCanvasPanel.vue'
import SheetCellPanel from './panels/SheetCellPanel.vue'
import SheetDisplayPanel from './panels/SheetDisplayPanel.vue'
import SheetExportPanel from './panels/SheetExportPanel.vue'
import SheetFontPanel from './panels/SheetFontPanel.vue'
import SheetIssuesPanel from './panels/SheetIssuesPanel.vue'
import SheetPaperPanel from './panels/SheetPaperPanel.vue'
import SheetTitleBlockPanel from './panels/SheetTitleBlockPanel.vue'

const toolConfig = getToolById('sheet_template')
const editor = useSheetEditor()
provide(SHEET_EDITOR_KEY, editor)

const {
  status,
  history,
  future,
  undo,
  redo,
  reset,
  exportJson,
  draftNotice,
  restoreDraft,
  dismissDraft,
  centerTab,
  showCellPanel,
  showFrameSettings,
  showTitleSettings,
  fileInputRef,
  onImportFile,
} = editor
</script>

<style src="./styles/sheet-page.css"></style>
<style src="./styles/sheet-controls.css"></style>
<style src="./styles/sheet-canvas.css"></style>
<style src="./styles/sheet-inspector.css"></style>
