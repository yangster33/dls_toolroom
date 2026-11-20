<script setup lang="ts">
import { usePageApi } from '../context'
import MultiPanel from './MultiPanel.vue'
import EdgeVertexPanel from './EdgeVertexPanel.vue'
import EquipmentPanel from './EquipmentPanel.vue'
import LinearPanel from './LinearPanel.vue'

const api = usePageApi()
const { roomOnly, brush } = api.session
const { exitBrush, multiSelected, selectedEntity, selectedEntityLabel, selectedEntityTypeLabel } =
  api.selection
const { promoteSelection, unlockSelection, deleteSelection } = api.items
</script>

<template>
  <section class="rl-card selection-card">
    <h2 class="rl-card-title">选中项</h2>

    <div v-if="brush" class="brush-chip">
      <span>格式刷：{{ brush.sourceLabel }}</span>
      <button class="btn btn-xs btn-ghost" type="button" @click="exitBrush">退出</button>
    </div>

    <MultiPanel v-if="multiSelected" />

    <template v-else-if="selectedEntity">
      <div class="selection-head">
        <strong>{{ selectedEntityLabel }}</strong>
        <span class="badge badge-xs">{{ selectedEntityTypeLabel }}</span>
      </div>

      <EdgeVertexPanel
        v-if="
          selectedEntity.type === 'edge' ||
          selectedEntity.type === 'vertex' ||
          selectedEntity.type === 'row'
        "
      />
      <EquipmentPanel v-else-if="selectedEntity.type === 'equipment'" />
      <LinearPanel v-else />

      <div
        v-if="selectedEntity.type !== 'edge' && selectedEntity.type !== 'vertex'"
        class="selection-actions"
      >
        <template
          v-if="
            selectedEntity.type !== 'stair' &&
            selectedEntity.type !== 'opening' &&
            selectedEntity.type !== 'guide'
          "
        >
          <button class="btn btn-xs" type="button" @click="promoteSelection">固定</button>
          <button class="btn btn-xs" type="button" @click="unlockSelection">取消固定</button>
        </template>
        <button class="btn btn-xs btn-error" type="button" @click="deleteSelection">删除</button>
      </div>
    </template>
    <p v-else class="rl-hint">
      {{
        roomOnly
          ? '单击柱/禁布查看属性；拖顶点可修改房间轮廓。'
          : '在画布上单击设备、行带或走线架查看属性；拖顶点可修改房间轮廓。'
      }}
    </p>
  </section>
</template>
