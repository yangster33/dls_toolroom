<script setup lang="ts">
import { usePageApi } from '../context'

const api = usePageApi()
const { selectedEntity } = api.selection
const { showDownstream, activeLevel } = api.session
const {
  selectedVertexInfo,
  updateEdgeLength,
  updateEdgeAngle,
  insertVertexOnSelectedEdge,
  deleteSelectedEdge,
  updateVertex,
  deleteVertex,
  onLevelNumber,
} = api.room
const { updateSelectedLabel, updateSelectedNumber, updateSelectedAngle } = api.items
</script>

<template>
  <template v-if="selectedEntity">
    <template v-if="selectedEntity.type === 'edge'">
      <div class="field-grid">
        <label class="field">
          <span>长度 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="50"
            :value="Math.round(selectedEntity.length)"
            @change="updateEdgeLength"
          />
        </label>
        <label class="field">
          <span>方向 °</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="5"
            :value="selectedEntity.angle.toFixed(1)"
            @change="updateEdgeAngle"
          />
        </label>
        <label class="field">
          <span>墙厚 mm（整层）</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="10"
            :value="activeLevel.wallThickness"
            @change="onLevelNumber('wallThickness', $event)"
          />
        </label>
      </div>
      <div class="selection-actions">
        <button class="btn btn-xs" type="button" @click="insertVertexOnSelectedEdge">
          中点插顶点
        </button>
        <button class="btn btn-xs btn-ghost" type="button" @click="deleteSelectedEdge">
          删这条边
        </button>
      </div>
      <p class="rl-hint">
        改长度/方向时终点沿边移动，相邻边跟着伸缩；在画布上拖动这条边则是整体平移、相邻边角度不变。墙厚是整层属性。
      </p>
    </template>

    <template v-else-if="selectedEntity.type === 'vertex'">
      <div class="field-grid">
        <label class="field">
          <span>X</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.point.x"
            @change="updateVertex(selectedEntity.index, 'x', $event)"
          />
        </label>
        <label class="field">
          <span>Y</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.point.y"
            @change="updateVertex(selectedEntity.index, 'y', $event)"
          />
        </label>
        <template v-if="selectedVertexInfo">
          <label class="field">
            <span>内角 °</span>
            <input
              class="input input-bordered input-xs"
              type="text"
              :value="selectedVertexInfo.angle.toFixed(1)"
              readonly
            />
          </label>
          <label class="field">
            <span>邻边 mm</span>
            <input
              class="input input-bordered input-xs"
              type="text"
              :value="`${Math.round(selectedVertexInfo.prevLength)} / ${Math.round(selectedVertexInfo.nextLength)}`"
              readonly
            />
          </label>
        </template>
      </div>
      <div class="selection-actions">
        <button
          class="btn btn-xs btn-ghost"
          type="button"
          @click="deleteVertex(selectedEntity.index)"
        >
          删这个顶点
        </button>
      </div>
    </template>

    <template v-else-if="showDownstream && selectedEntity.type === 'row'">
      <label class="field">
        <span>标签</span>
        <input
          class="input input-bordered input-xs"
          :value="selectedEntity.item.label"
          @change="updateSelectedLabel"
        />
      </label>
      <div class="field-grid">
        <label class="field">
          <span>X</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.x"
            @change="updateSelectedNumber('x', $event)"
          />
        </label>
        <label class="field">
          <span>Y</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.y"
            @change="updateSelectedNumber('y', $event)"
          />
        </label>
        <label class="field">
          <span>长度</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.length"
            @change="updateSelectedNumber('length', $event)"
          />
        </label>
        <label class="field">
          <span>角度°</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="15"
            :value="selectedEntity.item.angle ?? 0"
            @change="updateSelectedAngle"
          />
        </label>
      </div>
    </template>
  </template>
</template>
