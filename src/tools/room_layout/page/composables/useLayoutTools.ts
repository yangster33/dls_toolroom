/**
 * 工具层：当前步骤可用工具、房间操作分组、放置参数与配套字段。
 */
import { computed } from 'vue'
import { actionToolsFor, toolSpecOf } from '../../ui/toolSpecs'
import { PLACE_KIND_LABELS, type PlaceKind, type PlacementSize } from '../../ui/usePlacementPrefs'
import { stepSpec } from '../../model/steps'
import { supportDefault, supportParamFields } from '../../model/support'
import type { MountKind, SupportKind, ToolMode } from '../../model/types'
import type { LayoutSession } from '../session'

export function useLayoutTools(session: LayoutSession) {
  const { doc, allSteps, activeStep, tool, placement, powerFamily } = session
  const { placeKindOf, placementFor } = placement

  /** 模式类工具（选择/手型/尺子/量角器）任何步骤都可用 */
  const MODE_TOOL_KEYS: ToolMode[] = ['select', 'format-brush', 'pan', 'measure', 'measure-angle']
  const allowedTools = computed<ToolMode[] | undefined>(() => {
    // 开发预览保持“全部工具”的旧行为，正式入口按当前步骤过滤。
    if (allSteps) return undefined
    const base = stepSpec(activeStep.value).tools
    return [...MODE_TOOL_KEYS, ...base.filter((key) => !MODE_TOOL_KEYS.includes(key))]
  })
  const roomActionTools = computed(() => actionToolsFor(stepSpec('room').tools))

  /** 房间操作按 toolSpecs 的 group 归类，避免十来颗按钮平铺成一片 */
  const ACTION_GROUP_LABELS: Record<string, string> = {
    room: '轮廓 / 辅助',
    structure: '构件',
    opening: '门窗',
  }
  const roomActionGroups = computed(() => {
    const groups: Array<{ key: string; label: string; tools: typeof roomActionTools.value }> = []
    for (const spec of roomActionTools.value) {
      const key = spec.group
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.tools.push(spec)
      else groups.push({ key, label: ACTION_GROUP_LABELS[key] ?? key, tools: [spec] })
    }
    return groups
  })
  const activeToolLabel = computed(() => toolSpecOf(tool.value).label)
  const activeToolHint = computed(() => toolSpecOf(tool.value).hint)
  const activePlaceKind = computed<PlaceKind | null>(() => placeKindOf(tool.value))
  const activePlacement = computed<PlacementSize | null>(() => placementFor(tool.value))
  const placeKindLabel = computed(() =>
    activePlaceKind.value ? PLACE_KIND_LABELS[activePlaceKind.value] : '',
  )
  const SUPPORT_PLACE_KINDS = [
    'power',
    'battery',
    'ac',
    'ac-outdoor',
    'generator',
    'ground-bar',
  ] as const
  const activeSupportKind = computed<SupportKind | null>(() =>
    activePlaceKind.value &&
    (SUPPORT_PLACE_KINDS as readonly string[]).includes(activePlaceKind.value)
      ? (activePlaceKind.value as SupportKind)
      : null,
  )
  const activeSupportMount = computed<MountKind>(() => {
    const kind = activeSupportKind.value
    if (!kind || !activePlaceKind.value) return 'floor'
    const remembered = placement.propFor(activePlaceKind.value).mount
    if (remembered === 'wall' || remembered === 'floor') return remembered
    return supportDefault(kind, kind === 'power' ? powerFamily.value : undefined, doc.value).mount
  })
  const activeSupportFields = computed(() => {
    const kind = activeSupportKind.value
    if (!kind) return []
    return supportParamFields(kind, activeSupportMount.value)
  })
  const isOpeningPlaceKind = computed(
    () =>
      activePlaceKind.value === 'door' ||
      activePlaceKind.value === 'window' ||
      activePlaceKind.value === 'feeder-window',
  )

  return {
    MODE_TOOL_KEYS,
    allowedTools,
    roomActionTools,
    roomActionGroups,
    activeToolLabel,
    activeToolHint,
    activePlaceKind,
    activePlacement,
    placeKindLabel,
    activeSupportKind,
    activeSupportMount,
    activeSupportFields,
    isOpeningPlaceKind,
  }
}
