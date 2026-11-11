import { computed, nextTick, reactive } from 'vue'
import { describe, expect, it } from 'vitest'
import type { CheckDetail } from '../calcTrace'
import { useCheckConfirmations } from '../useCheckConfirmations'

function detail(overrides: Partial<CheckDetail> & Pick<CheckDetail, 'key' | 'label'>): CheckDetail {
  return {
    keyValue: '—',
    required: '—',
    actual: '—',
    pass: false,
    controlling: false,
    margin: '—',
    formula: '—',
    substitution: '—',
    symbols: [],
    why: '—',
    ...overrides,
  }
}

describe('useCheckConfirmations', () => {
  it('只允许确认建议项，确认后保留原始不通过记录并计入总体结论', () => {
    const resetSource = reactive({ input: 1 })
    const details = computed(() => [
      detail({ key: 'area-index', label: '面积指标', pass: false, confirmable: true }),
    ])
    const state = useCheckConfirmations(() => details.value, resetSource)

    expect(state.effectivePass.value).toBe(false)

    state.toggleConfirm('area-index', true)

    expect(state.confirmedCount.value).toBe(1)
    expect(state.confirmedLabels.value).toEqual(['面积指标'])
    expect(state.effectivePass.value).toBe(true)
    expect(state.confirmedDetails.value[0]?.pass).toBe(false)
    expect(state.confirmedDetails.value[0]?.confirmed).toBe(true)
  })

  it('硬约束即使请求确认也不生效', () => {
    const resetSource = reactive({ input: 1 })
    const details = computed(() => [
      detail({ key: 'capacity', label: '运行冷量', pass: false, confirmable: false }),
    ])
    const state = useCheckConfirmations(() => details.value, resetSource)

    state.toggleConfirm('capacity', true)

    expect(state.confirmedCount.value).toBe(0)
    expect(state.effectivePass.value).toBe(false)
  })

  it('输入变化后清空确认，避免旧豁免带到新方案', async () => {
    const resetSource = reactive({ input: 1 })
    const details = computed(() => [
      detail({ key: 'area-index', label: '面积指标', pass: false, confirmable: true }),
    ])
    const state = useCheckConfirmations(() => details.value, resetSource)

    state.toggleConfirm('area-index', true)
    expect(state.confirmedCount.value).toBe(1)

    resetSource.input = 2
    await nextTick()

    expect(state.confirmedCount.value).toBe(0)
    expect(state.effectivePass.value).toBe(false)
  })
})
