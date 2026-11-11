import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, provide } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import TraceLocatorButton from '../components/TraceLocatorButton.vue'
import { TRACE_NAVIGATION_KEY, type TraceNavigation } from '../useTraceNavigation'

function host(navigation: TraceNavigation) {
  return defineComponent({
    setup() {
      provide(TRACE_NAVIGATION_KEY, navigation)
      return () => h(TraceLocatorButton, { symbol: 'K' })
    },
  })
}

describe('TraceLocatorButton', () => {
  it('无目标时不渲染按钮', () => {
    const navigation: TraceNavigation = {
      targetsFor: () => [],
      locateTarget: vi.fn(),
      locateInput: vi.fn(),
      previewSymbol: vi.fn(),
      clearPreview: vi.fn(),
    }
    const wrapper = mount(host(navigation))
    expect(wrapper.find('button.trace-locator-btn').exists()).toBe(false)
  })

  it('打开菜单并选择目标时回调 locateTarget', async () => {
    const locateTarget = vi.fn()
    const navigation: TraceNavigation = {
      targetsFor: () => [
        { type: 'step', key: 'capacity', label: '计算书 ⑤ 所需容量', status: 'fail' },
      ],
      locateTarget,
      locateInput: vi.fn(),
      previewSymbol: vi.fn(),
      clearPreview: vi.fn(),
    }
    const wrapper = mount(host(navigation), { attachTo: document.body })

    await wrapper.get('button.trace-locator-btn').trigger('click')
    await nextTick()

    expect(document.body.querySelector('.trace-locator-menu')).not.toBeNull()
    const item = document.body.querySelector<HTMLButtonElement>('.trace-locator-item')
    item?.click()
    await nextTick()

    expect(locateTarget).toHaveBeenCalledWith({
      type: 'step',
      key: 'capacity',
      label: '计算书 ⑤ 所需容量',
      status: 'fail',
    })
    wrapper.unmount()
  })
})
