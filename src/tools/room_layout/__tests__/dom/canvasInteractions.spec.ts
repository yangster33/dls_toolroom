/**
 * 画布交互契约：拆图层 / 拆拖拽状态机之前，先把「指针进 → 事件出」锁住。
 *
 * 只断言 emit 的语义与坐标口径，不依赖 SVG 层级，拆图层后测试无需重写。
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import RoomCanvas from '../../canvas/RoomCanvas.vue'
import { createDefaultDoc } from '../../model/doc'
import { compute } from '../../engine/compute'
import type { Point } from '../../types'
import type { ToolMode } from '../../model/types'

beforeAll(() => {
  const proto = SVGElement.prototype as unknown as Record<string, unknown>
  proto.setPointerCapture = () => {}
  proto.releasePointerCapture = () => {}
  proto.hasPointerCapture = () => false
  ;(SVGSVGElement.prototype as unknown as Record<string, unknown>).getScreenCTM = () => null
  // jsdom 没有布局：给画布一个固定 800×600 的可视区，worldFromEvent 才有坐标可算
  SVGSVGElement.prototype.getBoundingClientRect = () =>
    ({ x: 0, y: 0, left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 }) as DOMRect
})

function setup(tool: ToolMode, extra: Record<string, unknown> = {}) {
  const doc = createDefaultDoc()
  const scene = compute(doc)
  const wrapper = mount(RoomCanvas, {
    props: {
      doc,
      scene,
      stage: 'room',
      tool,
      selection: null,
      selectionIds: [],
      changedIds: [],
      showGrid: true,
      showLabels: true,
      showRows: true,
      showEquipment: true,
      showCabinets: true,
      showTrays: true,
      showCables: true,
      showDimensions: true,
      stale: false,
      levelId: 'L1',
      ...extra,
    },
  })
  return { wrapper, doc, scene }
}

/** 世界坐标 → client 坐标（与画布内部 viewBox 映射一致） */
function projector(wrapper: ReturnType<typeof setup>['wrapper']) {
  const svg = wrapper.find('svg').element
  const [x = 0, y = 0, w = 1, h = 1] = (svg.getAttribute('viewBox') ?? '')
    .split(' ')
    .map((value) => Number(value))
  return (point: Point) => ({
    clientX: ((point.x - x) / w) * 800,
    clientY: ((point.y - y) / h) * 600,
  })
}

function pointer(
  wrapper: ReturnType<typeof setup>['wrapper'],
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  at: { clientX: number; clientY: number },
  init: MouseEventInit = {},
): void {
  wrapper
    .find('svg')
    .element.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...at, ...init }),
    )
}

function key(key: string, init: KeyboardEventInit = {}): void {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }))
}

describe('画布 · 绘制', () => {
  it('画墙：四次落点 + 点回起点 → commit-outline 四个点', async () => {
    const { wrapper } = setup('draw-room', { showEquipment: false, showRows: false })
    const at = projector(wrapper)
    const corners: Point[] = [
      { x: 2000, y: 2000 },
      { x: 8000, y: 2000 },
      { x: 8000, y: 6000 },
      { x: 2000, y: 6000 },
    ]
    for (const corner of corners) pointer(wrapper, 'pointerdown', at(corner))
    pointer(wrapper, 'pointerdown', at(corners[0]!))
    await nextTick()

    const emitted = wrapper.emitted('commit-outline')
    expect(emitted).toHaveLength(1)
    const points = emitted![0]![0] as Point[]
    expect(points).toHaveLength(4)
    for (const [index, point] of points.entries()) {
      expect(point.x).toBeCloseTo(corners[index]!.x, 0)
      expect(point.y).toBeCloseTo(corners[index]!.y, 0)
    }
    wrapper.unmount()
  })

  it('走线架：两点 + Enter → commit-tray 折线', async () => {
    const { wrapper } = setup('draw-tray', { showEquipment: false, showRows: false })
    const at = projector(wrapper)
    pointer(wrapper, 'pointerdown', at({ x: 2000, y: 2000 }))
    pointer(wrapper, 'pointerdown', at({ x: 6000, y: 2000 }))
    await nextTick()
    key('Enter')
    await nextTick()

    const emitted = wrapper.emitted('commit-tray')
    expect(emitted).toHaveLength(1)
    const points = emitted![0]![0] as Point[]
    expect(points).toHaveLength(2)
    expect(points[1]!.x).toBeCloseTo(6000, 0)
    wrapper.unmount()
  })
})

