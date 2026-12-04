<template>
  <PanelSection
    title="校验"
    group-id="sheet-group-issues"
    :hint="`${issues.length} 项`"
    :collapsible="false"
  >
    <div v-if="!issues.length" class="ok-box">
      <PhCheckCircle weight="fill" aria-hidden="true" />
      结构、边距、字高、文字溢出检查通过
    </div>
    <ul v-else class="issue-list">
      <li
        v-for="(issue, index) in issues"
        :key="index"
        :class="issue.severity"
        @click="issue.cellId && selectCell(issue.cellId)"
      >
        <PhWarning v-if="issue.severity !== 'info'" weight="fill" aria-hidden="true" />
        <PhInfo v-else weight="fill" aria-hidden="true" />
        <span>{{ issue.message }}</span>
      </li>
    </ul>
  </PanelSection>
</template>

<script setup lang="ts">
import { PhCheckCircle, PhInfo, PhWarning } from '@phosphor-icons/vue'
import { useSheetEditorContext } from '../editor/editorContext'
import PanelSection from './PanelSection.vue'

const { issues, selectCell } = useSheetEditorContext()
</script>
