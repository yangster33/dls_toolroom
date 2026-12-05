/**
 * 放置参数：先调尺寸/角度，再放到画布。
 *
 * 按图元种类记忆（改一次下次沿用），存 localStorage，独立于 LayoutDoc。
 */
import { reactive, watch } from 'vue'
import type { SupportProps, ToolMode } from '../model/types'

export type PlaceKind =
  | 'column'
  | 'keepout'
  | 'stair'
  | 'cabinet'
  | 'power'
  | 'battery'
  | 'ac'
  | 'ac-outdoor'
  | 'generator'
  | 'ground-bar'
  | 'door'
  | 'window'
  | 'feeder-window'

export interface PlacementSize {
  /** 平面宽 mm */
  w: number
  /** 平面深 mm */
  h: number
  /** 旋转角（度） */
  rotation: number
  /** 门窗洞宽 / 楼梯梯宽 mm */
  width: number
}

/** 工具 → 图元种类；没有映射的工具（选择、画墙、走线）不参与放置参数。 */
export const PLACE_KIND_BY_TOOL: Partial<Record<ToolMode, PlaceKind>> = {
  'place-column': 'column',
  'place-keepout': 'keepout',
  'place-stair': 'stair',
  'place-power': 'power',
  'place-battery': 'battery',
  'place-ac': 'ac',
  'place-ac-outdoor': 'ac-outdoor',
  'place-generator': 'generator',
  'place-ground-bar': 'ground-bar',
  'place-door': 'door',
  'place-window': 'window',
  'place-feeder-window': 'feeder-window',
}

export const PLACE_KIND_LABELS: Record<PlaceKind, string> = {
  column: '柱',
  keepout: '禁布',
  stair: '楼梯',
  cabinet: '机柜',
  power: '电源',
  battery: '电池',
  ac: '空调',
  'ac-outdoor': '空调室外机',
  generator: '油机',
  'ground-bar': '接地排',
  door: '门',
  window: '窗',
  'feeder-window': '外墙洞',
}

export const DEFAULT_PLACEMENTS: Record<PlaceKind, PlacementSize> = {
  column: { w: 400, h: 400, rotation: 0, width: 400 },
  keepout: { w: 1000, h: 1000, rotation: 0, width: 1000 },
  stair: { w: 2400, h: 2400, rotation: 0, width: 1200 },
  cabinet: { w: 600, h: 1200, rotation: 0, width: 600 },
  power: { w: 800, h: 600, rotation: 0, width: 800 },
  battery: { w: 800, h: 600, rotation: 0, width: 800 },
  ac: { w: 800, h: 800, rotation: 0, width: 800 },
  'ac-outdoor': { w: 1000, h: 800, rotation: 0, width: 1000 },
  generator: { w: 3000, h: 1200, rotation: 0, width: 3000 },
  'ground-bar': { w: 2000, h: 40, rotation: 0, width: 2000 },
  door: { w: 900, h: 200, rotation: 0, width: 900 },
  window: { w: 1200, h: 200, rotation: 0, width: 1200 },
  'feeder-window': { w: 600, h: 200, rotation: 0, width: 600 },
}

const STORAGE_KEY = 'dls.room_layout.place.v1'
const PROP_STORAGE_KEY = 'dls.room_layout.place.props.v1'

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function normalizeSize(
  input: Partial<PlacementSize> | undefined,
  fallback: PlacementSize,
): PlacementSize {
  return {
    w: Math.max(100, finite(input?.w, fallback.w)),
    h: Math.max(100, finite(input?.h, fallback.h)),
    rotation: finite(input?.rotation, fallback.rotation),
    width: Math.max(100, finite(input?.width, fallback.width)),
  }
}

function loadPrefs(): Record<PlaceKind, PlacementSize> {
  const result = {} as Record<PlaceKind, PlacementSize>
  for (const kind of Object.keys(DEFAULT_PLACEMENTS) as PlaceKind[]) {
    result[kind] = { ...DEFAULT_PLACEMENTS[kind] }
  }
  try {
    if (typeof localStorage === 'undefined') return result
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return result
    const parsed = JSON.parse(raw) as Partial<Record<PlaceKind, Partial<PlacementSize>>>
    for (const kind of Object.keys(DEFAULT_PLACEMENTS) as PlaceKind[]) {
      result[kind] = normalizeSize(parsed[kind], DEFAULT_PLACEMENTS[kind])
    }
  } catch {
    // 存储不可用或 JSON 损坏时用默认值
  }
  return result
}

function loadPropPrefs(): Partial<Record<PlaceKind, Partial<SupportProps>>> {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(PROP_STORAGE_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Partial<Record<PlaceKind, Partial<SupportProps>>>
  } catch {
    return {}
  }
}

export function usePlacementPrefs() {
  const prefs = reactive<Record<PlaceKind, PlacementSize>>(loadPrefs())
  const propPrefs = reactive<Partial<Record<PlaceKind, Partial<SupportProps>>>>(loadPropPrefs())

  watch(
    propPrefs,
    (value) => {
      try {
        if (typeof localStorage === 'undefined') return
        localStorage.setItem(PROP_STORAGE_KEY, JSON.stringify(value))
      } catch {
        // 存储不可用时只保留内存
      }
    },
    { deep: true },
  )

  /** 该图元已记住的设备参数（放置时套用）。 */
  function propFor(kind: PlaceKind): Partial<SupportProps> {
    return propPrefs[kind] ?? {}
  }

  function setProp(
    kind: PlaceKind,
    key: keyof SupportProps,
    value: string | number | boolean,
  ): void {
    const bucket = propPrefs[kind] ?? {}
    if (value === '' || value === undefined) {
      delete bucket[key]
    } else {
      ;(bucket as Record<string, unknown>)[key] = value
    }
    propPrefs[kind] = bucket
  }

  function resetProps(tool: ToolMode): void {
    const kind = placeKindOf(tool)
    if (!kind) return
    delete propPrefs[kind]
  }

  watch(
    prefs,
    (value) => {
      try {
        if (typeof localStorage === 'undefined') return
        localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
      } catch {
        // 存储不可用时只保留内存
      }
    },
    { deep: true },
  )

  function placeKindOf(tool: ToolMode): PlaceKind | null {
    return PLACE_KIND_BY_TOOL[tool] ?? null
  }

  function placementFor(tool: ToolMode): PlacementSize | null {
    const kind = placeKindOf(tool)
    return kind ? prefs[kind] : null
  }

  function setField(kind: PlaceKind, field: keyof PlacementSize, value: number): void {
    if (!Number.isFinite(value)) return
    if (field === 'rotation') prefs[kind].rotation = value
    else prefs[kind][field] = Math.max(100, value)
  }

  function reset(tool: ToolMode): void {
    const kind = placeKindOf(tool)
    if (!kind) return
    Object.assign(prefs[kind], DEFAULT_PLACEMENTS[kind])
  }

  return {
    prefs,
    propPrefs,
    placeKindOf,
    placementFor,
    setField,
    propFor,
    setProp,
    reset,
    resetProps,
  }
}
