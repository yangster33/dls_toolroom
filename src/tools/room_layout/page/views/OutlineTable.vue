<script setup lang="ts">
import { encodeEdge, encodeVertex } from '../../model/selection'
import { usePageApi } from '../context'

const api = usePageApi()
const { activeLevel, selection } = api.session
const { selectedEntity } = api.selection
const { roomEdges } = api.panels
const { updateVertex, deleteVertex, addVertex } = api.room
</script>

<template>
  <details class="rl-card rl-details" open>
    <summary class="rl-card-title">房间顶点 / 边长</summary>
    <div class="vertex-head"><span>点</span><span>X</span><span>Y</span><span></span></div>
    <div class="vertex-list">
      <div
        v-for="(point, index) in activeLevel.outline"
        :key="`v-${index}`"
        class="vertex-row"
        :class="{
          'is-selected': selectedEntity?.type === 'vertex' && selectedEntity.index === index,
        }"
        @click="selection = encodeVertex(index)"
      >
        <span class="vertex-name">P{{ index + 1 }}</span>
        <input
          class="input input-bordered input-xs"
          type="number"
          :value="point.x"
          @change="updateVertex(index, 'x', $event)"
        />
        <input
          class="input input-bordered input-xs"
          type="number"
          :value="point.y"
          @change="updateVertex(index, 'y', $event)"
        />
        <button class="btn btn-xs btn-ghost" type="button" @click="deleteVertex(index)">删</button>
      </div>
    </div>
    <div class="edge-list">
      <span
        v-for="edge in roomEdges"
        :key="edge.key"
        :class="{
          'is-selected': selectedEntity?.type === 'edge' && selectedEntity.index === edge.index,
        }"
        @click="selection = encodeEdge(edge.index)"
      >
        {{ edge.label }} <strong>{{ edge.length }}</strong>
      </span>
    </div>
    <button class="btn btn-xs" type="button" @click="addVertex">加顶点</button>
  </details>
</template>
