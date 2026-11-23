/**
 * 第 4 步 · 机柜：行带摘要、机柜清单（搜索 + 上限）、目标读数、跳过态与本步自检。
 *
 * 派生只读；写操作仍走 `page/composables`（生成/固化/清空）与 `useLayoutItemCommands`（属性）。
 */
import { computed, ref } from 'vue'
import {
  CABINET_FACING_LABELS,
  CABINET_TYPE_LABELS,
  cabinetSpecOf,
} from '../../../model/cabinetSpec'
import { stepSpec } from '../../../model/steps'
import type { FinishResult } from '../../../model/finish'
import type { LayoutSession } from '../../session'

const EMPTY_FINISH: FinishResult = { blockers: [], warnings: [] }

/** 机柜清单一次最多渲染多少行；剩下的用搜索缩小范围。 */
export const CABINET_LIST_LIMIT = 200

/** 跳过态下不再提的两条提醒：用户已声明本机房无机柜，目标与空机房都不再是问题。 */
const SKIP_WARNING_IDS = new Set(['cab-none', 'cab-below-target'])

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
}

export function useCabinetStep(session: LayoutSession) {
  const { doc, scene, noCabinets, setNoCabinets } = session
  const search = ref('')

  const cabinets = computed(() => scene.value.equipment.filter((item) => item.kind === 'cabinet'))
  const target = computed(() => scene.value.metrics.targetCabinets)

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

  const allCabinets = computed<CabinetListRow[]>(() => {
    const rowLabels = new Map(scene.value.rows.map((row) => [row.id, row.label]))
    return cabinets.value.map((item) => {
      const spec = cabinetSpecOf(item)
      return {
        id: item.id,
        label: item.label,
        typeLabel: CABINET_TYPE_LABELS[spec.cabinetType],
        uHeight: spec.uHeight,
        facingLabel: CABINET_FACING_LABELS[spec.facing],
        rowLabel: item.rowId ? (rowLabels.get(item.rowId) ?? '行带已失效') : '未归行',
        size: `${Math.round(item.rect.w)}×${Math.round(item.rect.h)}`,
        manual: item.origin === 'manual',
      }
    })
  })

  const filteredCabinets = computed(() => {
    const keyword = search.value.trim().toLowerCase()
    if (!keyword) return allCabinets.value
    return allCabinets.value.filter(
      (row) =>
        row.label.toLowerCase().includes(keyword) ||
        row.typeLabel.includes(keyword) ||
        row.rowLabel.toLowerCase().includes(keyword),
    )
  })

  const shownCabinets = computed(() => filteredCabinets.value.slice(0, CABINET_LIST_LIMIT))
  const hiddenCabinets = computed(() =>
    Math.max(0, filteredCabinets.value.length - CABINET_LIST_LIMIT),
  )

  /** 本步自检：跳过态下把「空机房 / 目标未达」两条收起来，其余照旧。 */
  const cabinetFinish = computed<FinishResult>(() => {
    const raw = stepSpec('cabinets').finish?.(doc.value, scene.value) ?? EMPTY_FINISH
    if (!noCabinets.value) return raw
    return {
      blockers: raw.blockers,
      warnings: raw.warnings.filter((item) => !SKIP_WARNING_IDS.has(item.id)),
    }
  })

  /** 机柜清单在搜索后仍然很大时，给一条提示（不静默截断）。 */
  const truncated = computed(() => hiddenCabinets.value > 0)

  function toggleNoCabinets(): void {
    setNoCabinets(!noCabinets.value)
  }

  return {
    search,
    cabinets,
    cabinetCount: computed(() => cabinets.value.length),
    target,
    rowSummaries,
    allCabinets,
    shownCabinets,
    truncated,
    hiddenCabinets,
    cabinetFinish,
    noCabinets,
    toggleNoCabinets,
    listLimit: CABINET_LIST_LIMIT,
  }
}
