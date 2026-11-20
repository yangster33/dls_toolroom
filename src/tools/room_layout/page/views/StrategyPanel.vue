<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const { doc, showDownstream } = api.session
const { onGoalInput, onRuleInput, onAutoPerRow, onAutoSide, onAutoAddRow } = api.workflow
</script>

<template>
  <section v-if="showDownstream" class="rl-card">
    <h2 class="rl-card-title">目标</h2>
    <div class="field-grid">
      <label class="field">
        <span>机柜</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.goals.cabinetCount"
          @change="onGoalInput('cabinetCount', $event)"
        />
      </label>
      <label class="field">
        <span>电源</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.goals.powerCount"
          @change="onGoalInput('powerCount', $event)"
        />
      </label>
      <label class="field">
        <span>电池</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.goals.batteryCount"
          @change="onGoalInput('batteryCount', $event)"
        />
      </label>
      <label class="field">
        <span>空调</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.goals.acCount"
          @change="onGoalInput('acCount', $event)"
        />
      </label>
      <label class="field">
        <span>配电柜</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.goals.distributionCount"
          @change="onGoalInput('distributionCount', $event)"
        />
      </label>
      <label class="field">
        <span>油机</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.goals.generatorCount"
          @change="onGoalInput('generatorCount', $event)"
        />
      </label>
    </div>
    <label class="field field-wide">
      <span>预留扩容 {{ Math.round(doc.goals.reservedRatio * 100) }}%</span>
      <input
        class="range range-xs"
        type="range"
        min="0"
        max="0.3"
        step="0.05"
        :value="doc.goals.reservedRatio"
        @change="onGoalInput('reservedRatio', $event)"
      />
    </label>
  </section>

  <details v-if="showDownstream" class="rl-card rl-details">
    <summary class="rl-card-title">规则</summary>
    <div class="field-grid">
      <label class="field">
        <span>柜宽</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="100"
          step="50"
          :value="doc.rules.cabinetW"
          @change="onRuleInput('cabinetW', $event)"
        />
      </label>
      <label class="field">
        <span>柜深</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="100"
          step="50"
          :value="doc.rules.cabinetD"
          @change="onRuleInput('cabinetD', $event)"
        />
      </label>
      <label class="field">
        <span>冷通道</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          step="100"
          :value="doc.rules.coldAisle"
          @change="onRuleInput('coldAisle', $event)"
        />
      </label>
      <label class="field">
        <span>热通道</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          step="100"
          :value="doc.rules.hotAisle"
          @change="onRuleInput('hotAisle', $event)"
        />
      </label>
      <label class="field">
        <span>搬运</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          step="100"
          :value="doc.rules.handlingAisle"
          @change="onRuleInput('handlingAisle', $event)"
        />
      </label>
      <label class="field">
        <span>周边</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          step="100"
          :value="doc.rules.perimeter"
          @change="onRuleInput('perimeter', $event)"
        />
      </label>
    </div>
  </details>

  <details v-if="showDownstream" class="rl-card rl-details">
    <summary class="rl-card-title">自动策略</summary>
    <div class="field-grid">
      <label class="field">
        <span>每列柜数（0=自动）</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.auto.perRow"
          @change="onAutoPerRow($event)"
        />
      </label>
      <label class="field">
        <span>电源侧</span>
        <select
          class="select select-bordered select-xs"
          :value="doc.auto.powerSide"
          @change="onAutoSide('powerSide', $event)"
        >
          <option value="auto">自动</option>
          <option value="left">左</option>
          <option value="right">右</option>
        </select>
      </label>
      <label class="field">
        <span>电池侧</span>
        <select
          class="select select-bordered select-xs"
          :value="doc.auto.batterySide"
          @change="onAutoSide('batterySide', $event)"
        >
          <option value="auto">自动</option>
          <option value="left">左</option>
          <option value="right">右</option>
        </select>
      </label>
      <label class="field checkbox-field">
        <input
          class="checkbox checkbox-xs"
          type="checkbox"
          :checked="doc.auto.autoAddRow"
          @change="onAutoAddRow($event)"
        />
        <span>空间不足时加列</span>
      </label>
    </div>
  </details>
</template>
