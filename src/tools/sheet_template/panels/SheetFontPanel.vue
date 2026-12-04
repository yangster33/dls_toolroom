<template>
  <template v-if="zone">
    <PanelSection
      title="字体 / 分区字高"
      group-id="sheet-group-zone-fonts"
      label="分区字高"
      hint="图框"
      :default-open="false"
    >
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
          :value="doc.template.styles.fontFamily"
          type="text"
          placeholder="如：'Microsoft YaHei', sans-serif"
          @change="setFontFamilyValue(($event.target as HTMLInputElement).value)"
        />
      </label>
      <div class="font-rows">
        <div v-for="row in zoneFontRows" :key="row.key" class="font-row">
          <span>{{ row.label }}</span>
          <input
            :value="row.style.fontSize"
            type="number"
            min="1"
            max="30"
            step="0.1"
            @change="setTextStyleFontSize(row.key, numberFrom($event))"
          />
          <label class="font-bold" :title="`${row.label}是否加粗`">
            <input
              :checked="row.style.bold"
              type="checkbox"
              @change="setTextStyleBold(row.key, ($event.target as HTMLInputElement).checked)"
            />
            粗
          </label>
          <button type="button" class="mini-btn" title="吸附到标准字高" @click="snapFont(row.key)">
            吸附
          </button>
        </div>
      </div>
      <button type="button" class="btn btn-sm btn-ghost wide" @click="applyRecommendedZoneFont">
        按图幅推荐分区字高
      </button>
      <p class="hint">分区编号使用 label 字高；字体族与图签共用，改这里会同时影响图签文字。</p>
    </PanelSection>
  </template>

  <template v-if="title">
    <PanelSection
      title="字体 / 字高"
      group-id="sheet-group-fonts"
      label="图签字体"
      hint="图签"
      :default-open="false"
    >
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
          :value="doc.template.styles.fontFamily"
          type="text"
          placeholder="如：'Microsoft YaHei', sans-serif"
          @change="setFontFamilyValue(($event.target as HTMLInputElement).value)"
        />
      </label>
      <div class="font-rows">
        <div v-for="row in fontRows" :key="row.key" class="font-row">
          <span>{{ row.label }}</span>
          <input
            :value="row.style.fontSize"
            type="number"
            min="1"
            max="30"
            step="0.1"
            @change="setTextStyleFontSize(row.key, numberFrom($event))"
          />
          <label class="font-bold" :title="`${row.label}是否加粗`">
            <input
              :checked="row.style.bold"
              type="checkbox"
              @change="setTextStyleBold(row.key, ($event.target as HTMLInputElement).checked)"
            />
            粗
          </label>
          <button type="button" class="mini-btn" title="吸附到标准字高" @click="snapFont(row.key)">
            吸附
          </button>
        </div>
      </div>
      <button type="button" class="btn btn-sm btn-ghost wide" @click="applyRecommendedFonts">
        按图幅推荐
      </button>
      <p class="hint">
        标准系列：1.8 / 2.5 / 3.5 / 5 / 7 / 10 / 14 / 20
        mm；逐格样式在右侧“单元格”里覆盖模板，分区编号字高在图框预览里调。
      </p>
    </PanelSection>
  </template>
</template>

<script setup lang="ts">
import { useSheetEditorContext } from '../editor/editorContext'
import PanelSection from './PanelSection.vue'

defineProps<{ zone?: boolean; title?: boolean }>()

const {
  doc,
  fontPreset,
  fontPresets,
  fontRows,
  zoneFontRows,
  setFontPreset,
  setFontFamilyValue,
  setTextStyleFontSize,
  setTextStyleBold,
  snapFont,
  applyRecommendedFonts,
  applyRecommendedZoneFont,
} = useSheetEditorContext()

function numberFrom(event: Event): number {
  return Number((event.target as HTMLInputElement).value)
}
</script>
