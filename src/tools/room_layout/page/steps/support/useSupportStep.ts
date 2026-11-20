/**
 * 第 3 步 · 配套设备：清单/铜管读数、铜管绘制、方案重置与随机。
 */
import { computed } from 'vue'
import { equipmentListRows, type EquipmentListRow } from '../../../model/support'
import { supportPlanOf } from '../../../engine/support'
import { makeId } from '../../../model/doc'
import { stepSpec } from '../../../model/steps'
import type { FinishResult } from '../../../model/finish'
import type {
  AcPipeItem,
  LayoutItem,
  PowerFamily,
  SceneAcPipe,
  SupportKind,
} from '../../../model/types'
import type { Point } from '../../../types'
import type { LayoutSession } from '../../session'
import { eventText } from '../../domEvents'

const EMPTY_FINISH: FinishResult = { blockers: [], warnings: [] }

export function useSupportStep(
  session: LayoutSession,
  patchSelected: (mutator: (item: LayoutItem) => void, label: string) => void,
) {
  const {
    doc,
    scene,
    update,
    notify,
    tool,
    selection,
    powerFamily,
    showCabinetsLayer,
    activeLevelId,
    mode,
    generateTo,
  } = session

  const supportEquipment = computed(() =>
    scene.value.equipment.filter(
      (item): item is typeof item & { kind: SupportKind } =>
        item.kind !== 'cabinet' && item.kind !== 'column',
    ),
  )
  const supportFinish = computed(
    () => stepSpec('support').finish?.(doc.value, scene.value) ?? EMPTY_FINISH,
  )
  const exteriorOpenings = computed(() =>
    doc.value.openings.filter((opening) => opening.openingKind === 'feeder-window'),
  )
  const acIndoorUnits = computed(() => scene.value.equipment.filter((item) => item.kind === 'ac'))
  const acOutdoorUnits = computed(() =>
    scene.value.equipment.filter((item) => item.kind === 'ac-outdoor'),
  )
  /**
   * 设备清单只列「当前步骤画布上真的显示」的设备：
   * 第 3 步只显示配套，机柜要等第 4 步才上图，就单独给一行摘要而不进表。
   */
  const equipmentRows = computed<EquipmentListRow[]>(() =>
    equipmentListRows(
      doc.value,
      showCabinetsLayer.value
        ? scene.value.equipment
        : scene.value.equipment.filter((item) => item.kind !== 'cabinet'),
    ),
  )
  const cabinetRowCount = computed(
    () => scene.value.equipment.filter((item) => item.kind === 'cabinet').length,
  )
  const acPipeRows = computed(() =>
    scene.value.acPipes.map((pipe, index) => ({
      no: index + 1,
      label: pipe.label,
      spec: `液管 φ${pipe.liquidDiameter} / 气管 φ${pipe.gasDiameter} / 保温 ${pipe.insulation}mm`,
      lengthM: pipe.length / 1000,
      refrigerantKg: pipe.refrigerantKg,
      from: acIndoorUnits.value.find((item) => item.id === pipe.fromEquipmentId)?.label ?? '—',
      to:
        acOutdoorUnits.value.find((item) => item.id === pipe.toEquipmentId)?.label ??
        (pipe.toOpeningId ? '外墙洞' : '至室外机（自由端）'),
    })),
  )
  const supportPlan = computed(() => supportPlanOf(doc.value))
  const totalEquipmentWeight = computed(() =>
    equipmentRows.value
      .filter((row) => row.mount !== '挂墙' && row.name !== '空调室外机')
      .reduce((sum, row) => sum + row.weightKg, 0),
  )
  const acPipeItems = computed(() =>
    doc.value.items.filter((item): item is AcPipeItem => item.kind === 'ac-pipe'),
  )
  const acPipeTotal = computed(
    () => scene.value.acPipes.reduce((sum, pipe) => sum + pipe.length, 0) / 1000,
  )
  const acPipeRefrigerant = computed(() =>
    scene.value.acPipes.reduce((sum, pipe) => sum + pipe.refrigerantKg, 0),
  )
  function commitAcPipe(points: Point[]): void {
    if (points.length < 2) return
    const rules = doc.value.rules
    const start = points[0]!
    const end = points[points.length - 1]!
    let fromEquipmentId: string | undefined
    let bestDistance = Number.POSITIVE_INFINITY
    for (const item of scene.value.equipment) {
      if (item.kind !== 'ac') continue
      const center = { x: item.rect.x + item.rect.w / 2, y: item.rect.y + item.rect.h / 2 }
      const distance = Math.hypot(center.x - start.x, center.y - start.y)
      if (distance < bestDistance && distance <= 6000) {
        bestDistance = distance
        fromEquipmentId = item.id
      }
    }
    let toEquipmentId: string | undefined
    let bestOutdoor = Number.POSITIVE_INFINITY
    for (const item of scene.value.equipment) {
      if (item.kind !== 'ac-outdoor') continue
      const center = { x: item.rect.x + item.rect.w / 2, y: item.rect.y + item.rect.h / 2 }
      const distance = Math.hypot(center.x - end.x, center.y - end.y)
      if (distance < bestOutdoor && distance <= 4000) {
        bestOutdoor = distance
        toEquipmentId = item.id
      }
    }
    let toOpeningId: string | undefined
    let bestOpening = Number.POSITIVE_INFINITY
    for (const opening of exteriorOpenings.value) {
      const distance = Math.hypot(opening.point.x - end.x, opening.point.y - end.y)
      if (distance < bestOpening && distance <= 3000) {
        bestOpening = distance
        toOpeningId = opening.id
      }
    }
    const index = acPipeItems.value.length + 1
    const item: AcPipeItem = {
      id: makeId('ac-pipe'),
      kind: 'ac-pipe',
      levelId: activeLevelId.value,
      points: points.map((point) => ({ ...point })),
      medium: 'refrigerant',
      liquidDiameter: rules.acPipeLiquid,
      gasDiameter: rules.acPipeGas,
      insulation: 20,
      elevation: rules.acPipeElevation,
      label: `Φ${rules.acPipeLiquid}-${index}`,
      locked: true,
      ...(fromEquipmentId ? { fromEquipmentId } : {}),
      ...(toEquipmentId ? { toEquipmentId } : {}),
      ...(!toEquipmentId && toOpeningId ? { toOpeningId } : {}),
    }
    update((draft) => {
      draft.items.push(item)
    }, '画铜管')
    tool.value = 'select'
    notify('铜管已添加；长度与冷媒追加量已按液/气管成对计入材料表')
  }

  function updateSelectedProp(
    field: 'family' | 'mount' | 'wallHeight' | 'weightKg' | 'capacityKw',
    event: Event,
  ): void {
    const raw = eventText(event)
    patchSelected((item) => {
      if (
        item.kind === 'cabinet' ||
        item.kind === 'row' ||
        item.kind === 'tray' ||
        item.kind === 'ac-pipe'
      )
        return
      if (item.kind === 'column' || item.kind === 'keepout') return
      const props = item.props ?? { mount: 'floor' as const }
      if (field === 'family') {
        if (item.kind !== 'power') return
        props.family = raw as PowerFamily
      } else if (field === 'mount') {
        props.mount = raw === 'wall' ? 'wall' : 'floor'
        if (props.mount === 'wall') props.wallHeight = props.wallHeight ?? 1300
      } else {
        const value = Number(raw)
        if (!Number.isFinite(value)) return
        if (field === 'wallHeight') props.wallHeight = Math.max(0, value)
        if (field === 'weightKg') props.weightKg = Math.max(0, value)
        if (field === 'capacityKw') props.capacityKw = Math.max(0, value)
      }
      item.props = props
    }, '改配套属性')
  }

  type NumericPropKey =
    | 'ratedVoltage'
    | 'ratedCurrentA'
    | 'circuits'
    | 'groups'
    | 'cells'
    | 'capacityAh'
    | 'coolingKw'
    | 'airflowM3h'
    | 'tankLitres'
    | 'heightMm'

  function updateSelectedParam(
    field: NumericPropKey | 'model' | 'refrigerant' | 'remark' | 'fuelType',
    event: Event,
  ): void {
    const raw = eventText(event)
    patchSelected((item) => {
      if (
        item.kind === 'cabinet' ||
        item.kind === 'row' ||
        item.kind === 'tray' ||
        item.kind === 'ac-pipe'
      )
        return
      if (item.kind === 'column' || item.kind === 'keepout') return
      const props = item.props ?? { mount: 'floor' as const }
      if (field === 'model' || field === 'refrigerant' || field === 'remark') {
        if (raw.trim()) props[field] = raw.trim()
        else delete props[field]
      } else if (field === 'fuelType') {
        props.fuelType = raw === 'gas' ? 'gas' : 'diesel'
      } else {
        const value = Number(raw)
        if (!Number.isFinite(value)) return
        props[field] = Math.max(0, value)
      }
      item.props = props
    }, '改设备参数')
  }

  function updatePipeParam(
    field: 'liquidDiameter' | 'gasDiameter' | 'insulation' | 'elevation' | 'fromEquipmentId',
    event: Event,
  ): void {
    const raw = eventText(event)
    update((draft) => {
      const pipe = draft.items.find((item) => item.id === selection.value)
      if (!pipe || pipe.kind !== 'ac-pipe') return
      if (field === 'fromEquipmentId') {
        if (raw) pipe.fromEquipmentId = raw
        else delete pipe.fromEquipmentId
        return
      }
      const value = Number(raw)
      if (!Number.isFinite(value)) return
      if (field === 'insulation' || field === 'elevation') pipe[field] = Math.max(0, value)
      else pipe[field] = Math.max(1, value)
      if (field === 'liquidDiameter') {
        const suffix = pipe.label.split('-').pop() ?? '1'
        pipe.label = `Φ${pipe.liquidDiameter}-${suffix}`
      }
    }, '改铜管参数')
  }

  function pipeEndKey(pipe: SceneAcPipe): string {
    if (pipe.toEquipmentId) return `eq:${pipe.toEquipmentId}`
    if (pipe.toOpeningId) return `op:${pipe.toOpeningId}`
    return ''
  }

  function updatePipeEnd(event: Event): void {
    const raw = eventText(event)
    update((draft) => {
      const pipe = draft.items.find((item) => item.id === selection.value)
      if (!pipe || pipe.kind !== 'ac-pipe') return
      delete pipe.toEquipmentId
      delete pipe.toOpeningId
      if (raw.startsWith('eq:')) pipe.toEquipmentId = raw.slice(3)
      else if (raw.startsWith('op:')) pipe.toOpeningId = raw.slice(3)
    }, '改铜管终点')
  }

  /** 模式类工具（选择/手型/尺子/量角器）任何步骤都可用 */
  function resetSupportStep(): void {
    update((draft) => {
      draft.items = draft.items.filter(
        (item) =>
          item.kind !== 'ac-pipe' &&
          item.kind !== 'power' &&
          item.kind !== 'battery' &&
          item.kind !== 'ac' &&
          item.kind !== 'ac-outdoor' &&
          item.kind !== 'generator' &&
          item.kind !== 'ground-bar',
      )
      draft.goals.powerCount = 4
      draft.goals.distributionCount = 1
      draft.goals.batteryCount = 4
      draft.goals.acCount = 4
      draft.goals.generatorCount = 0
      draft.auto.supportSeed = 20261118
    }, '重置配套设备')
    selection.value = null
    notify('配套设备已重置：手工配套与铜管已清空，目标恢复默认')
  }

  /** 第 3 步：换一个种子 → 一套新的布放方案（电源侧/空调墙/间距都变）。 */
  function randomizeSupport(): void {
    update((draft) => {
      // 手工项会挡住新方案，随机前先清掉本步手工配套与铜管
      draft.items = draft.items.filter(
        (item) =>
          item.kind !== 'ac-pipe' &&
          item.kind !== 'power' &&
          item.kind !== 'battery' &&
          item.kind !== 'ac' &&
          item.kind !== 'ac-outdoor' &&
          item.kind !== 'generator' &&
          item.kind !== 'ground-bar',
      )
      draft.auto.supportSeed = Math.floor(Math.random() * 900_000_000) + 1
      draft.auto.powerSide = 'auto'
      draft.auto.batterySide = 'auto'
    }, '随机配套方案')
    if (mode.value === 'manual') generateTo('support')
    selection.value = null
    const plan = supportPlanOf(doc.value)
    notify(
      `新方案 #${plan.seed}：电源靠${plan.powerSide === 'left' ? '左' : '右'}、空调靠${
        plan.acWall === 'bottom' ? '下' : '上'
      }、起始 ${plan.inset}、柜距 ${plan.gap}`,
    )
  }

  return {
    powerFamily,
    supportEquipment,
    supportFinish,
    exteriorOpenings,
    acIndoorUnits,
    acOutdoorUnits,
    equipmentRows,
    cabinetRowCount,
    acPipeRows,
    supportPlan,
    totalEquipmentWeight,
    acPipeItems,
    acPipeTotal,
    acPipeRefrigerant,
    commitAcPipe,
    updateSelectedProp,
    updateSelectedParam,
    updatePipeParam,
    pipeEndKey,
    updatePipeEnd,
    resetSupportStep,
    randomizeSupport,
  }
}