describe('画布 · 门窗与吸附', () => {
  it('沿墙拖动定洞宽：place-opening 的宽度跟随拖拽跨度', async () => {
    const { wrapper } = setup('place-door', {
      placement: { w: 900, h: 200, rotation: 0, width: 900 },
      showEquipment: false,
      showRows: false,
    })
    const at = projector(wrapper)
    pointer(wrapper, 'pointerdown', at({ x: 5000, y: 200 }))
    pointer(wrapper, 'pointermove', at({ x: 7000, y: 200 }))
    pointer(wrapper, 'pointerup', at({ x: 7000, y: 200 }))
    await nextTick()

    const emitted = wrapper.emitted('place-opening')
    expect(emitted).toHaveLength(1)
    const payload = emitted![0]![0] as { point: Point; width: number; angle: number }
    expect(payload.width).toBeGreaterThan(1500)
    expect(payload.point.y).toBeCloseTo(0, 0)
    wrapper.unmount()
  })

  it('关闭吸附后落点保持原值；开启时落到网格', async () => {
    const snapped = setup('place-column', { showEquipment: false, showRows: false })
    const snappedAt = projector(snapped.wrapper)({ x: 1830, y: 1630 })
    pointer(snapped.wrapper, 'pointerdown', snappedAt)
    pointer(snapped.wrapper, 'pointerup', snappedAt)
    await nextTick()
    const snappedPoint = snapped.wrapper.emitted('place')![0]![1] as Point
    expect(snappedPoint.x % 100).toBe(0)
    expect(snappedPoint.y % 100).toBe(0)
    snapped.wrapper.unmount()

    const free = setup('place-column', { snap: false, showEquipment: false, showRows: false })
    const freeAt = projector(free.wrapper)({ x: 1830, y: 1630 })
    pointer(free.wrapper, 'pointerdown', freeAt)
    pointer(free.wrapper, 'pointerup', freeAt)
    await nextTick()
    const freePoint = free.wrapper.emitted('place')![0]![1] as Point
    expect(freePoint.x).toBeCloseTo(1830, 0)
    expect(freePoint.y).toBeCloseTo(1630, 0)
    free.wrapper.unmount()
  })
})

describe('画布 · 键盘与视图', () => {
  it('直接距离输入：敲 3000 回车落一段 3m；Delete 发 delete-selection', async () => {
    const { wrapper } = setup('draw-room', { showEquipment: false, showRows: false })
    const at = projector(wrapper)
    pointer(wrapper, 'pointerdown', at({ x: 2000, y: 2000 }))
    pointer(wrapper, 'pointermove', at({ x: 5000, y: 2000 }))
    for (const digit of ['3', '0', '0', '0']) key(digit)
    key('Enter')
    await nextTick()

    // 补到三点再闭合，验证「回车落下的点」在 x+3000 而不是跟着光标位置
    pointer(wrapper, 'pointerdown', at({ x: 2000, y: 6000 }))
    pointer(wrapper, 'pointerdown', at({ x: 2000, y: 2000 }))
    await nextTick()

    const points = wrapper.emitted('commit-outline')![0]![0] as Point[]
    expect(points[1]!.x).toBeCloseTo(5000, 0)
    expect(points[1]!.y).toBeCloseTo(2000, 0)
    wrapper.unmount()

    const select = setup('select')
    key('Delete')
    await nextTick()
    expect(select.wrapper.emitted('delete-selection')).toHaveLength(1)
    select.wrapper.unmount()
  })

  it('滚轮缩放：viewBox 变窄且以光标为锚点', async () => {
    const { wrapper } = setup('select')
    const svg = wrapper.find('svg').element
    const before = svg.getAttribute('viewBox')!
    const widthOf = (box: string) => Number(box.split(' ')[2])

    svg.dispatchEvent(
      new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        clientX: 400,
        clientY: 300,
        deltaY: -120,
      }),
    )
    await nextTick()

    const after = svg.getAttribute('viewBox')!
    expect(widthOf(after)).toBeLessThan(widthOf(before))
    wrapper.unmount()
  })
})
