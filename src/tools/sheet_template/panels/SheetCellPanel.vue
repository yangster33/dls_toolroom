<template>
  <PanelSection
    title="单元格"
    group-id="sheet-group-cell"
    label="单元格"
    :hint="editCell ? selectedCellPosition : ''"
    :default-open="true"
  >
    <template v-if="editCell">
      <p v-if="isMultiSelection" class="multi-note">
        已选 {{ selectedCells.length }} 个单元格；修改样式会应用到全部。
      </p>
      <label v-else class="field">
        <span>文字</span>
        <input
          :value="contentText"
          type="text"
          :placeholder="contentPreset ? `预设：${contentPreset}` : '填写单元格文字'"
          @input="setContentText"
          @focus="onBeginEdit"
          @blur="onEndEdit"
        />
      </label>
      <div v-if="!isMultiSelection && contentPreset" class="preset-row">
        <span>预设文字：{{ contentPreset }}</span>
        <button
          v-if="editCell.text !== undefined"
          type="button"
          class="mini-btn"
          @click="resetContentText"
        >
          恢复预设
        </button>
      </div>
      <p class="hint">
        {{
          isMultiSelection
            ? '多选只修改样式；文字请单选编辑。'
            : editCell.text !== undefined && contentPreset
              ? '输入内容覆盖预设，清空后恢复预设。'
              : contentPreset
                ? '这是模板自带的预设文字，可直接修改。'
                : '填写当前单元格的文字。'
        }}
      </p>

      <div class="style-grid">
        <label class="field">
          <span>字体</span>
          <select :value="cellFontFamily" @change="setCellFontFamily">
            <option value="">跟随模板</option>
            <option v-for="preset in fontPresets" :key="preset.value" :value="preset.value">
              {{ preset.label }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>字号</span>
          <input
            :value="cellFontSize"
            type="number"
            min="1"
            max="40"
            step="0.1"
            placeholder="跟随样式"
            @change="setCellFontSize"
          />
        </label>
        <label class="field">
          <span>加粗</span>
          <select :value="cellBold" @change="setCellBold">
            <option value="">跟随样式</option>
            <option value="1">加粗</option>
            <option value="0">常规</option>
          </select>
        </label>
        <label class="field">
          <span>文字样式</span>
          <select :value="editCell.textStyle || 'body'" @change="setCellTextStyle">
            <option v-for="key in textStyleKeys" :key="key" :value="key">{{ key }}</option>
          </select>
        </label>
      </div>
      <button type="button" class="btn btn-sm btn-ghost wide" @click="snapSelectedFontSize">
        字号吸附到标准系列
      </button>

      <div class="field">
        <span>水平对齐</span>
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
      <div class="field">
        <span>垂直对齐</span>
        <div class="segmented three" role="group" aria-label="垂直对齐">
          <button
            v-for="align in valignOptions"
            :key="align.value"
            type="button"
            :class="{ active: cellValign === align.value }"
            @click="setCellValign(align.value)"
          >
            {{ align.label }}
          </button>
        </div>
      </div>
      <label class="check">
        <input type="checkbox" :checked="cellBorder" @change="setCellBorder" />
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
      <p class="hint">在表格中点击一个单元格，或添加新单元格。</p>
      <button type="button" class="btn btn-sm btn-primary wide" @click="addCell">
        <PhPlus aria-hidden="true" />
        在空位添加单元格
      </button>
    </template>
  </PanelSection>
</template>

<script setup lang="ts">
import { PhCopy, PhPlus, PhTrash } from '@phosphor-icons/vue'
import { useSheetEditorContext } from '../editor/editorContext'
import PanelSection from './PanelSection.vue'

const {
  editCell,
  selectedCellPosition,
  selectedCells,
  isMultiSelection,
  contentText,
  contentPreset,
  cellFontFamily,
  cellFontSize,
  cellBold,
  cellValign,
  cellBorder,
  textStyleKeys,
  fontPresets,
  alignOptions,
  valignOptions,
  setContentText,
  onBeginEdit,
  onEndEdit,
  resetContentText,
  setCellFontFamily,
  setCellFontSize,
  setCellBold,
  setCellTextStyle,
  snapSelectedFontSize,
  setCellAlign,
  setCellValign,
  setCellBorder,
  duplicateCell,
  deleteCell,
  addCell,
} = useSheetEditorContext()
</script>
