import { beforeAll, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RoomCanvas from '../../canvas/RoomCanvas.vue'
import { createDefaultDoc } from '../../model/doc'
import { compute } from '../../engine/compute'
import type { EquipmentItem, LayoutDoc } from '../../model/types'
import type { Rect } from '../../types'

beforeAll(() => {
  // jsdom 没有指针捕获与 CTM：补最小桩，让画布交互可跑
  const proto = SVGElement.prototype as unknown as Record<string, unknown>
  proto.setPointerCapture = () => {}
  proto.releasePointerCapture = () => {}
  proto.hasPointerCapture = () => false
  ;(SVGSVGElement.prototype as unknown as Record<string, unknown>).getScreenCTM = () => null
  // jsdom 的 layout 全是 0：给画布一个真实尺寸，指针坐标才能落到房间里
  SVGSVGElement.prototype.getBoundingClientRect = () =>
    ({ x: 0, y: 0, left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 }) as DOMRect
})

function cabinet(id: string, rect: Rect): EquipmentItem {
  return { id, kind: 'cabinet', rect, label: id, rotation: 0, locked: true }
}

function setup() {
  const doc: LayoutDoc = createDefaultDoc()
  doc.items = [
    cabinet('A', { x: 1000, y: 1000, w: 600, h: 1200 }),
    cabinet('B', { x: 3000, y: 1000, w: 600, h: 1200 }),
  ]
  const scene = compute(doc)
  const wrapper = mount(RoomCanvas, {
    props: {
      doc,
      scene,
      stage: 'cabinets',
      tool: 'select',
      selection: 'A',
      selectionIds: ['A'],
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
    },
  })
  return { wrapper }
}

type Wrapper = ReturnType<typeof setup>['wrapper']

interface Point {
  x: number
  y: number
}

/** 按下图元 → 拖到 (to) → 松手；返回这次拖动提交的矩形（没有提交返回 undefined）。 */
function dragItem(wrapper: Wrapper, from: Point, to: Point): Rect | undefined {
  const svg = wrapper.find('svg').element
  const target = wrapper.find('[data-id="A"]').element
  target.dispatchEvent(
    new MouseEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: from.x,
      clientY: from.y,
    }),
  )
  svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: to.x, clientY: to.y }))
  svg.dispatchEvent(
    new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: to.x, clientY: to.y }),
  )
  const events = wrapper.emitted('commit-move') as Array<[string, Rect]> | undefined
  return events?.[events.length - 1]?.[1]
}

function centerOf(rect: Rect): Point {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
}

describe('画布 · 拖动图元按中心跟手', () => {
  it('抓左上角、抓右下角拖到同一处，落点中心相同（旧行为会差一个抓取偏移）', () => {
    const { wrapper } = setup()
    const nearTopLeft = dragItem(wrapper, { x: 40, y: 40 }, { x: 420, y: 320 })
    const nearBottomRight = dragItem(wrapper, { x: 90, y: 130 }, { x: 420, y: 320 })

    expect(nearTopLeft).toBeTruthy()
    expect(nearBottomRight).toBeTruthy()
    const a = centerOf(nearTopLeft!)
    const b = centerOf(nearBottomRight!)
    expect(a.x).toBeCloseTo(b.x, 6)
    expect(a.y).toBeCloseTo(b.y, 6)
    // 尺寸不变，只是平移
    expect(nearBottomRight!.w).toBe(nearTopLeft!.w)
    expect(nearBottomRight!.h).toBe(nearTopLeft!.h)
    // 图元确实被拖走了
    expect(a.x).not.toBeCloseTo(1300, 6)
    expect(a.y).not.toBeCloseTo(1600, 6)
    wrapper.unmount()
  })

  it('按下不动就松手 = 点选，不提交移动', () => {
    const { wrapper } = setup()
    expect(dragItem(wrapper, { x: 40, y: 40 }, { x: 40, y: 40 })).toBeUndefined()
    wrapper.unmount()
  })
})
