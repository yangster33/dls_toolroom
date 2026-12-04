<template>
  <PanelSection
    title="显示"
    group-id="sheet-group-view"
    label="显示"
    hint="元素级开关"
    :default-open="false"
  >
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
        <button type="button" class="mini-btn" @click="toggleParent(group, true)">全显</button>
        <button type="button" class="mini-btn" @click="toggleParent(group, false)">全隐</button>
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
  </PanelSection>
</template>

<script setup lang="ts">
import { useSheetEditorContext } from '../editor/editorContext'
import PanelSection from './PanelSection.vue'

const {
  viewTree,
  isViewVisible,
  onViewCheck,
  toggleParent,
  setAllView,
  viewGroupState,
  viewGroupStateLabel,
} = useSheetEditorContext()
</script>
