<script setup lang="ts">
import CheckPanel from '../../ui/CheckPanel.vue'
import { CHECK_RULE_KEYS, CHECK_RULE_LABELS, CHECK_THRESHOLD_META } from '../../model/checkConfig'
import { usePageApi } from '../context'

const api = usePageApi()
const { checkConfig } = api.session
const {
  visibleChecks,
  visibleIssues,
  liveBadge,
  onThresholdChange,
  onRuleToggle,
  resetCheckConfig,
} = api.checks
const { locate } = api.workflow
</script>

<template>
  <section class="rl-card">
    <h2 class="rl-card-title">
      校核 / 问题
      <b v-if="liveBadge" class="live-badge" :title="`${liveBadge} 处布局问题`">{{
        liveBadge > 99 ? '99+' : liveBadge
      }}</b>
    </h2>
    <details class="check-rules">
      <summary>
        规则与阈值<span v-if="checkConfig.disabled.length" class="rules-off"
          >· {{ checkConfig.disabled.length }} 项已关闭</span
        >
      </summary>
      <div class="check-rules-body">
        <div class="check-threshold-row" v-for="meta in CHECK_THRESHOLD_META" :key="meta.key">
          <span class="check-threshold-label">{{ meta.label }}</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :step="meta.step"
            :min="meta.min"
            :max="meta.max"
            :value="checkConfig.thresholds[meta.key]"
            @change="onThresholdChange(meta.key, $event)"
          />
          <span class="check-threshold-unit">{{ meta.unit }}</span>
        </div>
        <p class="check-rules-hint">阈值存本机，随项目口径调整；不构成规范符合性结论。</p>
        <div class="check-rule-toggles">
          <label v-for="key in CHECK_RULE_KEYS" :key="key" class="check-rule-toggle">
            <input
              type="checkbox"
              :checked="!checkConfig.disabled.includes(key)"
              @change="onRuleToggle(key, $event)"
            />
            {{ CHECK_RULE_LABELS[key] }}
          </label>
        </div>
        <button class="btn btn-xs" type="button" @click="resetCheckConfig">恢复默认阈值</button>
      </div>
    </details>
    <CheckPanel :checks="visibleChecks" :issues="visibleIssues" @locate="locate" />
  </section>
</template>
