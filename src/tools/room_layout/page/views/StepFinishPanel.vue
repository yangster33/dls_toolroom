<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const { activeStep, roomFinish } = api.session
</script>

<template>
  <section v-if="activeStep === 'room'" class="rl-card step-finish">
    <h2 class="rl-card-title">本步自检 · 第 1 步</h2>
    <p v-if="roomFinish.blockers.length === 0 && roomFinish.warnings.length === 0" class="rl-hint">
      几何成立：轮廓有效、楼梯端点正确、门窗已贴墙。
    </p>
    <ul v-else class="finish-list">
      <li v-for="issue in roomFinish.blockers" :key="issue.id" class="finish-item is-blocker">
        阻断：{{ issue.message }}
      </li>
      <li v-for="issue in roomFinish.warnings" :key="issue.id" class="finish-item is-warning">
        注意：{{ issue.message }}
      </li>
    </ul>
    <p class="rl-hint">
      「完成本步」按钮暂不接入：第 1 步只开放自己，等第 3 步配套落地后再接解锁。
    </p>
  </section>
</template>
