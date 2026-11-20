/**
 * 页面行为护栏：拆 composables / 属性面板之前的 characterization tests。
 *
 * 这些断言只锁「用户看到的行为」——文本、输入框值、落盘文档，
 * 不锁 DOM 层级，拆分模板时不需要跟着重写。
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import RoomLayoutPage from '../../RoomLayoutPage.vue'
import RoomCanvas from '../../canvas/RoomCanvas.vue'
import { createDefaultDoc } from '../../model/doc'
import type {
  AcPipeItem,
  EquipmentItem,
  LayoutDoc,
  LayoutScene,
  OpeningItem,
  StairItem,
} from '../../model/types'

const DOC_KEY = 'dls.room_layout.doc.v3'
const STEP_KEY = 'dls.room_layout.step.v1'

const { downloadBlobMock } = vi.hoisted(() => ({ downloadBlobMock: vi.fn() }))
vi.mock('@/utils/download', () => ({ downloadBlob: downloadBlobMock }))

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
  ;(SVGSVGElement.prototype as unknown as Record<string, unknown>).getScreenCTM = () => null
  ;(SVGSVGElement.prototype as unknown as Record<string, unknown>).getCTM = () => null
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
  downloadBlobMock.mockClear()
  window.history.replaceState({}, '', '/')
})

function power(id: string, x: number, y = 1000): EquipmentItem {
  return {
    id,
    kind: 'power',
    rect: { x, y, w: 800, h: 600 },
    label: id,
    rotation: 0,
    locked: true,
    props: { mount: 'floor', family: 'rectifier' },
  }
}

function pipe(id: string): AcPipeItem {
  return {
    id,
    kind: 'ac-pipe',
    levelId: 'L1',
    points: [
      { x: 1000, y: 1000 },
      { x: 3000, y: 1000 },
    ],
    medium: 'refrigerant',
    liquidDiameter: 9.52,
    gasDiameter: 15.88,
    insulation: 20,
    elevation: 2600,
    label: id,
    locked: true,
  }
}

function opening(id: string): OpeningItem {
  return {
    id,
    kind: 'opening',
    levelId: 'L1',
    openingKind: 'door-single',
    point: { x: 2000, y: 0 },
    angle: 0,
    width: 900,
    swing: 'left',
    side: 'in',
    label: id,
    locked: true,
  }
}

function stair(id: string): StairItem {
  return {
    id,
    kind: 'stair',
    levelId: 'L1',
    rect: { x: 3000, y: 3000, w: 2400, h: 2400 },
    fromLevelId: 'L1',
    toLevelId: 'L1',
    direction: 'up',
    width: 1200,
    label: id,
    locked: true,
  }
}

function seededDoc(mutate: (doc: LayoutDoc) => void = () => {}): LayoutDoc {
  const doc = createDefaultDoc()
  mutate(doc)
  return doc
}

function seed(doc: LayoutDoc, step = 'room'): void {
  localStorage.setItem(DOC_KEY, JSON.stringify(doc))
  localStorage.setItem(STEP_KEY, step)
}

function storedDoc(): LayoutDoc {
  return JSON.parse(localStorage.getItem(DOC_KEY) ?? '{}') as LayoutDoc
}

/** 第一件手工项的 x：测试里只关心矩形类图元的位移 */
function storedItemX(index = 0): number | null {
  const item = storedDoc().items[index]
  return item && 'rect' in item ? item.rect.x : null
}

function mountPage(): ReturnType<typeof mount> {
  return mount(RoomLayoutPage, { attachTo: document.body })
}

function button(wrapper: ReturnType<typeof mount>, text: string) {
  const found = wrapper.findAll('button').find((item) => item.text().trim() === text)
  if (!found) throw new Error(`button not found: ${text}`)
  return found
}

function press(key: string, init: KeyboardEventInit = {}): void {
  // 从 body 派发（window 作为 target 时没有 closest，页面的 isTypingTarget 会炸）
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))
}

async function emitSelect(wrapper: ReturnType<typeof mount>, id: string | null): Promise<void> {
  wrapper.findComponent(RoomCanvas).vm.$emit('select', id)
  await nextTick()
}

