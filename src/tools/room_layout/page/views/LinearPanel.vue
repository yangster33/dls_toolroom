<script setup lang="ts">
import { computed } from 'vue'
import { OPENING_KIND_GROUPS, OPENING_LABELS } from '../../model/levels'
import { usePageApi } from '../context'

const api = usePageApi()
const { selectedEntity, selectedOpeningSwing } = api.selection
const { doc, showDownstream } = api.session
const { acOutdoorUnits, exteriorOpenings } = api.support
const {
  updateStairLevel,
  updateStairDirection,
  updateStairNumber,
  updateOpeningSwing,
  updateOpeningSide,
  updateOpeningKind,
  updateOpeningNumber,
  snapOpeningToWall,
  updateSelectedLabel,
  updateSelectedNumber,
  updateSelectedTrayWidth,
  updateSelectedTrayHeight,
  updateSelectedTrayTier,
  updateSelectedTrayMedium,
  updateSelectedTrayElevation,
  updateSelectedTrayKind,
  updateSelectedTraySpacing,
} = api.items
const { mediumLabels, kindLabels } = api.trays
const { updatePipeParam, acIndoorUnits, pipeEndKey, updatePipeEnd } = api.support

/** 常见走线架宽度规格（300/400/600/800），自定义值落在列表外时给一个占位项。 */
const TRAY_WIDTH_PRESETS = [300, 400, 600, 800] as const
const trayWidthOption = computed(() => {
  const entity = selectedEntity.value
  if (!entity || !('item' in entity) || entity.type !== 'tray') return 'custom'
  return (TRAY_WIDTH_PRESETS as readonly number[]).includes(entity.item.width)
    ? entity.item.width
    : 'custom'
})
function onTrayWidthSelect(event: Event): void {
  const value = Number((event.target as HTMLSelectElement).value)
  if (Number.isFinite(value) && value > 0)
    updateSelectedTrayWidth({ target: { value } } as unknown as Event)
}
</script>

