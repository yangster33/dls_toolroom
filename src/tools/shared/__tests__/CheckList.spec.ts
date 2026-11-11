import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import CheckList from '../components/CheckList.vue'
import type { CheckDetail } from '../calcTrace'

Element.prototype.scrollIntoView = vi.fn()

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

describe('CheckList · 人工确认', () => {
  it('只对不通过的建议项显示确认框，并在勾选时抛出事件', async () => {
    const wrapper = mount(CheckList, {
      props: {
        details: [
          detail({ key: 'area-index', label: '面积指标', pass: false, confirmable: true }),
          detail({ key: 'capacity', label: '运行冷量', pass: false }),
          detail({ key: 'sensible', label: '显冷量', pass: true, confirmable: true }),
        ],
      },
    })

    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    expect(checkboxes).toHaveLength(1)

    await checkboxes[0]!.setValue(true)
    expect(wrapper.emitted('toggle-confirm')?.[0]).toEqual(['area-index', true])
  })

  it('已确认项显示“人工确认”并保留原始不通过卡片', () => {
    const wrapper = mount(CheckList, {
      props: {
        details: [
          detail({
            key: 'area-index',
            label: '面积指标',
            pass: false,
            confirmable: true,
            confirmed: true,
          }),
        ],
      },
    })

    expect(wrapper.text()).toContain('人工确认')
    expect(wrapper.text()).toContain('已人工确认')
    expect(wrapper.find('.check-item').classes()).toContain('is-confirmed')
  })

  it('openCheck 展开校核面板并打开指定卡片', async () => {
    const wrapper = mount(CheckList, {
      props: {
        details: [detail({ key: 'area-index', label: '面积指标', pass: false })],
      },
      attachTo: document.body,
    })

    const root = wrapper.element as HTMLDetailsElement
    root.open = false
    ;(wrapper.vm as unknown as { openCheck: (key: string) => void }).openCheck('area-index')
    await nextTick()

    expect(root.open).toBe(true)
    expect(wrapper.find('#check-area-index').attributes('open')).toBeDefined()
    wrapper.unmount()
  })
})
