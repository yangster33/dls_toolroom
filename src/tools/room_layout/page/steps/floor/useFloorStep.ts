/**
 * 第 2 步 · 静电地板：派生读数、铺装模式、算料参数与不铺区/铺板区编辑。
 */
import { computed, ref } from 'vue'
import { floorOf, floorLabel, nextFloorAreaLabel } from '../../../model/floor'
import { makeId } from '../../../model/doc'
import { stepSpec } from '../../../model/steps'
import type { FinishResult } from '../../../model/finish'
import type {
  FloorArea,
  FloorAreaKind,
  FloorLoadClass,
  FloorPanelSpec,
  LayoutDoc,
} from '../../../model/types'
import type { Point } from '../../../types'
import type { LayoutSession } from '../../session'
import { eventNumber, eventText } from '../../domEvents'

const EMPTY_FINISH: FinishResult = { blockers: [], warnings: [] }

export function useFloorStep(session: LayoutSession) {
  const { doc, scene, activeLevel, activeStep, update, notify, tool } = session

  const activeFloor = computed(() => floorOf(activeLevel.value))
  const floorKind = computed(() => activeFloor.value.kind)
  const floorHeight = computed(() => (floorKind.value === 'none' ? 0 : activeFloor.value.height))
  const floorClearHeight = computed(() => Math.max(0, activeLevel.value.height - floorHeight.value))
  const floorPanelKey = computed(
    () => `${activeFloor.value.panel.w}x${activeFloor.value.panel.d}x${activeFloor.value.panel.t}`,
  )
  const floorAreas = computed<FloorArea[]>(() => activeFloor.value.areas)
  const floorBom = computed(() => scene.value.floor?.bom ?? null)
  const floorFinish = computed(() => stepSpec('floor').finish?.(doc.value) ?? EMPTY_FINISH)
  /** 地板图例：只在第 2 步及以后出现（跳过地板时不出现） */
  const showFloorLegend = computed(() => {
    if (activeStep.value === 'room') return false
    const floor = scene.value.floor
    return Boolean(floor && floor.kind !== 'none')
  })
  const floorCutKind = ref<FloorAreaKind>('none')
  const floorSummary = computed(() => {
    if (floorKind.value === 'none') return `${activeLevel.value.name}：不铺地板（已跳过第 2 步）。`
    const area = floorBom.value ? (floorBom.value.areaMm2 / 1e6).toFixed(1) : '0.0'
    const elevation = activeLevel.value.elevation + floorHeight.value
    return `${activeLevel.value.name}：${floorLabel(activeLevel.value)} · 有效面积 ${area} m² · 地板面标高 ${elevation} mm`
  })
  function floorOfActive(draft: LayoutDoc) {
    const level = draft.levels.find((item) => item.id === draft.activeLevelId)
    if (!level) return null
    if (!level.floor) level.floor = floorOf(level)
    return level.floor
  }

  function setFloorKind(kind: 'raised' | 'none'): void {
    update(
      (draft) => {
        const floor = floorOfActive(draft)
        if (!floor) return
        floor.kind = kind
        if (kind === 'raised' && floor.mode !== 'manual') floor.mode = 'full'
      },
      kind === 'none' ? '跳过静电地板' : '铺静电地板',
    )
    notify(kind === 'none' ? '已跳过本步：不铺地板，标高按楼面计算' : '已恢复铺地板')
  }

  function setFloorMode(mode: 'full' | 'manual'): void {
    update(
      (draft) => {
        const floor = floorOfActive(draft)
        if (!floor) return
        floor.kind = 'raised'
        floor.mode = mode
      },
      mode === 'manual' ? '切到手工铺板区' : '切到默认全铺',
    )
    notify(
      mode === 'manual' ? '手工铺板区：用「画铺板区」画范围，超出墙外会自动裁掉' : '已切回默认全铺',
    )
  }

  function onFloorNumber(field: 'height', event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.height = Math.max(0, Math.round(value / 10) * 10)
    }, '改地板高度')
  }

  function onFloorPanel(event: Event): void {
    const raw = eventText(event)
    const [w, d, t] = raw.split('x').map((piece) => Number(piece))
    if (!w || !d) return
    update((draft) => {
      const floor = floorOfActive(draft)
      if (!floor) return
      floor.panel = {
        ...floor.panel,
        w: Math.max(100, w),
        d: Math.max(100, d),
        t: Math.max(1, t || floor.panel.t),
      } satisfies FloorPanelSpec
    }, '改板块规格')
  }

  function onFloorLoadClass(event: Event): void {
    const value = eventText(event) as FloorLoadClass
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.loadClass = value
    }, '改承载等级')
  }

  function onFloorLoss(event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.lossRate = Math.min(0.5, Math.max(0, Math.round(value) / 100))
    }, '改损耗率')
  }

  function onFloorVent(event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.ventRatio = Math.min(1, Math.max(0, Math.round(value) / 100))
    }, '改通风率')
  }

  function commitFloorCut(points: Point[]): void {
    if (points.length < 3) return
    update((draft) => {
      const floor = floorOfActive(draft)
      if (!floor) return
      floor.areas = [
        ...floor.areas,
        {
          id: makeId('floor-area'),
          kind: floorCutKind.value,
          ring: points.map((point) => ({ ...point })),
          label: nextFloorAreaLabel(floor.areas),
        },
      ]
    }, '画不铺区')
    tool.value = 'select'
    notify('已挖掉一块不铺区，材料表已重算')
  }

  function removeFloorArea(id: string): void {
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.areas = floor.areas.filter((area) => area.id !== id)
    }, '删不铺区')
  }

  function commitFloorArea(points: Point[]): void {
    if (points.length < 3) return
    let switched = false
    update((draft) => {
      const floor = floorOfActive(draft)
      if (!floor) return
      if (floor.mode !== 'manual') {
        floor.mode = 'manual'
        switched = true
      }
      floor.patches = [...floor.patches, points.map((point) => ({ ...point }))]
    }, '画铺板区')
    tool.value = 'select'
    notify(
      switched
        ? '已切到手工铺板区并加上这一片；再画会自动合并，墙外部分自动裁掉'
        : '铺板区已加上；多个面自动合并，墙外部分自动裁掉',
    )
  }
  function removeFloorPatch(index: number): void {
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.patches = floor.patches.filter((_, position) => position !== index)
    }, '删铺板区')
  }

  function clearFloorPatches(): void {
    if (activeFloor.value.patches.length === 0) return
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.patches = []
    }, '清空铺板区')
    notify('铺板区已清空')
  }

  function clearFloorAreas(): void {
    if (floorAreas.value.length === 0) return
    update((draft) => {
      const floor = floorOfActive(draft)
      if (floor) floor.areas = []
    }, '清空不铺区')
    notify('不铺区已清空，恢复全铺')
  }

  return {
    activeFloor,
    floorKind,
    floorHeight,
    floorClearHeight,
    floorPanelKey,
    floorAreas,
    floorBom,
    floorFinish,
    showFloorLegend,
    floorCutKind,
    floorSummary,
    setFloorKind,
    setFloorMode,
    onFloorNumber,
    onFloorPanel,
    onFloorLoadClass,
    onFloorLoss,
    onFloorVent,
    commitFloorCut,
    removeFloorArea,
    commitFloorArea,
    removeFloorPatch,
    clearFloorPatches,
    clearFloorAreas,
  }
}
