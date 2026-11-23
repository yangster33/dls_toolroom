/**
 * 第 4 步 · 机柜：行带摘要、机柜清单（按行带分组 + 搜索 + 上限）、属性编辑、
 * 列头柜自动归属、整排选中、跳过态与本步自检。
 */
import { computed, ref } from 'vue'
import {
  CABINET_FACING_LABELS,
  CABINET_TYPE_LABELS,
  cabinetSpecOf,
  clampUHeight,
  facingParallelToRow,
} from '../../../model/cabinetSpec'
import { bindCabinetsToColumnHeads, columnHeadsOf } from '../../../model/cabinetBinding'
import { stepSpec } from '../../../model/steps'
import type { CabinetFacing, CabinetType, LayoutItem } from '../../../model/types'
import type { FinishResult } from '../../../model/finish'
import type { LayoutSession } from '../../session'
import { eventNumber, eventText } from '../../domEvents'

const EMPTY_FINISH: FinishResult = { blockers: [], warnings: [] }

/** 机柜清单一次最多渲染多少行；剩下的用搜索缩小范围。 */
export const CABINET_LIST_LIMIT = 200

/** 跳过态下不再提的两条提醒：用户已声明本机房无机柜，目标与空机房都不再是问题。 */
const SKIP_WARNING_IDS = new Set(['cab-none', 'cab-below-target'])

const UNASSIGNED_ROW = '__unassigned__'

export interface CabinetRowSummary {
  id: string
  label: string
  depth: number
  angle: number
  slots: number
  used: number
}

export interface CabinetListRow {
  id: string
  label: string
  typeLabel: string
  uHeight: number
  facingLabel: string
  rowLabel: string
  size: string
  manual: boolean
  columnHeadLabel: string
}

export interface CabinetGroup {
  key: string
  label: string
  items: CabinetListRow[]
  /** 未归行那一组不能整排选中 */
  selectable: boolean
}

