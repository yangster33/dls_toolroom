<template>
  <PanelSection
    title="导出"
    group-id="sheet-group-export"
    label="导出"
    hint="纯浏览器"
    :default-open="false"
  >
    <div class="export-grid">
      <button type="button" class="btn btn-sm span-two" @click="triggerImport">
        <PhUploadSimple aria-hidden="true" />
        导入 JSON
      </button>
      <button type="button" class="btn btn-sm" @click="exportJson">
        <PhFileCode aria-hidden="true" />
        JSON
      </button>
      <button type="button" class="btn btn-sm btn-primary" @click="exportDxf">
        <PhBlueprint aria-hidden="true" />
        DXF
      </button>
      <button type="button" class="btn btn-sm span-two" @click="exportPage">
        <PhFileArrowDown aria-hidden="true" />
        图纸页
      </button>
    </div>
    <p class="hint">
      图纸页（<code>dls.sheet-page</code>）是出图内核契约：纸面 mm、图框/图签几何与内容区，
      供机房平面图、GIS 出图等工具直接引用，不需要重写图框规则。
    </p>
    <p class="hint">DXF 为 R2007+ ASCII / UTF-8，建议用 AutoCAD、LibreCAD 或 TrueView 打开。</p>
    <div class="dxf-settings">
      <label class="check compact">
        <input v-model="dxfCalibrate" type="checkbox" />
        按预览视觉校准 DXF 字高
      </label>
      <label class="field compact-field">
        <span>字高倍率</span>
        <input v-model.number="dxfTextScale" type="number" min="0.5" max="2" step="0.05" />
      </label>
      <p class="hint">
        CAD 的 TEXT 字高按大写字母高度解释；默认按 0.69 换算，使 DXF
        与预览的视觉字高一致。仍不一致时可微调倍率。
      </p>
    </div>

    <div class="batch-export">
      <div class="batch-head">
        <span>多图幅导出</span>
        <span class="panel-hint">{{ batchJobCount }} 个图幅</span>
      </div>
      <table class="batch-table">
        <thead>
          <tr>
            <th>图幅</th>
            <th>横版</th>
            <th>竖版</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in batchPaperRows" :key="row.size">
            <td>{{ row.size }}</td>
            <td>
              <input v-model="batchSelection[row.size].landscape" type="checkbox" />
            </td>
            <td>
              <input
                v-model="batchSelection[row.size].portrait"
                type="checkbox"
                :disabled="row.landscapeOnly"
                :title="row.landscapeOnly ? 'A3+1 / A3+1/2 只有横版' : '竖版'"
              />
            </td>
          </tr>
        </tbody>
      </table>
      <div class="batch-toolbar">
        <button type="button" class="mini-btn" @click="selectAllBatch('landscape')">
          全选横版
        </button>
        <button type="button" class="mini-btn" @click="selectAllBatch('portrait')">全选竖版</button>
        <button type="button" class="mini-btn" @click="clearBatch">清空</button>
      </div>
      <label class="field compact-field">
        <span>输出</span>
        <select v-model="batchOutputMode">
          <option value="single">单个 DXF（并排）</option>
          <option value="zip">ZIP（每图幅一个 DXF）</option>
        </select>
      </label>
      <button
        type="button"
        class="btn btn-sm btn-primary wide"
        :disabled="!batchJobCount"
        @click="exportBatch"
      >
        导出 {{ batchJobCount }} 个图幅
      </button>
      <p v-if="batchScaleNotes.length" class="hint">{{ batchScaleNotes.join('；') }}</p>
    </div>
  </PanelSection>
</template>

<script setup lang="ts">
import { PhBlueprint, PhFileArrowDown, PhFileCode, PhUploadSimple } from '@phosphor-icons/vue'
import { useSheetEditorContext } from '../editor/editorContext'
import PanelSection from './PanelSection.vue'

const {
  triggerImport,
  exportJson,
  exportDxf,
  exportPage,
  dxfCalibrate,
  dxfTextScale,
  batchJobCount,
  batchPaperRows,
  batchSelection,
  selectAllBatch,
  clearBatch,
  batchOutputMode,
  exportBatch,
  batchScaleNotes,
} = useSheetEditorContext()
</script>
