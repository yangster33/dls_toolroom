/**
 * 页面共享会话：文档门面 + 当前步骤 + 选中/工具/放置参数 + 视图开关 + Toast。
 *
 * 只持状态与纯派生值，不放编辑 handler；handler 由 page/steps 与 page/composables
 * 的领域函数接收本会话后提供。页面与面板都通过 `LayoutSession` 读取同一份状态。
 */
import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { getToolById } from '@/tools/toolData'
import { useRoomLayoutDoc } from '../useRoomLayoutDoc'
import { usePlacementPrefs } from '../ui/usePlacementPrefs'
import { useViewPrefs } from '../ui/useViewPrefs'
import { activeLevel as activeLevelOf } from '../model/levels'
import {
  availableSteps,
  hasAllStepsFlag,
  stageOfStep,
  stepSpec,
  type StepKey,
  type StepSpec,
} from '../model/steps'
import type { PowerFamily, StageKey, ToolMode } from '../model/types'

const STEP_STORAGE_KEY = 'dls.room_layout.step.v1'

function readStoredStep(): StepKey {
  try {
    const raw = localStorage.getItem(STEP_STORAGE_KEY)
    if (!raw) return 'room'
    const found = availableSteps().find((step) => step.key === raw)
    return found ? found.key : 'room'
  } catch {
    return 'room'
  }
}

export type CanvasApi = {
  fit: () => void
  zoomBy: (factor: number) => void
  flashNudge: (id: string) => void
}

export function useLayoutSession() {
  const layout = useRoomLayoutDoc()
  const { doc } = layout

  const toolConfig = getToolById('room_layout')
  const placement = usePlacementPrefs()
  const { snapGrid, legendCollapsed, toggleLegend } = useViewPrefs()

  const allSteps = hasAllStepsFlag()
  const activeStep = ref<StepKey>(readStoredStep())
  /**
   * 引擎阶段指针；**从上次步骤推导**，否则刷新后 `stage` 回到 room，
   * 第 3/4 步的「生成本步」按钮会因为 `stage === 'room'` 而消失。
   */
  const stage = ref<StageKey>(stageOfStep(activeStep.value))
  const roomOnly = computed(() => !allSteps)
  const showDownstream = computed(() => !roomOnly.value)
  /** 正式入口放出的最后一步：每落一步只改这个数。 */
  const STEP_UNLOCKED = 4
  const unlockedStep = ref(STEP_UNLOCKED)
  const visibleSteps = computed<StepSpec[]>(() => {
    const steps = availableSteps()
    return allSteps ? steps : steps.filter((step) => step.no <= unlockedStep.value)
  })
  const stepLabel = computed(() => stepSpec(activeStep.value).label)

  const activeLevel = computed(() => activeLevelOf(doc.value, doc.value.activeLevelId))
  const activeLevelId = computed(() => activeLevel.value.id)
  const activeOpenings = computed(() =>
    doc.value.openings.filter((opening) => opening.levelId === activeLevelId.value),
  )
  const roomFinish = computed(
    () => stepSpec('room').finish?.(doc.value) ?? { blockers: [], warnings: [] },
  )

  /** 多选集合（有序，最后一个 = 主选中）；`selection` 是兼容视图。 */
  const selectionIds = ref<string[]>([])
  const selection = computed<string | null>({
    get: () => selectionIds.value[selectionIds.value.length - 1] ?? null,
    set: (id: string | null) => {
      selectionIds.value = id ? [id] : []
    },
  })

  const tool = ref<ToolMode>('select')
  const powerFamily = ref<PowerFamily>('rectifier')

  const show = reactive({
    grid: true,
    labels: true,
    trays: true,
    cables: true,
    dimensions: true,
    angles: false,
    guides: true,
  })
  const snapEnabled = ref(true)
  const orthoEnabled = ref(false)

  /** 每步该露出的画布图层（渐进式显示）。 */
  const stepLayers = computed(() => {
    const step = activeStep.value
    const none = { rows: false, equipment: false, cabinets: false, trays: false, cables: false }
    if (step === 'room' || step === 'floor') return none
    if (step === 'support') return { ...none, equipment: true }
    if (step === 'cabinets') return { ...none, rows: true, equipment: true, cabinets: true }
    if (step === 'trays')
      return { rows: true, equipment: true, cabinets: true, trays: true, cables: false }
    return { rows: true, equipment: true, cabinets: true, trays: true, cables: true }
  })
  const showEquipmentLayer = computed(() => allSteps || stepLayers.value.equipment)
  const showCabinetsLayer = computed(() => allSteps || stepLayers.value.cabinets)
  const showRowsLayer = computed(() => allSteps || stepLayers.value.rows)
  const showTraysLayer = computed(() => allSteps || (stepLayers.value.trays && show.trays))
  const showCablesLayer = computed(() => allSteps || (stepLayers.value.cables && show.cables))
  /** 生成按钮：第 1 步以外都允许。 */
  const generationAllowed = computed(() => allSteps || activeStep.value !== 'room')

  const canvasRef = ref<CanvasApi | null>(null)
  const contentOverflow = ref(false)
  const northPanelOpen = ref(false)
  const fileInput = ref<HTMLInputElement | null>(null)
  const exportMenu = ref<HTMLDetailsElement | null>(null)

  const toast = ref('')
  let toastTimer: ReturnType<typeof setTimeout> | null = null
  function notify(message: string): void {
    toast.value = message
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toast.value = ''
    }, 2200)
  }

  /** 格式刷：已拾取的规格 + 源名称（null = 未拾取）。 */
  const brush = ref<{
    style: import('../model/formatBrush').BrushStyle
    sourceLabel: string
  } | null>(null)

  watch(activeStep, (next) => {
    try {
      localStorage.setItem(STEP_STORAGE_KEY, next)
    } catch {
      // 存储不可用时只保留内存
    }
  })

  onScopeDispose(() => {
    if (toastTimer) clearTimeout(toastTimer)
  })

  return {
    ...layout,
    toolConfig,
    placement,
    snapGrid,
    legendCollapsed,
    toggleLegend,
    stage,
    allSteps,
    activeStep,
    roomOnly,
    showDownstream,
    visibleSteps,
    stepLabel,
    activeLevel,
    activeLevelId,
    activeOpenings,
    roomFinish,
    selectionIds,
    selection,
    tool,
    powerFamily,
    show,
    snapEnabled,
    orthoEnabled,
    stepLayers,
    showEquipmentLayer,
    showCabinetsLayer,
    showRowsLayer,
    showTraysLayer,
    showCablesLayer,
    generationAllowed,
    canvasRef,
    contentOverflow,
    northPanelOpen,
    fileInput,
    exportMenu,
    toast,
    notify,
    brush,
  }
}

export type LayoutSession = ReturnType<typeof useLayoutSession>