describe('页面 · 工作流与持久化', () => {
  it('刷新后回到上次步骤，切换步骤会写回 localStorage', async () => {
    seed(seededDoc(), 'floor')
    const wrapper = mountPage()
    await nextTick()

    expect(wrapper.find('.floor-card').exists()).toBe(true)

    await wrapper.findAll('.step-item')[0]!.trigger('click')
    await nextTick()
    expect(localStorage.getItem(STEP_KEY)).toBe('room')
    wrapper.unmount()
  })

  it('手动模式：编辑显示未应用，生成全部后 dirty 消失', async () => {
    window.history.replaceState({}, '', '/?allSteps=1')
    seed(seededDoc())
    const wrapper = mountPage()
    await nextTick()

    const canvas = wrapper.findComponent(RoomCanvas)
    canvas.vm.$emit('place', 'place-column', { x: 2000, y: 2000 })
    await nextTick()
    expect(wrapper.find('.manual-banner').text()).toContain('有未应用的修改')

    await button(wrapper, '生成全部').trigger('click')
    await nextTick()
    const banner = wrapper.find('.manual-banner').text()
    expect(banner).toContain('已生成到')
    expect(banner).not.toContain('有未应用的修改')
    wrapper.unmount()
  })
})

describe('页面 · 键盘', () => {
  it('单键切工具；焦点在输入框时不抢快捷键', async () => {
    seed(seededDoc(), 'room')
    const wrapper = mountPage()
    await nextTick()

    press('c')
    await nextTick()
    expect(wrapper.find('.place-panel').exists()).toBe(true)
    expect(wrapper.find('.place-panel').text()).toContain('柱')

    press('v')
    await nextTick()
    expect(wrapper.find('.place-panel').exists()).toBe(false)

    const input = wrapper.find('.level-fields input')
    const inputElement = input.element as HTMLInputElement
    inputElement.focus()
    inputElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }))
    await nextTick()
    expect(wrapper.find('.place-panel').exists()).toBe(false)
    wrapper.unmount()
  })

  it('方向键微调：Alt=10mm、Shift=100mm', async () => {
    seed(
      seededDoc((doc) => (doc.items = [power('P1', 1000)])),
      'support',
    )
    const wrapper = mountPage()
    await nextTick()
    await emitSelect(wrapper, 'P1')

    press('ArrowRight', { altKey: true })
    await nextTick()
    expect(storedItemX()).toBe(1010)

    press('ArrowRight', { shiftKey: true })
    await nextTick()
    expect(storedItemX()).toBe(1110)
    wrapper.unmount()
  })

  it('连续微调合并为一步撤销', async () => {
    seed(
      seededDoc((doc) => (doc.items = [power('P1', 1000)])),
      'support',
    )
    const wrapper = mountPage()
    await nextTick()
    await emitSelect(wrapper, 'P1')

    press('ArrowRight')
    await nextTick()
    press('ArrowRight')
    await nextTick()
    expect(storedItemX()).toBe(1002)

    const undo = wrapper.findAll('button').find((item) => item.text().trim().startsWith('撤销'))
    expect(undo).toBeTruthy()
    await undo!.trigger('click')
    await nextTick()
    // 两次微调只压了一条撤销：一次撤销直接回到起点
    expect(storedItemX()).toBe(1000)
    wrapper.unmount()
  })
})

