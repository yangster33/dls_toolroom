<script setup lang="ts">
import { MOUNT_LABELS, POWER_FAMILY_LABELS, supportDisplayName } from '../../model/support'
import { usePageApi } from '../context'

const api = usePageApi()
const { doc, activeStep, activeLevelId, selection, scene } = api.session
const { switchLevel } = api.room
const {
  supportEquipment,
  powerFamily,
  randomizeSupport,
  resetSupportStep,
  supportFinish,
  exteriorOpenings,
  supportPlan,
  acPipeTotal,
  acPipeRefrigerant,
} = api.support
</script>

<template>
  <section v-if="activeStep === 'support'" class="rl-card support-card">
    <h2 class="rl-card-title">配套设备</h2>
    <div v-if="doc.levels.length > 1" class="level-tabs">
      <button
        v-for="level in doc.levels"
        :key="`support-level-${level.id}`"
        type="button"
        class="level-tab"
        :class="{ 'is-active': level.id === activeLevelId }"
        @click="switchLevel(level.id)"
      >
        {{ level.name }}
      </button>
    </div>
    <div class="field-grid level-fields">
      <label class="field">
        <span>新建电源家族</span>
        <select v-model="powerFamily" class="select select-bordered select-xs">
          <option v-for="(text, key) in POWER_FAMILY_LABELS" :key="`pf-${key}`" :value="key">
            {{ text }}
          </option>
        </select>
      </label>
      <label class="field">
        <span>外墙洞（馈线窗）</span>
        <span class="rl-readout">{{ exteriorOpenings.length }} 个</span>
      </label>
    </div>

    <p class="rl-hint">
      布放规则：沿墙段自上而下排；落地柜距墙 {{ supportPlan.inset }}、柜间
      {{ supportPlan.gap }}；顺序 配电 → 整流 → 电池 → 空调 → 油机；挂墙设备贴墙按安装高度；
      不铺区不放落地设备。
    </p>
    <div class="support-plan">
      <span class="support-plan-seed">方案 #{{ supportPlan.seed }}</span>
      <span>电源靠{{ supportPlan.powerSide === 'left' ? '左' : '右' }}</span>
      <span>空调靠{{ supportPlan.acWall === 'bottom' ? '下' : '上' }}</span>
      <span>空调间距 {{ supportPlan.acGap }}</span>
    </div>
    <div class="selection-actions">
      <button class="btn btn-xs" type="button" @click="randomizeSupport">随机新方案</button>
      <button class="btn btn-xs btn-ghost" type="button" @click="resetSupportStep">重置本步</button>
    </div>
    <h3 class="rl-sub-title">已放设备 · {{ supportEquipment.length }}</h3>
    <div class="support-list">
      <div
        v-for="item in supportEquipment"
        :key="item.id"
        class="support-row"
        :class="{ 'is-selected': selection === item.id }"
        @click="selection = item.id"
      >
        <span class="support-row-name">
          {{ item.label }} · {{ supportDisplayName(item.kind, item.props) }}
        </span>
        <span
          class="support-row-meta"
          :title="`${item.label} · ${supportDisplayName(item.kind, item.props)}`"
        >
          {{ MOUNT_LABELS[item.props?.mount ?? 'floor'] }} · {{ Math.round(item.elevation ?? 0) }} ·
          {{ item.props?.weightKg ?? 0 }}kg
        </span>
      </div>
      <p v-if="supportEquipment.length === 0" class="rl-hint">
        还没有配套设备：用下方操作卡逐个放，或点「自动布置本步」。
      </p>
    </div>

    <h3 class="rl-sub-title">空调冷媒铜管</h3>
    <div class="support-list">
      <div v-for="pipe in scene.acPipes" :key="pipe.id" class="support-row">
        <span class="support-row-name">
          {{ pipe.label }} · φ{{ pipe.liquidDiameter }}/φ{{ pipe.gasDiameter }}
        </span>
        <span class="support-row-meta">
          {{ (pipe.length / 1000).toFixed(1) }} m · 冷媒 {{ pipe.refrigerantKg }} kg
        </span>
      </div>
      <p v-if="scene.acPipes.length === 0" class="rl-hint">
        用「画铜管」从空调接到外墙洞或室外；加长铜管会直接抬投资，材料表按米 × 液管/气管成对计。
      </p>
    </div>
    <p class="rl-hint">
      铜管合计 {{ acPipeTotal.toFixed(1) }} m · 冷媒追加 {{ acPipeRefrigerant.toFixed(2) }} kg
    </p>

    <h3 class="rl-sub-title">本步自检 · 第 3 步</h3>
    <p
      v-if="supportFinish.blockers.length === 0 && supportFinish.warnings.length === 0"
      class="rl-hint"
    >
      通过：电源类齐全、挂墙高度与服务列已填、空调有铜管路由。
    </p>
    <ul v-else class="finish-list">
      <li v-for="issue in supportFinish.blockers" :key="issue.id" class="finish-item is-blocker">
        阻断：{{ issue.message }}
      </li>
      <li v-for="issue in supportFinish.warnings" :key="issue.id" class="finish-item is-warning">
        注意：{{ issue.message }}
      </li>
    </ul>
  </section>
</template>
