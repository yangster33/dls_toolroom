/**
 * 第 5 步 · 走线架：分层列表、走线读数、净空、单层/多层开关、不接线声明与本步自检。
 *
 * 分层（tier / medium）是逻辑标记，不改 A* 路由；竖井只做二维示意。
 */
import { computed, ref } from 'vue'
import {
  TRAY_KIND_LABELS,
  TRAY_MEDIUM_LABELS,
  floorSurfaceOf,
  trayClearanceOf,
  traySpecOf,
  trayTopClearanceOf,
} from '../../../model/traySpec'
import { stepSpec } from '../../../model/steps'
import type { FinishResult } from '../../../model/finish'
import type { TrayMedium } from '../../../model/types'
import type { LayoutSession } from '../../session'

const EMPTY_FINISH: FinishResult = { blockers: [], warnings: [] }

export interface TrayListItem {
  id: string
  role: 'main' | 'branch'
  roleLabel: string
  tier: number
  medium: TrayMedium
  mediumLabel: string
  kindLabel: string
  elevation: number
  height: number
  lengthM: number
  width: number
  manual: boolean
}

export function useTrayStep(session: LayoutSession) {
  const { doc, scene, skipTrayRows, toggleSkipTrayRow, trayMultiLayer, setTrayMultiLayer } = session
  /** 介质筛选（纯 UI 态，不持久化）：all / power / signal / fiber / mixed */
  const mediumFilter = ref<TrayMedium | 'all'>('all')

  const trayCount = computed(() => scene.value.trays.length)
  const mainCount = computed(() => scene.value.trays.filter((item) => item.role === 'main').length)
  const branchCount = computed(
    () => scene.value.trays.filter((item) => item.role === 'branch').length,
  )
  const totalLengthM = computed(
    () =>
      Math.round(
        scene.value.trays.reduce(
          (sum, tray) =>
            sum +
            tray.points
              .slice(1)
              .reduce(
                (distance, point, index) =>
                  distance +
                  Math.hypot(point.x - tray.points[index]!.x, point.y - tray.points[index]!.y),
                0,
              ),
          0,
        ) / 100,
      ) / 10,
  )

  const currentLevel = computed(
    () =>
      doc.value.levels.find((level) => level.id === doc.value.activeLevelId) ??
      doc.value.levels[0]!,
  )
  const floorSurface = computed(() => floorSurfaceOf(currentLevel.value))

  const trayList = computed<TrayListItem[]>(() =>
    scene.value.trays.map((tray) => {
      const spec = traySpecOf(tray, {
        elevation: doc.value.rules.trayElevation,
        fillRatio: doc.value.rules.trayFillRatio,
      })
      const lengthM =
        Math.round(
          tray.points
            .slice(1)
            .reduce(
              (sum, point, index) =>
                sum + Math.hypot(point.x - tray.points[index]!.x, point.y - tray.points[index]!.y),
              0,
            ) / 100,
        ) / 10
      return {
        id: tray.id,
        role: tray.role,
        roleLabel: tray.role === 'main' ? '主干' : '分支',
        tier: spec.tier,
        medium: spec.medium,
        mediumLabel: TRAY_MEDIUM_LABELS[spec.medium],
        kindLabel: TRAY_KIND_LABELS[spec.kind],
        elevation: spec.elevation,
        height: spec.height,
        lengthM,
        width: tray.width,
        manual: tray.origin === 'manual',
      }
    }),
  )

  /** 当前显示层：单层模式看所有 tray；多层模式看 tier === currentTier。 */
  const currentTier = computed(() => (trayMultiLayer.value ? 1 : 0))
  const visibleTrays = computed(() => {
    let list = trayList.value
    if (trayMultiLayer.value) list = list.filter((item) => item.tier === currentTier.value)
    if (mediumFilter.value !== 'all')
      list = list.filter((item) => item.medium === mediumFilter.value)
    return list
  })

  /** 最不利净空（所有 tray 的最小净空）。 */
  const minClearance = computed(() => {
    if (scene.value.trays.length === 0) return null
    return Math.min(
      ...scene.value.trays.map((tray) =>
        trayClearanceOf(currentLevel.value, {
          ...tray,
          elevation: tray.elevation ?? doc.value.rules.trayElevation,
        }),
      ),
    )
  })

  /** 最不利顶部净距（含 tier 抬升）。 */
  const minTopClearance = computed(() => {
    if (scene.value.trays.length === 0) return null
    return Math.min(
      ...scene.value.trays.map((tray) =>
        trayTopClearanceOf(currentLevel.value, tray, doc.value.rules.trayTierGap),
      ),
    )
  })

  /** 宽度是否统一（同机房宜统一规格，规范对齐补丁）。 */
  const mixedWidths = computed(() => new Set(trayList.value.map((item) => item.width)).size > 1)

  const rowSkipState = computed(() =>
    scene.value.rows.map((row) => ({
      id: row.id,
      label: row.label,
      skip: skipTrayRows.value.includes(row.id),
    })),
  )

  const trayFinish = computed<FinishResult>(
    () =>
      stepSpec('trays').finish?.(doc.value, scene.value, new Set(skipTrayRows.value)) ??
      EMPTY_FINISH,
  )

  function toggleTier(): void {
    setTrayMultiLayer(!trayMultiLayer.value)
  }

  return {
    mediumFilter,
    trayCount,
    mainCount,
    branchCount,
    totalLengthM,
    currentLevel,
    floorSurface,
    trayList,
    visibleTrays,
    currentTier,
    trayMultiLayer,
    toggleTier,
    minClearance,
    minTopClearance,
    clearanceMin: computed(() => doc.value.rules.trayClearanceMin),
    topClearanceMin: computed(() => doc.value.rules.trayTopClearanceMin),
    mixedWidths,
    rowSkipState,
    toggleSkipTrayRow,
    trayFinish,
    mediumLabels: TRAY_MEDIUM_LABELS,
    kindLabels: TRAY_KIND_LABELS,
  }
}
