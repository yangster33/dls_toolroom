<script setup lang="ts">
import { PhWarning } from '@phosphor-icons/vue'
import { usePageApi } from '../context'

const api = usePageApi()
const {
  toolConfig,
  roomOnly,
  showDownstream,
  mode,
  setMode,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  dirty,
  through,
  fileInput,
  generateAll,
} = api.session
const { optimize, resetAll, generatedStageLabel } = api.workflow
const { doUndo, doRedo } = api.keyboard
const {
  exportMenu,
  runExport,
  exportSvg,
  exportPng,
  exportJson,
  exportReportMd,
  exportReportCsv,
  onFileChange,
} = api.exporter
</script>

<template>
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
</template>
