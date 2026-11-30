<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const { doc, activeStep, activeLevelId, selection } = api.session
const { switchLevel } = api.room
const {
  trayCount,
  mainCount,
  branchCount,
  totalLengthM,
  floorSurface,
  trayMultiLayer,
  toggleTier,
  currentTier,
  minClearance,
  clearanceMin,
  rowSkipState,
  toggleSkipTrayRow,
  visibleTrays,
  trayFinish,
} = api.trays
</script>

<template>
  <section v-if="activeStep === 'trays'" class="rl-card tray-card">
    <h2 class="rl-card-title">走线架</h2>

    <div v-if="doc.levels.length > 1" class="level-tabs">
      <button
        v-for="level in doc.levels"
        :key="`tray-level-${level.id}`"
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
        <span>视图</span>
        <button class="btn btn-xs" type="button" @click="toggleTier">
          {{ trayMultiLayer ? `第 ${currentTier} 层` : '单层（全部）' }}
        </button>
      </label>
      <label class="field">
        <span>主干 / 分支</span>
        <span class="rl-readout">{{ mainCount }} / {{ branchCount }}</span>
      </label>
    </div>

    <p class="rl-hint">
      分层（层号 / 介质 /
      标高）是逻辑标记，走线仍按一张二维图自动路由；竖井为二维示意，不做洞口与剖面。
      生成、固化与清空在「操作」卡里；选中走线架后到右侧属性面板改层号 / 介质 / 标高。
    </p>

    <h3 class="rl-sub-title">走线架 · {{ trayCount }} 段 · {{ totalLengthM.toFixed(1) }} m</h3>
    <div class="cabinet-list">
      <div
        v-for="item in visibleTrays"
        :key="item.id"
        class="cabinet-row"
        :class="{ 'is-selected': selection === item.id }"
        @click="selection = item.id"
      >
        <span class="cabinet-row-name">
          {{ item.roleLabel }} · {{ item.kindLabel }}{{ item.manual ? ' · 手工' : '' }}
        </span>
        <span class="cabinet-row-meta">
          第 {{ item.tier }} 层 · {{ item.mediumLabel }} · 底标高 {{ item.elevation }} ·
          {{ item.lengthM.toFixed(1) }} m · 宽 {{ item.width }}
        </span>
      </div>
      <p v-if="visibleTrays.length === 0" class="rl-hint">
        没有走线架：点「生成本步」自动布线，或用「画主干」手工画。
      </p>
    </div>

    <h3 class="rl-sub-title">行带接线</h3>
    <label v-for="row in rowSkipState" :key="row.id" class="tray-skip">
      <input
        class="checkbox checkbox-xs"
        type="checkbox"
        :checked="row.skip"
        @change="toggleSkipTrayRow(row.id)"
      />
      <span>{{ row.label }} · {{ row.skip ? '不接线' : '需接分支' }}</span>
    </label>
    <p v-if="rowSkipState.length === 0" class="rl-hint">还没有行带，先到第 4 步布列。</p>

    <h3 class="rl-sub-title">净空</h3>
    <p v-if="minClearance !== null" class="rl-hint">
      最不利净空 {{ minClearance }} mm（建议 ≥ {{ clearanceMin }} mm）· 地板面标高
      {{ Math.round(floorSurface) }} mm
    </p>
    <p v-else class="rl-hint">还没有走线架，净空暂不可算。</p>

    <h3 class="rl-sub-title">本步自检 · 第 5 步</h3>
    <p v-if="trayFinish.blockers.length === 0 && trayFinish.warnings.length === 0" class="rl-hint">
      通过：主干与分支齐全，走线架在房间内，净空与分层满足建议值。
    </p>
    <ul v-else class="finish-list">
      <li v-for="issue in trayFinish.blockers" :key="issue.id" class="finish-item is-blocker">
        阻断：{{ issue.message }}
      </li>
      <li v-for="issue in trayFinish.warnings" :key="issue.id" class="finish-item is-warning">
        注意：{{ issue.message }}
      </li>
    </ul>
  </section>
</template>