export function useCabinetStep(
  session: LayoutSession,
  patchSelected: (mutator: (item: LayoutItem) => void, label: string) => void,
) {
  const { doc, scene, selection, noCabinets, setNoCabinets, update, notify } = session
  const search = ref('')

  const cabinets = computed(() => scene.value.equipment.filter((item) => item.kind === 'cabinet'))
  const target = computed(() => scene.value.metrics.targetCabinets)
  const rowLabels = computed(
    () => new Map(scene.value.rows.map((row) => [row.id, { label: row.label, angle: row.angle }])),
  )

  const rowSummaries = computed<CabinetRowSummary[]>(() =>
    scene.value.rows.map((row) => ({
      id: row.id,
      label: row.label,
      depth: row.depth,
      angle: row.angle,
      slots: row.slots.length,
      used: row.slots.filter((slot) => slot.state !== 'free').length,
    })),
  )

  const columnHeads = computed(() => columnHeadsOf(scene.value.equipment))
  const columnHeadOptions = computed(() =>
    columnHeads.value.map((head) => ({ id: head.id, label: head.label })),
  )
  const columnHeadLabelOf = (id: string | undefined): string => {
    if (!id) return '未归属'
    return columnHeads.value.find((head) => head.id === id)?.label ?? '列头柜已删除'
  }

  const allCabinets = computed<CabinetListRow[]>(() =>
    cabinets.value.map((item) => {
      const spec = cabinetSpecOf(item)
      return {
        id: item.id,
        label: item.label,
        typeLabel: CABINET_TYPE_LABELS[spec.cabinetType],
        uHeight: spec.uHeight,
        facingLabel: CABINET_FACING_LABELS[spec.facing],
        rowLabel: item.rowId ? (rowLabels.value.get(item.rowId)?.label ?? '行带已失效') : '未归行',
        size: `${Math.round(item.rect.w)}×${Math.round(item.rect.h)}`,
        manual: item.origin === 'manual',
        columnHeadLabel: columnHeadLabelOf(spec.servedByColumnHeadId),
      }
    }),
  )

  const matchedCabinets = computed(() => {
    const keyword = search.value.trim().toLowerCase()
    if (!keyword) return allCabinets.value
    return allCabinets.value.filter(
      (row) =>
        row.label.toLowerCase().includes(keyword) ||
        row.typeLabel.includes(keyword) ||
        row.rowLabel.toLowerCase().includes(keyword) ||
        row.columnHeadLabel.includes(keyword),
    )
  })

  /** 先按行带分组（行带顺序 = 场景顺序），未归行的排最后。 */
  const cabinetGroups = computed<CabinetGroup[]>(() => {
    const groups: CabinetGroup[] = []
    const byKey = new Map<string, CabinetGroup>()
    for (const row of rowSummaries.value) {
      const group: CabinetGroup = { key: row.id, label: row.label, items: [], selectable: true }
      byKey.set(row.id, group)
      groups.push(group)
    }
    const unassigned: CabinetGroup = {
      key: UNASSIGNED_ROW,
      label: '未归行',
      items: [],
      selectable: false,
    }
    for (const item of matchedCabinets.value) {
      const key = scene.value.equipment.find((eq) => eq.id === item.id)?.rowId
      const group = (key && byKey.get(key)) || unassigned
      group.items.push(item)
    }
    return [...groups, unassigned].filter((group) => group.items.length > 0)
  })

  /** 截断按总条数算，避免「每组各自 200」。 */
  const shownTotal = computed(() => Math.min(CABINET_LIST_LIMIT, matchedCabinets.value.length))
  const truncated = computed(() => matchedCabinets.value.length > CABINET_LIST_LIMIT)
  const visibleGroups = computed<CabinetGroup[]>(() => {
    let budget = CABINET_LIST_LIMIT
    const result: CabinetGroup[] = []
    for (const group of cabinetGroups.value) {
      if (budget <= 0) break
      const items = group.items.slice(0, budget)
      budget -= items.length
      if (items.length > 0) result.push({ ...group, items })
    }
    return result
  })

  const selectedCabinet = computed(() => cabinets.value.find((item) => item.id === selection.value))
  const selectedSpec = computed(() =>
    selectedCabinet.value ? cabinetSpecOf(selectedCabinet.value) : null,
  )
  /** 朝向与行带平行 → 面板给一条提示（只提示，不改数据）。 */
  const selectedFacingWarning = computed(() => {
    const cabinet = selectedCabinet.value
    const spec = selectedSpec.value
    if (!cabinet || !spec) return false
    const row = cabinet.rowId ? rowLabels.value.get(cabinet.rowId) : undefined
    if (!row) return false
    return facingParallelToRow(spec.facingAngle, row.angle)
  })

  function patchCabinetProps(
    patch: { cabinetType?: CabinetType; uHeight?: number; facing?: CabinetFacing },
    label: string,
  ): void {
    patchSelected((item) => {
      if (item.kind !== 'cabinet') return
      item.cabinetProps = { ...item.cabinetProps, ...patch }
    }, label)
  }

  function setCabinetType(event: Event): void {
    patchCabinetProps({ cabinetType: eventText(event) as CabinetType }, '改机柜柜型')
  }

  function setCabinetUHeight(event: Event): void {
    patchCabinetProps({ uHeight: clampUHeight(eventNumber(event)) }, '改机柜 U 高')
  }

  function setCabinetFacing(event: Event): void {
    patchCabinetProps({ facing: eventText(event) as CabinetFacing }, '改机柜朝向')
  }

  function setCabinetColumnHead(event: Event): void {
    const id = eventText(event)
    patchSelected((item) => {
      if (item.kind !== 'cabinet') return
      const next = { ...item.cabinetProps }
      if (id) next.servedByColumnHeadId = id
      else delete next.servedByColumnHeadId
      item.cabinetProps = next
    }, '改所属列头柜')
  }

  /** 一级归属：只补「没填」的机柜；一次提交，可一步撤销。自动柜不在文档里，需先固化。 */
  function autoBindColumnHeads(): void {
    let changed = 0
    update((draft) => {
      changed = bindCabinetsToColumnHeads(draft)
    }, '自动归属列头柜')
    if (changed > 0) {
      notify(`已为 ${changed} 台机柜归属列头柜`)
      return
    }
    const autoCount = cabinets.value.filter((item) => item.origin === 'auto').length
    notify(
      autoCount > 0
        ? '自动柜不写进文档：先「固化本步」，再自动归属列头柜'
        : '没有需要归属的机柜（或还没有列头柜）',
    )
  }

  /** 整排选中由 `api.selection.onSelectRow` 统一处理，这里不再重复实现。 */

  const cabinetFinish = computed<FinishResult>(() => {
    const raw = stepSpec('cabinets').finish?.(doc.value, scene.value) ?? EMPTY_FINISH
    if (!noCabinets.value) return raw
    return {
      blockers: raw.blockers,
      warnings: raw.warnings.filter((item) => !SKIP_WARNING_IDS.has(item.id)),
    }
  })

  function toggleNoCabinets(): void {
    setNoCabinets(!noCabinets.value)
  }

  return {
    search,
    cabinetCount: computed(() => cabinets.value.length),
    target,
    rowSummaries,
    cabinetGroups: visibleGroups,
    shownTotal,
    truncated,
    listLimit: CABINET_LIST_LIMIT,
    columnHeadOptions,
    selectedCabinet,
    selectedSpec,
    selectedFacingWarning,
    setCabinetType,
    setCabinetUHeight,
    setCabinetFacing,
    setCabinetColumnHead,
    autoBindColumnHeads,
    cabinetFinish,
    noCabinets,
    toggleNoCabinets,
    typeOptions: Object.entries(CABINET_TYPE_LABELS) as Array<[CabinetType, string]>,
    facingOptions: Object.entries(CABINET_FACING_LABELS) as Array<[CabinetFacing, string]>,
  }
}
