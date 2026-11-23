<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const { doc, activeStep, activeLevelId, selection } = api.session
const { switchLevel } = api.room
const { onGoalInput } = api.workflow
const {
  search,
  cabinetCount,
  target,
  rowSummaries,
  shownCabinets,
  truncated,
  listLimit,
  cabinetFinish,
  noCabinets,
  toggleNoCabinets,
} = api.cabinets
</script>

<template>
  <section v-if="activeStep === 'cabinets'" class="rl-card cabinet-card">
    <h2 class="rl-card-title">机柜</h2>

    <div v-if="doc.levels.length > 1" class="level-tabs">
      <button
        v-for="level in doc.levels"
        :key="`cabinet-level-${level.id}`"
        type="button"
        class="level-tab"
        :class="{ 'is-active': level.id === activeLevelId }"
        @click="switchLevel(level.id)"
      >
        {{ level.name }}
      </button>
    </div>

    <div class="field-grid">
      <label class="field">
        <span>目标机柜</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          min="0"
          :value="doc.goals.cabinetCount"
          @change="onGoalInput('cabinetCount', $event)"
        />
      </label>
      <label class="field">
        <span>已布 / 目标</span>
        <span class="rl-readout">{{ cabinetCount }} / {{ target }}</span>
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

    <h3 class="rl-sub-title">行带 · {{ rowSummaries.length }}</h3>
    <div class="cabinet-list">
      <div v-for="row in rowSummaries" :key="row.id" class="cabinet-row">
        <span class="cabinet-row-name">{{ row.label }} · 排深 {{ row.depth }} mm</span>
        <span class="cabinet-row-meta">
          槽位 {{ row.used }}/{{ row.slots }} · {{ Math.round(row.angle) }}°
        </span>
      </div>
      <p v-if="rowSummaries.length === 0" class="rl-hint">
        还没有行带：用操作卡「自动布列」或「加行带」。
      </p>
    </div>

    <h3 class="rl-sub-title">机柜 · {{ cabinetCount }}</h3>
    <label class="field field-wide">
      <span>搜索编号 / 柜型 / 行带</span>
      <input
        v-model="search"
        class="input input-bordered input-xs"
        type="search"
        placeholder="例如 A-01、服务器柜"
      />
    </label>
    <div class="cabinet-list cabinet-list-tall">
      <div
        v-for="item in shownCabinets"
        :key="item.id"
        class="cabinet-row"
        :class="{ 'is-selected': selection === item.id }"
        @click="selection = item.id"
      >
        <span class="cabinet-row-name">
          {{ item.label }} · {{ item.typeLabel }}{{ item.manual ? ' · 手工' : '' }}
        </span>
        <span class="cabinet-row-meta">
          {{ item.uHeight }}U · {{ item.facingLabel }} · {{ item.size }} · {{ item.rowLabel }}
        </span>
      </div>
      <p v-if="shownCabinets.length === 0" class="rl-hint">没有匹配的机柜。</p>
    </div>
    <p v-if="truncated" class="rl-hint">
      只显示前 {{ listLimit }} 台（共 {{ cabinetCount }} 台），用搜索缩小范围。
    </p>

    <label class="cabinet-skip">
      <input
        class="checkbox checkbox-xs"
        type="checkbox"
        :checked="noCabinets"
        @change="toggleNoCabinets"
      />
      <span>本机房无机柜（跳过本步）</span>
    </label>

    <h3 class="rl-sub-title">本步自检 · 第 4 步</h3>
    <p
      v-if="cabinetFinish.blockers.length === 0 && cabinetFinish.warnings.length === 0"
      class="rl-hint"
    >
      通过：机柜都在房间内、行带归属正常、互不重叠，目标柜数已达成。
    </p>
    <ul v-else class="finish-list">
      <li v-for="issue in cabinetFinish.blockers" :key="issue.id" class="finish-item is-blocker">
        阻断：{{ issue.message }}
      </li>
      <li v-for="issue in cabinetFinish.warnings" :key="issue.id" class="finish-item is-warning">
        注意：{{ issue.message }}
      </li>
    </ul>
  </section>
</template>
