/**
 * 第 4 步 · 机柜步骤卡（P3）。
 *
 * 只锁用户能看到的行为：卡片在场、目标参数写回文档、跳过态收起提醒并落 UI 键。
 * 不锁 DOM 层级（面板还会继续长东西）。
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import RoomLayoutPage from '../../RoomLayoutPage.vue'
import { createDefaultDoc } from '../../model/doc'
import type { LayoutDoc } from '../../model/types'

const DOC_KEY = 'dls.room_layout.doc.v3'
const STEP_KEY = 'dls.room_layout.step.v1'
const UI_KEY = 'dls.room_layout.ui.v3'

const store = new Map<string, string>()

beforeAll(() => {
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

beforeEach(() => {
  store.clear()
  window.history.replaceState({}, '', '/')
})

function seed(mutate: (doc: LayoutDoc) => void = () => {}): void {
  const doc = createDefaultDoc()
  mutate(doc)
  localStorage.setItem(DOC_KEY, JSON.stringify(doc))
  localStorage.setItem(STEP_KEY, 'cabinets')
}

function mountPage(): ReturnType<typeof mount> {
  return mount(RoomLayoutPage, { attachTo: document.body })
}

function button(wrapper: ReturnType<typeof mount>, text: string) {
  const found = wrapper.findAll('button').find((item) => item.text().trim() === text)
  if (!found) throw new Error(`button not found: ${text}`)
  return found
}

function storedDoc(): LayoutDoc {
  return JSON.parse(localStorage.getItem(DOC_KEY) ?? '{}') as LayoutDoc
}

function storedUi(): { noCabinets?: boolean } {
  return JSON.parse(localStorage.getItem(UI_KEY) ?? '{}') as { noCabinets?: boolean }
}

async function generateStep(wrapper: ReturnType<typeof mount>): Promise<void> {
  await button(wrapper, '生成本步').trigger('click')
  await nextTick()
}

describe('第 4 步 · 机柜卡', () => {
  it('卡片在场，生成后行带与机柜清单有内容', async () => {
    seed()
    const wrapper = mountPage()
    await nextTick()

    const card = wrapper.find('.cabinet-card')
    expect(card.exists()).toBe(true)
    expect(card.text()).toContain('已布 / 目标')

    await generateStep(wrapper)

    expect(wrapper.findAll('.cabinet-list').length).toBeGreaterThan(0)
    expect(wrapper.find('.cabinet-list-tall').findAll('.cabinet-row').length).toBeGreaterThan(0)
    // 目标 24 台、预留 10% → 目标 22 台，默认文档正好达成，不报阻断
    expect(card.text()).not.toContain('阻断：')
    wrapper.unmount()
  })

  it('目标机柜数与预留扩容写回文档（全局「配套目标」卡不再有机柜）', async () => {
    seed()
    const wrapper = mountPage()
    await nextTick()

    const goal = wrapper.find('.cabinet-card input[type="number"]')
    await goal.setValue('30')
    await nextTick()
    expect(storedDoc().goals.cabinetCount).toBe(30)

    const range = wrapper.find('.cabinet-card input[type="range"]')
    await range.setValue('0.2')
    await nextTick()
    expect(storedDoc().goals.reservedRatio).toBeCloseTo(0.2, 5)

    // 本步卡只有「目标机柜」一个数字输入 + 一个预留滑杆（机柜数不再出现在全局卡）
    expect(wrapper.findAll('.cabinet-card input[type="number"]')).toHaveLength(1)
    expect(wrapper.findAll('.cabinet-card input[type="range"]')).toHaveLength(1)
    wrapper.unmount()
  })

  it('勾选「本机房无机柜」收起目标提醒并写 ui.v3', async () => {
    seed((doc) => {
      doc.goals.cabinetCount = 40
    })
    const wrapper = mountPage()
    await nextTick()

    await generateStep(wrapper)
    const card = wrapper.find('.cabinet-card')
    expect(card.text()).toContain('目标 36 台')

    await wrapper.find('.cabinet-skip input').setValue(true)
    await nextTick()
    expect(wrapper.find('.cabinet-card').text()).not.toContain('目标 36 台')
    expect(storedUi().noCabinets).toBe(true)

    await wrapper.find('.cabinet-skip input').setValue(false)
    await nextTick()
    expect(wrapper.find('.cabinet-card').text()).toContain('目标 36 台')
    expect(storedUi().noCabinets).toBe(false)
    wrapper.unmount()
  })
})
