/**
 * 用户步骤注册表 —— 与引擎阶段（StageKey）解耦。
 *
 * 引擎仍按 room → support → rows → cabinets → trays → cables 计算；
 * 前端步骤可以更粗（机柜步骤包含 rows + cabinets），也可以暂时只开放第 1 步。
 *
 * `ready` 表示该步骤的前端是否已经完成到可以露出的程度：
 * - true：可被解锁后显示；
 * - false：只在计划里存在，前端不渲染。
 *
 * 第 2 步「静电地板」目前只有占位：`stages: []` / `ready: false`，
 * 等 `StageKey` 增加 `'floor'`、`Level.floor` 与 `compute()` 的 floor 阶段后再打开。
 */
import type { LayoutDoc, LayoutScene, StageKey, ToolMode } from './types'
import {
  finishCabinetStep,
  finishFloorStep,
  finishRoomStep,
  finishSupportStep,
  finishTrayStep,
  type FinishResult,
} from './finish'

export type StepKey =
  | 'room'
  | 'floor'
  | 'support'
  | 'cabinets'
  | 'trays'
  | 'fixtures'
  | 'cables'
  | 'annotations'

export interface StepSpec {
  key: StepKey
  no: number
  label: string
  short: string
  stages: StageKey[]
  tools: ToolMode[]
  ready: boolean
  /**
   * 完成判据：blockers 必须处理，warnings 可确认后继续；scene 用于读取派生结果。
   * 第三参 `skipIds` 给第 5 步声明「不接线的行带」（第 4 步机柜用不到）。
   */
  finish?: (doc: LayoutDoc, scene?: LayoutScene, skipIds?: ReadonlySet<string>) => FinishResult
}

export const STEP_ORDER: StepKey[] = [
  'room',
  'floor',
  'support',
  'cabinets',
  'trays',
  'fixtures',
  'cables',
  'annotations',
]

export const STEP_SPECS: StepSpec[] = [
  {
    key: 'room',
    no: 1,
    label: '基础',
    short: '基础',
    stages: ['room'],
    tools: [
      'select',
      'draw-room',
      'draw-room-merge',
      'draw-room-cut',
      'draw-guide',
      'place-column',
      'place-keepout',
      'place-stair',
      'place-door',
      'place-window',
      'place-feeder-window',
      'pan',
    ],
    ready: true,
    finish: finishRoomStep,
  },
  {
    key: 'floor',
    no: 2,
    label: '静电地板',
    short: '地板',
    // 地板是 room 阶段的派生图层：不进 STAGE_ORDER，避免旧 through 计数错位。
    stages: ['room'],
    tools: ['select', 'draw-floor-cut', 'pan'],
    ready: true,
    finish: finishFloorStep,
  },
  {
    key: 'support',
    no: 3,
    label: '配套设备',
    short: '配套',
    stages: ['support'],
    tools: [
      'select',
      'place-power',
      'place-battery',
      'place-ac',
      'place-generator',
      'place-ground-bar',
      'draw-ac-pipe',
      'pan',
    ],
    ready: true,
    finish: finishSupportStep,
  },
  {
    key: 'cabinets',
    no: 4,
    label: '机柜',
    short: '机柜',
    stages: ['rows', 'cabinets'],
    tools: ['select', 'place-row', 'place-cabinet', 'pan'],
    ready: true,
    finish: finishCabinetStep,
  },
  {
    key: 'trays',
    no: 5,
    label: '走线架',
    short: '走线',
    stages: ['trays'],
    tools: ['select', 'draw-tray', 'pan'],
    ready: true,
    finish: finishTrayStep,
  },
  {
    key: 'fixtures',
    no: 6,
    label: '其他配套',
    short: '其他',
    stages: [],
    tools: ['select', 'pan'],
    ready: false,
  },
  {
    key: 'cables',
    no: 7,
    label: '线缆',
    short: '线缆',
    stages: ['cables'],
    tools: ['select', 'pan'],
    ready: true,
  },
  {
    key: 'annotations',
    no: 8,
    label: '标注',
    short: '标注',
    stages: [],
    tools: ['select', 'pan'],
    ready: false,
  },
]

/** 当前构建里真正可以露出的步骤（按 no 排序）。 */
export function availableSteps(): StepSpec[] {
  return STEP_SPECS.filter((step) => step.ready)
}

export function stepSpec(key: StepKey): StepSpec {
  const spec = STEP_SPECS.find((item) => item.key === key)
  if (!spec) throw new Error(`unknown step: ${key}`)
  return spec
}

export function stepIndex(key: StepKey): number {
  return STEP_ORDER.indexOf(key)
}

export function stepAt(no: number): StepSpec | null {
  return STEP_SPECS.find((step) => step.no === no) ?? null
}

/** 引擎阶段 → 用户步骤；rows 并入 cabinets。 */
export function stepOfStage(stage: StageKey): StepKey {
  if (stage === 'room') return 'room'
  if (stage === 'support') return 'support'
  if (stage === 'rows' || stage === 'cabinets') return 'cabinets'
  if (stage === 'trays') return 'trays'
  return 'cables'
}

/** 用户步骤 → 默认引擎阶段（用于画布/属性面板）。 */
export function stageOfStep(step: StepKey): StageKey {
  if (step === 'room') return 'room'
  // 静电地板是 room 的派生图层，沿用 room 阶段。
  if (step === 'floor') return 'room'
  if (step === 'support') return 'support'
  if (step === 'cabinets') return 'cabinets'
  if (step === 'trays') return 'trays'
  return 'cables'
}

export function isRoomOnly(): boolean {
  return !hasAllStepsFlag()
}

/** 开发预览：`?allSteps=1` 时绕过逐步开放。 */
export function hasAllStepsFlag(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return new URLSearchParams(window.location.search).get('allSteps') === '1'
  } catch {
    return false
  }
}