describe('页面 · 删除语义', () => {
  it('删除自动机柜 → 原位放「手动空位」禁布，且一次撤销可恢复', async () => {
    window.history.replaceState({}, '', '/?allSteps=1')
    seed(seededDoc())
    const wrapper = mountPage()
    await nextTick()

    await button(wrapper, '生成全部').trigger('click')
    await nextTick()

    const canvas = wrapper.findComponent(RoomCanvas)
    const scene = canvas.props('scene') as LayoutScene
    const autoCabinet = scene.equipment.find(
      (item) => item.kind === 'cabinet' && item.origin === 'auto',
    )
    expect(autoCabinet).toBeTruthy()

    await emitSelect(wrapper, autoCabinet!.id)
    canvas.vm.$emit('delete-selection')
    await nextTick()

    const keepout = storedDoc().items.find(
      (item) => item.kind === 'keepout' && item.label === '手动空位',
    )
    expect(keepout).toBeTruthy()
    expect('rect' in keepout! ? keepout.rect : null).toMatchObject(autoCabinet!.rect)

    const undo = wrapper.findAll('button').find((item) => item.text().trim().startsWith('撤销'))
    await undo!.trigger('click')
    await nextTick()
    expect(storedDoc().items.some((item) => item.kind === 'keepout')).toBe(false)
    wrapper.unmount()
  })

  it('批量删除只压一条撤销，一次恢复全部', async () => {
    seed(
      seededDoc((doc) => (doc.items = [power('P1', 1000), power('P2', 3000)])),
      'support',
    )
    const wrapper = mountPage()
    await nextTick()
    const canvas = wrapper.findComponent(RoomCanvas)

    canvas.vm.$emit('select', 'P1')
    await nextTick()
    canvas.vm.$emit('toggle-select', 'P2')
    await nextTick()
    expect(wrapper.text()).toContain('已选 2 项')

    canvas.vm.$emit('delete-selection')
    await nextTick()
    expect(storedDoc().items).toHaveLength(0)

    const undo = wrapper.findAll('button').find((item) => item.text().trim().startsWith('撤销'))
    await undo!.trigger('click')
    await nextTick()
    expect(
      storedDoc()
        .items.map((item) => item.id)
        .sort(),
    ).toEqual(['P1', 'P2'])
    wrapper.unmount()
  })
})

describe('页面 · 选中映射与属性回写', () => {
  function multiEntityDoc(): LayoutDoc {
    return seededDoc((doc) => {
      doc.items = [
        power('P1', 1000),
        {
          id: 'R1',
          kind: 'row',
          axis: 'x',
          x: 1000,
          y: 4500,
          length: 6000,
          label: 'R1',
          angle: 0,
          locked: true,
        },
        {
          id: 'T1',
          kind: 'tray',
          points: [
            { x: 1000, y: 1000 },
            { x: 5000, y: 1000 },
          ],
          width: 400,
          role: 'main',
          locked: true,
        },
        {
          id: 'C1',
          kind: 'column',
          rect: { x: 5000, y: 5000, w: 400, h: 400 },
          label: '柱1',
          locked: true,
        },
        {
          id: 'K1',
          kind: 'keepout',
          rect: { x: 5600, y: 5000, w: 1000, h: 1000 },
          label: '禁布1',
          locked: true,
        },
        pipe('A1'),
      ]
      doc.openings = [opening('D1')]
      doc.stairs = [stair('S1')]
    })
  }

  it('七类实体选中后右栏标题与类型正确', async () => {
    window.history.replaceState({}, '', '/?allSteps=1')
    seed(multiEntityDoc(), 'support')
    const wrapper = mountPage()
    await nextTick()

    const cases: Array<[string, string]> = [
      ['R1', 'R1 列'],
      ['T1', '主干走线架'],
      ['A1', 'A1'],
      ['S1', 'S1'],
      ['D1', 'D1'],
      ['C1', '柱1'],
      ['K1', '禁布1'],
    ]
    for (const [id, expected] of cases) {
      await emitSelect(wrapper, id)
      const card = wrapper.find('.selection-card')
      expect(card.exists()).toBe(true)
      expect(card.text()).toContain(expected)
    }
    wrapper.unmount()
  })

  it('行带改名、铜管改管径、门窗改合页侧都会写回文档', async () => {
    window.history.replaceState({}, '', '/?allSteps=1')
    seed(multiEntityDoc(), 'support')
    const wrapper = mountPage()
    await nextTick()

    await emitSelect(wrapper, 'R1')
    const labelField = wrapper
      .findAll('.selection-card label.field')
      .find((item) => item.text().includes('标签'))!
    const labelInput = labelField.find('input')
    await labelInput.setValue('A 列')
    await labelInput.trigger('change')
    await nextTick()
    const row = storedDoc().items.find((item) => item.id === 'R1')
    expect(row && 'label' in row ? row.label : null).toBe('A 列')

    await emitSelect(wrapper, 'A1')
    const liquidField = wrapper
      .findAll('.selection-card label.field')
      .find((item) => item.text().includes('液管 φ'))!
    const liquidInput = liquidField.find('input')
    await liquidInput.setValue('12.7')
    await liquidInput.trigger('change')
    await nextTick()
    const updatedPipe = storedDoc().items.find((item) => item.id === 'A1')
    expect(updatedPipe && 'liquidDiameter' in updatedPipe ? updatedPipe.liquidDiameter : null).toBe(
      12.7,
    )

    await emitSelect(wrapper, 'D1')
    const swingField = wrapper
      .findAll('.selection-card label.field')
      .find((item) => item.text().includes('合页侧'))!
    const swingSelect = swingField.find('select')
    await swingSelect.setValue('right')
    await nextTick()
    expect(storedDoc().openings.find((item) => item.id === 'D1')?.swing).toBe('right')
    wrapper.unmount()
  })
})

