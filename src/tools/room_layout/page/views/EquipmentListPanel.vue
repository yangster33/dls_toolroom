<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const { activeStep, showCabinetsLayer } = api.session
const {
  equipmentRows,
  cabinetRowCount,
  acPipeRows,
  acPipeTotal,
  acPipeRefrigerant,
  totalEquipmentWeight,
} = api.support
const { exportEquipmentList } = api.exporter
</script>

<template>
  <section v-if="activeStep === 'support'" class="rl-card equipment-list-card">
    <h2 class="rl-card-title">设备清单 · {{ equipmentRows.length }} 台（本步）</h2>
    <p v-if="cabinetRowCount > 0 && !showCabinetsLayer" class="rl-hint">
      另有 {{ cabinetRowCount }} 台机柜不计入本步清单——机柜要到「④
      机柜」步骤才上图，届时会自动列进来。
    </p>
    <div class="equipment-table-wrap">
      <table class="equipment-table">
        <thead>
          <tr>
            <th>序</th>
            <th>编号</th>
            <th>名称</th>
            <th>规格参数</th>
            <th>安装</th>
            <th>标高</th>
            <th>外形 宽×深×高</th>
            <th>重量</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in equipmentRows" :key="`eq-${row.no}`">
            <td>{{ row.no }}</td>
            <td>{{ row.label }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.spec || '—' }}</td>
            <td>{{ row.mount }}</td>
            <td>{{ row.elevation }}</td>
            <td>{{ row.size }}</td>
            <td>{{ row.weightKg || '—' }}</td>
          </tr>
          <tr v-if="equipmentRows.length === 0">
            <td colspan="8">还没有设备：先「生成本步」或手工放置。</td>
          </tr>
        </tbody>
      </table>
    </div>

    <h3 class="rl-sub-title">冷媒铜管 · {{ acPipeRows.length }} 段</h3>
    <div class="equipment-table-wrap">
      <table class="equipment-table">
        <thead>
          <tr>
            <th>序</th>
            <th>编号</th>
            <th>规格</th>
            <th>长度 m</th>
            <th>冷媒 kg</th>
            <th>起点</th>
            <th>终点</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in acPipeRows" :key="`pipe-${row.no}`">
            <td>{{ row.no }}</td>
            <td>{{ row.label }}</td>
            <td>{{ row.spec }}</td>
            <td>{{ row.lengthM.toFixed(1) }}</td>
            <td>{{ row.refrigerantKg }}</td>
            <td>{{ row.from }}</td>
            <td>{{ row.to }}</td>
          </tr>
          <tr v-if="acPipeRows.length === 0">
            <td colspan="7">还没有铜管：用「画铜管」从空调接到室外机/外墙洞。</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="rl-hint">
      合计：设备 {{ equipmentRows.length }} 台 · 落地总重 {{ totalEquipmentWeight }} kg · 铜管
      {{ acPipeTotal.toFixed(1) }} m · 冷媒追加 {{ acPipeRefrigerant.toFixed(2) }} kg
    </p>
    <div class="selection-actions">
      <button class="btn btn-xs btn-primary" type="button" @click="exportEquipmentList">
        导出设备清单 CSV
      </button>
    </div>
  </section>
</template>
