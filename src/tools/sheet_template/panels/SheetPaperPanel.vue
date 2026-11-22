<template>
  <PanelSection
    title="图幅"
    group-id="sheet-group-paper"
    label="图幅"
    :hint="paperLabel"
    :default-open="true"
  >
    <div class="segmented eight" role="group" aria-label="图幅">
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
        :disabled="paperOrientationLocked"
        :title="paperOrientationLocked ? 'A3+1 / A3+1/2 只有横版' : ''"
        @click="setOrientation('portrait')"
      >
        竖版
      </button>
    </div>
    <p v-if="paperOrientationLocked" class="hint">A3+1 / A3+1/2 为工程加长横版，不提供竖版。</p>
  </PanelSection>

  <PanelSection
    title="边距 / 图框"
    group-id="sheet-group-margin"
    label="边距图框"
    hint="mm"
    :default-open="true"
  >
    <div class="field-grid two">
      <label class="field">
        <span>装订边</span>
        <input
          :value="doc.template.margins.binding"
          type="number"
          min="0"
          step="1"
          @change="setMargin('binding', numberFrom($event))"
        />
      </label>
      <label class="field">
        <span>上</span>
        <input
          :value="doc.template.margins.top"
          type="number"
          min="0"
          step="1"
          @change="setMargin('top', numberFrom($event))"
        />
      </label>
      <label class="field">
        <span>下</span>
        <input
          :value="doc.template.margins.bottom"
          type="number"
          min="0"
          step="1"
          @change="setMargin('bottom', numberFrom($event))"
        />
      </label>
      <label class="field">
        <span>左</span>
        <input
          :value="doc.template.margins.left"
          type="number"
          min="0"
          step="1"
          @change="setMargin('left', numberFrom($event))"
        />
      </label>
      <label class="field">
        <span>右</span>
        <input
          :value="doc.template.margins.right"
          type="number"
          min="0"
          step="1"
          @change="setMargin('right', numberFrom($event))"
        />
      </label>
      <label class="field">
        <span>图框线宽</span>
        <input
          :value="doc.template.frame.lineWidth"
          type="number"
          min="0.1"
          step="0.1"
          @change="setFrameNumber('lineWidth', numberFrom($event))"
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
        <input
          :checked="doc.template.frame.centeringMarks"
          type="checkbox"
          @change="setFrameFlag('centeringMarks', ($event.target as HTMLInputElement).checked)"
        />
        对中符号
      </label>
      <label class="check">
        <input
          :checked="doc.template.frame.zoneMarking"
          type="checkbox"
          @change="setFrameFlag('zoneMarking', ($event.target as HTMLInputElement).checked)"
        />
        分区标记
      </label>
    </div>
    <button type="button" class="btn btn-sm btn-ghost wide" @click="applyBindingMargins">
      按装订边重算边距
    </button>
  </PanelSection>
</template>

<script setup lang="ts">
import { useSheetEditorContext } from '../editor/editorContext'
import PanelSection from './PanelSection.vue'

const {
  doc,
  paperSizes,
  paperLabel,
  paperOrientationLocked,
  setPaper,
  setOrientation,
  setBindingEdge,
  applyBindingMargins,
  setMargin,
  setFrameNumber,
  setFrameFlag,
} = useSheetEditorContext()

function numberFrom(event: Event): number {
  return Number((event.target as HTMLInputElement).value)
}
</script>
