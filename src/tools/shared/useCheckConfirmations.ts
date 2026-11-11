/**
 * 校核项的“人工确认通过”状态。
 *
 * 只对标记了 `confirmable` 的建议/经验类校核生效；硬约束（载流量、容量、
 * 断路器、柜位等）不允许覆盖。确认不会改写原始 `pass`，只在展示层增加
 * `confirmed` 并参与总体结论，报告中仍保留“原不通过”的证据。
 *
 * 任何输入变化都会清空确认，避免上一组参数的豁免被带到新方案。
 */

import { computed, ref, watch, type ComputedRef } from 'vue'
import type { CheckDetail } from './calcTrace'

export interface CheckConfirmationState {
  confirmedDetails: ComputedRef<CheckDetail[]>
  effectivePass: ComputedRef<boolean>
  confirmedCount: ComputedRef<number>
  confirmedLabels: ComputedRef<string[]>
  toggleConfirm: (key: string, confirmed: boolean) => void
  resetConfirmations: () => void
}

export function useCheckConfirmations(
  getDetails: () => readonly CheckDetail[],
  resetSource: object,
): CheckConfirmationState {
  const confirmedKeys = ref<ReadonlySet<string>>(new Set())

  watch(
    () => resetSource,
    () => {
      if (confirmedKeys.value.size) confirmedKeys.value = new Set()
    },
    { deep: true },
  )

  function resetConfirmations() {
    if (confirmedKeys.value.size) confirmedKeys.value = new Set()
  }

  const confirmedDetails = computed<CheckDetail[]>(() =>
    getDetails().map((detail) =>
      detail.confirmable && !detail.pass && confirmedKeys.value.has(detail.key)
        ? { ...detail, confirmed: true }
        : detail,
    ),
  )

  const effectivePass = computed(() =>
    confirmedDetails.value.every((detail) => detail.pass || detail.confirmed === true),
  )

  const confirmedCount = computed(
    () => confirmedDetails.value.filter((detail) => detail.confirmed === true).length,
  )

  const confirmedLabels = computed(() =>
    confirmedDetails.value
      .filter((detail) => detail.confirmed === true)
      .map((detail) => detail.label),
  )

  function toggleConfirm(key: string, confirmed: boolean) {
    const detail = getDetails().find((candidate) => candidate.key === key)
    if (!detail?.confirmable || detail.pass) return

    const next = new Set(confirmedKeys.value)
    if (confirmed) next.add(key)
    else next.delete(key)
    confirmedKeys.value = next
  }

  return {
    confirmedDetails,
    effectivePass,
    confirmedCount,
    confirmedLabels,
    toggleConfirm,
    resetConfirmations,
  }
}