<template>
  <template v-if="selectedEntity">
    <template v-if="selectedEntity.type === 'pipe'">
      <p class="rl-hint">
        冷媒铜管 · {{ selectedEntity.item.points.length }} 个折点 · 长度
        {{ (selectedEntity.item.length / 1000).toFixed(1) }} m · 冷媒
        {{ selectedEntity.item.refrigerantKg }} kg
      </p>
      <div class="field-grid">
        <label class="field">
          <span>液管 φ</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="0.01"
            :value="selectedEntity.item.liquidDiameter"
            @change="updatePipeParam('liquidDiameter', $event)"
          />
        </label>
        <label class="field">
          <span>气管 φ</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="0.01"
            :value="selectedEntity.item.gasDiameter"
            @change="updatePipeParam('gasDiameter', $event)"
          />
        </label>
        <label class="field">
          <span>保温 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="5"
            :value="selectedEntity.item.insulation"
            @change="updatePipeParam('insulation', $event)"
          />
        </label>
        <label class="field">
          <span>路由高 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="50"
            :value="selectedEntity.item.elevation"
            @change="updatePipeParam('elevation', $event)"
          />
        </label>
        <label class="field">
          <span>起点室内机</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.fromEquipmentId ?? ''"
            @change="updatePipeParam('fromEquipmentId', $event)"
          >
            <option value="">（不指定）</option>
            <option v-for="item in acIndoorUnits" :key="`pipe-from-${item.id}`" :value="item.id">
              {{ item.label }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>终点</span>
          <select
            class="select select-bordered select-xs"
            :value="pipeEndKey(selectedEntity.item)"
            @change="updatePipeEnd($event)"
          >
            <option value="">（自由端 · 至室外机）</option>
            <option
              v-for="item in acOutdoorUnits"
              :key="`pipe-to-${item.id}`"
              :value="`eq:${item.id}`"
            >
              室外机 {{ item.label }}
            </option>
            <option
              v-for="opening in exteriorOpenings"
              :key="`pipe-to-open-${opening.id}`"
              :value="`op:${opening.id}`"
            >
              外墙洞 {{ opening.label }}
            </option>
          </select>
        </label>
      </div>
      <p class="rl-hint">铜管按米计价：改管径/路由高度会重算长度与冷媒追加量，材料表同步更新。</p>
    </template>

    <template v-else-if="selectedEntity.type === 'stair'">
      <div class="field-grid">
        <label class="field">
          <span>起层</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.fromLevelId"
            @change="updateStairLevel('fromLevelId', $event)"
          >
            <option v-for="level in doc.levels" :key="`from-${level.id}`" :value="level.id">
              {{ level.name }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>到层</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.toLevelId"
            @change="updateStairLevel('toLevelId', $event)"
          >
            <option v-for="level in doc.levels" :key="`to-${level.id}`" :value="level.id">
              {{ level.name }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>方向</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.direction"
            @change="updateStairDirection"
          >
            <option value="up">上行</option>
            <option value="down">下行</option>
            <option value="both">双向</option>
          </select>
        </label>
        <label class="field">
          <span>梯宽 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="50"
            :value="selectedEntity.item.width"
            @change="updateStairNumber('width', $event)"
          />
        </label>
      </div>
      <div class="field-grid">
        <label class="field">
          <span>X</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.rect.x"
            @change="updateStairNumber('x', $event)"
          />
        </label>
        <label class="field">
          <span>Y</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.rect.y"
            @change="updateStairNumber('y', $event)"
          />
        </label>
        <label class="field">
          <span>宽</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.rect.w"
            @change="updateStairNumber('w', $event)"
          />
        </label>
        <label class="field">
          <span>深</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.rect.h"
            @change="updateStairNumber('h', $event)"
          />
        </label>
      </div>
      <p class="rl-hint">楼梯首版只做矩形符号；踏步、扶手、洞口后补。</p>
    </template>

    <template v-else-if="selectedEntity.type === 'opening'">
      <label class="field">
        <span>类型</span>
        <select
          class="select select-bordered select-xs"
          :value="selectedEntity.item.openingKind"
          @change="updateOpeningKind"
        >
          <optgroup
            v-for="group in OPENING_KIND_GROUPS"
            :key="`ok-${group.label}`"
            :label="group.label"
          >
            <option v-for="kind in group.kinds" :key="kind" :value="kind">
              {{ OPENING_LABELS[kind] }}
            </option>
          </optgroup>
        </select>
      </label>
      <div v-if="selectedOpeningSwing" class="field-grid">
        <label class="field">
          <span>合页侧</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.swing ?? 'left'"
            @change="updateOpeningSwing"
          >
            <option value="left">左</option>
            <option value="right">右</option>
          </select>
        </label>
        <label class="field">
          <span>开向</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.side ?? 'in'"
            @change="updateOpeningSide"
          >
            <option value="in">朝内</option>
            <option value="out">朝外</option>
          </select>
        </label>
      </div>
      <div class="field-grid">
        <label class="field">
          <span>X</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.point.x"
            @change="updateOpeningNumber('x', $event)"
          />
        </label>
        <label class="field">
          <span>Y</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            :value="selectedEntity.item.point.y"
            @change="updateOpeningNumber('y', $event)"
          />
        </label>
        <label class="field">
          <span>洞宽 mm</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            step="50"
            :value="selectedEntity.item.width"
            @change="updateOpeningNumber('width', $event)"
          />
        </label>
        <label class="field">
          <span>角度°</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            step="15"
            :value="selectedEntity.item.angle"
            @change="updateOpeningNumber('angle', $event)"
          />
        </label>
      </div>
      <button class="btn btn-xs" type="button" @click="snapOpeningToWall">贴墙</button>
    </template>

    <template v-else-if="selectedEntity.type === 'guide'">
      <p class="rl-hint">
        辅助线：{{ selectedEntity.item.label }}，只作吸附目标；可删除，不参与导出图元统计。
      </p>
    </template>

    <template v-else-if="selectedEntity.type === 'column' || selectedEntity.type === 'keepout'">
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
      </div>
    </template>

    <template v-else-if="selectedEntity.type === 'tray'">
      <p class="rl-hint">
        走线架：{{ selectedEntity.item.role === 'main' ? '主干' : '分支' }} ·
        {{ selectedEntity.item.points.length }} 个点
      </p>
      <div class="field-grid">
        <label class="field">
          <span>宽度常用规格</span>
          <select
            class="select select-bordered select-xs"
            :value="trayWidthOption"
            @change="onTrayWidthSelect($event)"
          >
            <option v-for="w in TRAY_WIDTH_PRESETS" :key="w" :value="w">{{ w }} mm</option>
            <option v-if="trayWidthOption === 'custom'" value="custom">
              自定义 {{ selectedEntity.item.width }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>宽度（自定义）</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="50"
            :value="selectedEntity.item.width"
            @change="updateSelectedTrayWidth($event)"
          />
        </label>
        <label class="field">
          <span>桥架高度 / 槽深</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="30"
            max="150"
            :value="selectedEntity.item.height ?? 100"
            @change="updateSelectedTrayHeight($event)"
          />
        </label>
        <label class="field">
          <span>层号</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="0"
            max="8"
            :value="selectedEntity.item.tier ?? 0"
            @change="updateSelectedTrayTier($event)"
          />
        </label>
        <label class="field">
          <span>标高（相对地板面）</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="100"
            max="6000"
            :value="selectedEntity.item.elevation ?? 2400"
            @change="updateSelectedTrayElevation($event)"
          />
        </label>
        <label class="field">
          <span>介质</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.medium ?? 'mixed'"
            @change="updateSelectedTrayMedium($event)"
          >
            <option v-for="(label, key) in mediumLabels" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>类型</span>
          <select
            class="select select-bordered select-xs"
            :value="selectedEntity.item.kindType ?? selectedEntity.item.role"
            @change="updateSelectedTrayKind($event)"
          >
            <option v-for="(label, key) in kindLabels" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label class="field">
          <span>支吊架间距</span>
          <input
            class="input input-bordered input-xs"
            type="number"
            min="300"
            max="6000"
            :value="selectedEntity.item.supportSpacing ?? 1500"
            @change="updateSelectedTraySpacing($event)"
          />
        </label>
      </div>
      <p class="rl-hint">分层只是标记，走线仍按一张二维图路由；竖井为二维示意，不做洞口与剖面。</p>
    </template>
  </template>
</template>
