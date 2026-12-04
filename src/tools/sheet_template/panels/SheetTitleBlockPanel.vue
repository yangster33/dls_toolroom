<template>
  <PanelSection
    title="图签"
    group-id="sheet-group-title-block"
    label="图签模板"
    :hint="`${titleBlockCells.length} 单元格`"
    :default-open="false"
  >
    <div class="segmented four" role="group" aria-label="图签模板">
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
      <span
        class="segmented-state"
        :class="{ active: activeTemplateKind === 'custom' }"
        title="修改图签结构、文字或样式后自动切换"
        >自定义</span
      >
    </div>
    <p class="hint">
      GB
      风格包含更改区、签字区、材料/比例区等标准分区，因此会有跨行/跨列单元格；需要更少合并时可选“简洁”或“极简”。改动图签后会自动切到“自定义”。
    </p>
    <div class="field-grid two">
      <label class="field">
        <span>宽</span>
        <input
          :value="doc.template.titleBlock.width"
          type="number"
          min="40"
          step="1"
          @change="setTitleBlockWidth(numberFrom($event))"
        />
      </label>
      <label class="field">
        <span>高</span>
        <input
          :value="doc.template.titleBlock.height"
          type="number"
          min="20"
          step="1"
          @change="setTitleBlockHeight(numberFrom($event))"
        />
      </label>
    </div>
    <label class="field">
      <span>位置</span>
      <select
        :value="doc.template.titleBlock.position"
        @change="
          setTitleBlockPosition(($event.target as HTMLSelectElement).value as TitleBlockPosition)
        "
      >
        <option value="bottom-right">右下</option>
        <option value="bottom-left">左下</option>
        <option value="top-right">右上</option>
        <option value="top-left">左上</option>
      </select>
    </label>
  </PanelSection>
</template>

<script setup lang="ts">
import { useSheetEditorContext } from '../editor/editorContext'
import PanelSection from './PanelSection.vue'

type TitleBlockPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'

const {
  doc,
  activeTemplateKind,
  titleBlockCells,
  setTemplateKind,
  setTitleBlockWidth,
  setTitleBlockHeight,
  setTitleBlockPosition,
} = useSheetEditorContext()

function numberFrom(event: Event): number {
  return Number((event.target as HTMLInputElement).value)
}
</script>