describe('页面 · 导入导出', () => {
  it('合法 JSON 导入后替换文档并提示；非法 JSON 保留原文档', async () => {
    seed(seededDoc((doc) => (doc.name = '原方案')))
    const wrapper = mountPage()
    await nextTick()

    const input = wrapper.find('input[type="file"]')
    const imported = seededDoc((doc) => (doc.name = '导入方案'))
    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: [{ text: async () => JSON.stringify(imported) }],
    })
    await input.trigger('change')
    await flushPromises()

    expect(wrapper.find('.rl-toast').text()).toContain('已导入并重算')
    expect(storedDoc().name).toBe('导入方案')

    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: [{ text: async () => '{ not json' }],
    })
    await input.trigger('change')
    await flushPromises()

    expect(wrapper.find('.rl-toast').text()).toContain('JSON 解析错误')
    expect(storedDoc().name).toBe('导入方案')
    wrapper.unmount()
  })

  it('报告 / JSON / 设备清单的下载文件名与关键内容', async () => {
    seed(seededDoc(), 'support')
    const wrapper = mountPage()
    await nextTick()

    await button(wrapper, 'JSON 数据').trigger('click')
    expect(downloadBlobMock).toHaveBeenLastCalledWith(expect.any(Blob), 'room-layout.json')

    await button(wrapper, '自查报告（Markdown）').trigger('click')
    expect(downloadBlobMock).toHaveBeenLastCalledWith(expect.any(Blob), 'room-layout-自查报告.md')
    const calls = downloadBlobMock.mock.calls
    const reportBlob = calls[calls.length - 1]![0] as Blob
    expect(await reportBlob.text()).toContain('# 机房平面图 · 设计自查报告')

    await button(wrapper, '自查报告（CSV）').trigger('click')
    expect(downloadBlobMock).toHaveBeenLastCalledWith(expect.any(Blob), 'room-layout-自查报告.csv')

    await button(wrapper, '导出设备清单 CSV').trigger('click')
    expect(downloadBlobMock).toHaveBeenLastCalledWith(expect.any(Blob), 'room-layout-equipment.csv')
    wrapper.unmount()
  })

  it('实时校核徽章：叠放设备后 900ms 防抖才出现', async () => {
    seed(seededDoc(), 'support')
    const wrapper = mountPage()
    await nextTick()
    const canvas = wrapper.findComponent(RoomCanvas)

    canvas.vm.$emit('place', 'place-power', { x: 2000, y: 2000 })
    canvas.vm.$emit('place', 'place-power', { x: 2000, y: 2000 })
    await nextTick()
    // 防抖窗口内不更新，避免每拖一下都闪数字
    expect(wrapper.find('.live-badge').exists()).toBe(false)

    await new Promise((resolve) => setTimeout(resolve, 1000))
    await nextTick()
    expect(wrapper.find('.live-badge').exists()).toBe(true)
    wrapper.unmount()
  })
})
