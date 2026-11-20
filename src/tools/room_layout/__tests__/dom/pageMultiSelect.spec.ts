import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import RoomLayoutPage from '../../RoomLayoutPage.vue'
import RoomCanvas from '../../canvas/RoomCanvas.vue'
import { createDefaultDoc } from '../../model/doc'
import type { EquipmentItem, LayoutDoc } from '../../model/types'

const store = new Map<string, string>()

beforeAll(() => {
  // jsdom 在 about:blank 下没有 localStorage：给一个内存实现（页面只用到最小 API）
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, String(value))
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
      clear: () => store.clear(),
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size
      },
    },
  })
  const proto = SVGElement.prototype as unknown as Record<string, unknown>
  proto.setPointerCapture = () => {}
  proto.releasePointerCapture = () => {}
  proto.hasPointerCapture = () => false
  ;(SVGSVGElement.prototype as unknown as Record<string, unknown>).getCTM = () => null
  ;(SVGSVGElement.prototype as unknown as Record<string, unknown>).getScreenCTM = () => null
  if (typeof globalThis.ResizeObserver === 'undefined') {
    ;(globalThis as unknown as Record<string, unknown>).ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
  }
})

function power(id: string, x: number): EquipmentItem {
  return {
    id,
    kind: 'power',
    rect: { x, y: 1000, w: 800, h: 600 },
    label: id,
    rotation: 0,
    locked: true,
    props: { mount: 'floor', family: 'rectifier' },
  }
}

function seedDoc(): LayoutDoc {
  const doc = createDefaultDoc()
  doc.items = [power('P1', 1000), power('P2', 3000)]
  return doc
}

beforeEach(() => {
  store.clear()
  localStorage.setItem('dls.room_layout.doc.v3', JSON.stringify(seedDoc()))
  localStorage.setItem('dls.room_layout.step.v1', 'support')
})

describe('页面 · 多选面板', () => {
  it('画布发 select / toggle-select 后，右栏出现多选卡与批量动作', async () => {
    const wrapper = mount(RoomLayoutPage, { attachTo: document.body })
    const canvas = wrapper.findComponent(RoomCanvas)
    expect(canvas.exists()).toBe(true)

    canvas.vm.$emit('select', 'P1')
    await nextTick()
    canvas.vm.$emit('toggle-select', 'P2')
    await nextTick()

    const text = wrapper.text()
    expect(text).toContain('已选 2 项')
    expect(text).toContain('左对齐')
    expect(text).toContain('旋转 90°')
    expect(text).toContain('删除选中')
    wrapper.unmount()
  })

  it('框选事件把命中的对象批量选入', async () => {
    const wrapper = mount(RoomLayoutPage, { attachTo: document.body })
    const canvas = wrapper.findComponent(RoomCanvas)

    canvas.vm.$emit('select-box', { x: 900, y: 900, w: 3000, h: 800 })
    await nextTick()

    expect(wrapper.text()).toContain('已选 2 项')
    wrapper.unmount()
  })

  it('单击放配套按吸附点精确落位，不再二次取整到 100 mm', async () => {
    const wrapper = mount(RoomLayoutPage, { attachTo: document.body })
    const canvas = wrapper.findComponent(RoomCanvas)

    // 1830 不是 100 的整数倍：模拟光标吸到某条非整百的对齐线
    canvas.vm.$emit('place', 'place-power', { x: 1830, y: 1630 })
    await nextTick()

    const stored = JSON.parse(localStorage.getItem('dls.room_layout.doc.v3') ?? '{}') as {
      items?: Array<{ id: string; rect: { x: number; y: number; w: number; h: number } }>
    }
    const placed = stored.items?.find((item) => item.id !== 'P1' && item.id !== 'P2')
    expect(placed).toBeTruthy()
    expect(placed!.rect.x).toBeCloseTo(1830 - placed!.rect.w / 2)
    expect(placed!.rect.y).toBeCloseTo(1630 - placed!.rect.h / 2)
    wrapper.unmount()
  })
})
