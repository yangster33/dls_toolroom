<script setup lang="ts">
/**
 * 机房工具装配层：只负责创建会话、装配各域 API、提供注入，并把页面骨架摆出来。
 * 具体面板/画布/属性见 page/views/*。
 */
import { watch } from 'vue'
import { isPartSelection, isPartSelectionInRange } from './model/selection'
import { stepOfStage } from './model/steps'
import { useLayoutSession } from './page/session'
import { useFloorStep } from './page/steps/floor/useFloorStep'
import { useLayoutSelection } from './page/composables/useLayoutSelection'
import { useLayoutItemCommands } from './page/composables/useLayoutItemCommands'
import { useSupportStep } from './page/steps/support/useSupportStep'
import { useCabinetStep } from './page/steps/cabinets/useCabinetStep'
import { useTrayStep } from './page/steps/trays/useTrayStep'
import { useLayoutTools } from './page/composables/useLayoutTools'
import { useRoomStep } from './page/steps/room/useRoomStep'
import { useLayoutChecks } from './page/composables/useLayoutChecks'
import { useLayoutWorkflow } from './page/composables/useLayoutWorkflow'
import { useLayoutPlacement } from './page/composables/useLayoutPlacement'
import { useLayoutPanels } from './page/composables/useLayoutPanels'
import { useLayoutExport } from './page/composables/useLayoutExport'
import { useLayoutKeyboard } from './page/composables/useLayoutKeyboard'
import { providePageApi } from './page/context'
import RoomHeader from './page/views/RoomHeader.vue'
import LevelPanel from './page/views/LevelPanel.vue'
import FloorPanel from './page/views/FloorPanel.vue'
import SupportPanel from './page/views/SupportPanel.vue'
import CabinetPanel from './page/views/CabinetPanel.vue'
import TrayPanel from './page/views/TrayPanel.vue'
import EquipmentListPanel from './page/views/EquipmentListPanel.vue'
import ActionPanel from './page/views/ActionPanel.vue'
import PlacementPanel from './page/views/PlacementPanel.vue'
import StrategyPanel from './page/views/StrategyPanel.vue'
import CanvasStage from './page/views/CanvasStage.vue'
import SelectionPanel from './page/views/SelectionPanel.vue'
import OutlineTable from './page/views/OutlineTable.vue'
import StepFinishPanel from './page/views/StepFinishPanel.vue'
import CheckSection from './page/views/CheckSection.vue'
import StepRail from './ui/StepRail.vue'
import './styles/room-layout-base.css'
import './styles/room-layout-panels.css'

const session = useLayoutSession()
const floor = useFloorStep(session)
const selection = useLayoutSelection(session)
const itemCommands = useLayoutItemCommands(session)
const support = useSupportStep(session, itemCommands.patchSelected)
const cabinets = useCabinetStep(session, itemCommands.patchSelected)
const trays = useTrayStep(session)
const tools = useLayoutTools(session)
const room = useRoomStep(session)
const checks = useLayoutChecks(session)
const workflow = useLayoutWorkflow(session)
const placement = useLayoutPlacement(session, tools)
const panels = useLayoutPanels(session, floor.showFloorLegend)
const exporter = useLayoutExport(session, support)
const keyboard = useLayoutKeyboard(session, tools, selection)

providePageApi({
  session,
  floor,
  selection,
  items: itemCommands,
  support,
  cabinets,
  trays,
  tools,
  room,
  checks,
  workflow,
  placement,
  panels,
  exporter,
  keyboard,
})

const {
  tool,
  brush,
  stage,
  activeStep,
  activeLevel,
  doc,
  scene,
  selectionIds,
  toast,
  visibleSteps,
} = session
const { goStep } = workflow

// 切换工具时把当前步骤带过去（工具本身跨步骤可用）。
watch(tool, (value) => {
  if (value !== 'format-brush') brush.value = null
  const map = {
    'draw-room': 'room',
    'draw-room-merge': 'room',
    'draw-room-cut': 'room',
    'draw-guide': 'room',
    'place-row': 'rows',
    'place-cabinet': 'cabinets',
    'place-power': 'support',
    'place-battery': 'support',
    'place-ac': 'support',
    'place-generator': 'support',
    'place-ground-bar': 'support',
    'draw-ac-pipe': 'support',
    'place-column': 'room',
    'place-keepout': 'room',
    'place-stair': 'room',
    'place-door': 'room',
    'place-window': 'room',
    'place-feeder-window': 'room',
    'draw-tray': 'trays',
  } as const
  const next = map[value as keyof typeof map]
  if (next) {
    stage.value = next
    const nextStep = stepOfStage(next)
    if (nextStep !== activeStep.value) activeStep.value = nextStep
  }
})

// 场景重算后清理已不存在的选中 id。
watch(
  scene,
  (value) => {
    const ids = selectionIds.value
    if (!ids.length) return
    const exists = (id: string): boolean => {
      if (isPartSelection(id)) return isPartSelectionInRange(id, activeLevel.value.outline.length)
      return (
        value.equipment.some((item) => item.id === id) ||
        value.rows.some((item) => item.id === id) ||
        value.trays.some((item) => item.id === id) ||
        value.acPipes.some((item) => item.id === id) ||
        doc.value.stairs.some((item) => item.id === id) ||
        doc.value.openings.some((item) => item.id === id) ||
        (doc.value.guides ?? []).some((item) => item.id === id) ||
        doc.value.items.some((item) => item.id === id)
      )
    }
    const next = ids.filter(exists)
    if (next.length !== ids.length) selectionIds.value = next
  },
  { deep: false },
)

watch(session.historyVersion, () => {
  selectionIds.value = []
})
</script>

<template>
  <div class="room-layout-page">
    <RoomHeader />

    <div class="rl-grid">
      <aside class="rl-left">
        <section class="rl-card">
          <h2 class="rl-card-title">工作流</h2>
          <StepRail :step="activeStep" :steps="visibleSteps" :scene="scene" @update:step="goStep" />
        </section>
        <LevelPanel />
        <FloorPanel />
        <SupportPanel />
        <CabinetPanel />
        <TrayPanel />
        <EquipmentListPanel />
        <ActionPanel />
        <PlacementPanel />
        <StrategyPanel />
      </aside>

      <CanvasStage />

      <aside class="rl-right">
        <div class="rl-right-inner">
          <SelectionPanel />
          <OutlineTable />
          <StepFinishPanel />
          <CheckSection />
        </div>
      </aside>
    </div>

    <div v-if="toast" class="rl-toast">{{ toast }}</div>
  </div>
</template>
