<script setup lang="ts">
import { MOUNT_LABELS, POWER_FAMILY_LABELS, specSummary } from '../../model/support'
import type { SupportKind } from '../../model/types'
import { usePageApi } from '../context'

const api = usePageApi()
const { selectedEntity } = api.selection
const { updateSelectedProp, updateSelectedParam } = api.support
const { updateSelectedLabel, updateSelectedNumber, updateSelectedAngle } = api.items
</script>

<template>
  <template v-if="selectedEntity">
    <template v-if="selectedEntity.type === 'equipment'">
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
            :value="selectedEntity.item.rect.x"
            @change="updateSelectedNumber('x', $event)"
          />
        </label>
        <label class="field">
          <span>Y</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.rect.y"
            @change="updateSelectedNumber('y', $event)"
          />
        </label>
        <label class="field">
          <span>宽</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.rect.w"
            @change="updateSelectedNumber('w', $event)"
          />
        </label>
        <label class="field">
          <span>深</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.rect.h"
            @change="updateSelectedNumber('h', $event)"
          />
        </label>
        <label class="field">
          <span>角度°</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="15"
            :value="selectedEntity.item.rotation"
            @change="updateSelectedAngle"
          />
        </label>
      </div>
      <template v-if="selectedEntity.item.kind !== 'cabinet'">
        <h3 class="rl-sub-title">配套属性</h3>
        <div class="field-grid">
          <label v-if="selectedEntity.item.kind === 'power'" class="field">
            <span>家族</span>
            <select
              class="select select-bordered select-xs"
              :value="selectedEntity.item.props?.family ?? 'rectifier'"
              @change="updateSelectedProp('family', $event)"
            >
              <option v-for="(text, key) in POWER_FAMILY_LABELS" :key="`sf-${key}`" :value="key">
                {{ text }}
              </option>
            </select>
          </label>
          <label class="field">
            <span>安装</span>
            <select
              class="select select-bordered select-xs"
              :value="selectedEntity.item.props?.mount ?? 'floor'"
              @change="updateSelectedProp('mount', $event)"
            >
              <option v-for="(text, key) in MOUNT_LABELS" :key="`sm-${key}`" :value="key">
                {{ text }}
              </option>
            </select>
          </label>
          <label v-if="selectedEntity.item.props?.mount === 'wall'" class="field">
            <span>安装高度</span>
            <input
              class="input input-bordered input-xs"
              type="number"
              step="100"
              :value="selectedEntity.item.props?.wallHeight ?? 1300"
              @change="updateSelectedProp('wallHeight', $event)"
            />
          </label>
          <label class="field">
            <span>重量 kg</span>
            <input
              class="input input-bordered input-xs"
              type="number"
              step="10"
              :value="selectedEntity.item.props?.weightKg ?? 0"
              @change="updateSelectedProp('weightKg', $event)"
            />
          </label>
          <label class="field">
            <span>容量 kW</span>
            <input
              class="input input-bordered input-xs"
              type="number"
              step="1"
              :value="selectedEntity.item.props?.capacityKw ?? 0"
              @change="updateSelectedProp('capacityKw', $event)"
            />
          </label>
          <label class="field">
            <span>型号</span>
            <input
              class="input input-bordered input-xs"
              :value="selectedEntity.item.props?.model ?? ''"
              @change="updateSelectedParam('model', $event)"
            />
          </label>
          <label
            v-if="selectedEntity.item.kind === 'power' || selectedEntity.item.kind === 'battery'"
            class="field"
          >
            <span>额定电压 V</span>
            <input
              class="input input-bordered input-xs"
              type="number"
              step="1"
              :value="selectedEntity.item.props?.ratedVoltage ?? 0"
              @change="updateSelectedParam('ratedVoltage', $event)"
            />
          </label>
          <label v-if="selectedEntity.item.kind === 'power'" class="field">
            <span>额定电流 A</span>
            <input
              class="input input-bordered input-xs"
              type="number"
              step="10"
              :value="selectedEntity.item.props?.ratedCurrentA ?? 0"
              @change="updateSelectedParam('ratedCurrentA', $event)"
            />
          </label>
          <label v-if="selectedEntity.item.kind === 'power'" class="field">
            <span>回路数</span>
            <input
              class="input input-bordered input-xs"
              type="number"
              step="1"
              :value="selectedEntity.item.props?.circuits ?? 0"
              @change="updateSelectedParam('circuits', $event)"
            />
          </label>
          <template v-if="selectedEntity.item.kind === 'battery'">
            <label class="field">
              <span>组数</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                step="1"
                :value="selectedEntity.item.props?.groups ?? 0"
                @change="updateSelectedParam('groups', $event)"
              />
            </label>
            <label class="field">
              <span>每组只数</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                step="1"
                :value="selectedEntity.item.props?.cells ?? 0"
                @change="updateSelectedParam('cells', $event)"
              />
            </label>
            <label class="field">
              <span>单只 Ah</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                step="10"
                :value="selectedEntity.item.props?.capacityAh ?? 0"
                @change="updateSelectedParam('capacityAh', $event)"
              />
            </label>
          </template>
          <template
            v-if="selectedEntity.item.kind === 'ac' || selectedEntity.item.kind === 'ac-outdoor'"
          >
            <label class="field">
              <span>制冷量 kW</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                step="0.5"
                :value="selectedEntity.item.props?.coolingKw ?? 0"
                @change="updateSelectedParam('coolingKw', $event)"
              />
            </label>
            <label class="field">
              <span>风量 m³/h</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                step="100"
                :value="selectedEntity.item.props?.airflowM3h ?? 0"
                @change="updateSelectedParam('airflowM3h', $event)"
              />
            </label>
            <label class="field">
              <span>冷媒</span>
              <input
                class="input input-bordered input-xs"
                :value="selectedEntity.item.props?.refrigerant ?? ''"
                @change="updateSelectedParam('refrigerant', $event)"
              />
            </label>
          </template>
          <template v-if="selectedEntity.item.kind === 'generator'">
            <label class="field">
              <span>油箱 L</span>
              <input
                class="input input-bordered input-xs"
                type="number"
                step="50"
                :value="selectedEntity.item.props?.tankLitres ?? 0"
                @change="updateSelectedParam('tankLitres', $event)"
              />
            </label>
            <label class="field">
              <span>燃料</span>
              <select
                class="select select-bordered select-xs"
                :value="selectedEntity.item.props?.fuelType ?? 'diesel'"
                @change="updateSelectedParam('fuelType', $event)"
              >
                <option value="diesel">柴油</option>
                <option value="gas">燃气</option>
              </select>
            </label>
          </template>
          <label class="field">
            <span>外形高 mm</span>
            <input
              class="input input-bordered input-xs"
              type="number"
              step="50"
              :value="selectedEntity.item.props?.heightMm ?? 0"
              @change="updateSelectedParam('heightMm', $event)"
            />
          </label>
          <label class="field field-wide">
            <span>备注</span>
            <input
              class="input input-bordered input-xs"
              :value="selectedEntity.item.props?.remark ?? ''"
              @change="updateSelectedParam('remark', $event)"
            />
          </label>
        </div>
        <p class="rl-hint">
          规格摘要：{{
            specSummary(selectedEntity.item.kind as SupportKind, selectedEntity.item.props) || '—'
          }}
        </p>
        <p class="rl-hint">
          标高 {{ Math.round(selectedEntity.item.elevation ?? 0) }} mm ·
          {{ MOUNT_LABELS[selectedEntity.item.props?.mount ?? 'floor'] }} · 端子
          {{ (selectedEntity.item.props?.terminals ?? []).length }} 个
        </p>
      </template>
      <p class="rl-hint">
        {{ selectedEntity.item.origin === 'manual' ? '手工/已固定' : '自动生成' }}
        <span v-if="selectedEntity.item.rowId"> · {{ selectedEntity.item.rowId }}</span>
      </p>
    </template>
  </template>
</template>
