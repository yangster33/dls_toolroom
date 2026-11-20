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
})

function cabinet(id: string, rect: Rect): EquipmentItem {
  return { id, kind: 'cabinet', rect, label: id, rotation: 0, locked: true }
}

const POINTER: MouseEventInit = { button: 0, clientX: 10, clientY: 10 }

/** VTU 的 trigger 会强写只读的 `button`，这里直接派发 MouseEvent（事件类型仍是 pointerdown）。 */
function press(element: Element, init: MouseEventInit = {}): Promise<void> {
  element.dispatchEvent(
    new MouseEvent('pointerdown', { bubbles: true, cancelable: true, ...POINTER, ...init }),
  )
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function setup(
  selectionIds: string[] = [],
  tool = 'select',
  placement?: { w: number; h: number; rotation: number; width: number },
) {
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
      tool: tool as never,
      selection: selectionIds.length ? selectionIds[selectionIds.length - 1]! : null,
      selectionIds,
      changedIds: [],
      showGrid: true,
      showLabels: true,
      showRows: true,
      showEquipment: true,
      showTrays: true,
      showCables: true,
      showDimensions: true,
      stale: false,
      levelId: 'L1',
      ...(placement ? { placement } : {}),
    },
  })
  return { wrapper, doc, scene }
}

describe('画布 · 多选指针交互', () => {
  it('Ctrl 单击发出 toggle-select，且不进入拖动', async () => {
    const { wrapper } = setup()
    await press(wrapper.find('[data-id="A"]').element, { ctrlKey: true })
    expect(wrapper.emitted('toggle-select')?.[0]).toEqual(['A'])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('Shift 单击发出 add-select', async () => {
    const { wrapper } = setup(['A'])
    await press(wrapper.find('[data-id="B"]').element, { shiftKey: true })
    expect(wrapper.emitted('add-select')?.[0]).toEqual(['B'])
  })

  it('普通单击单选替换', async () => {
    const { wrapper } = setup()
    await press(wrapper.find('[data-id="A"]').element)
    expect(wrapper.emitted('select')?.[0]).toEqual(['A'])
  })

  it('多选时每个选中项都画外接框', () => {
    const { wrapper } = setup(['A', 'B'])
    expect(wrapper.findAll('.selection-rect').length).toBeGreaterThanOrEqual(2)
  })

  it('格式刷工具点图元发出 brush-target', async () => {
    const { wrapper } = setup([], 'format-brush')
    await press(wrapper.find('[data-id="A"]').element)
    expect(wrapper.emitted('brush-target')?.[0]).toEqual(['A'])
  })

  it('放置预览时射线从预览框边界出发，不从预览框内部穿过', async () => {
    const { wrapper } = setup([], 'place-power', { w: 800, h: 600, rotation: 0, width: 0 })
    const svg = wrapper.find('svg').element
    svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 120, clientY: 90 }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    // 预览框可能把某些方向顶住，但至少有一条射线从框外出发
    expect(wrapper.findAll('.crosshair-ray').length).toBeGreaterThan(0)
    expect(wrapper.findAll('#layer-crosshair text')).toHaveLength(0)
  })

  it('放置预览显示 DC 式红/蓝实时净距（最近邻居 + 四周墙距）', async () => {
    const { wrapper } = setup([], 'place-power', { w: 800, h: 600, rotation: 0, width: 0 })
    const svg = wrapper.find('svg').element
    svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 120, clientY: 90 }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(wrapper.findAll('.live-dim').length).toBeGreaterThan(2)
    expect(wrapper.findAll('.live-dim-wall').length).toBeGreaterThan(1)
    expect(wrapper.findAll('.live-dim-near').length).toBeGreaterThan(0)
    // 射线与光标小十字仍在，且互不替代
    expect(wrapper.findAll('.crosshair-arm')).toHaveLength(2)
  })

  it('十字光标是会被挡住的射线：移动时出现、离开后消失、不带距离数字', async () => {
    const { wrapper } = setup()
    const svg = wrapper.find('svg').element
    svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 120, clientY: 90 }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(wrapper.findAll('.crosshair-ray').length).toBeGreaterThan(0)
    // 光标处始终有小十字，且不带任何测距标签
    expect(wrapper.findAll('.crosshair-arm')).toHaveLength(2)
    expect(wrapper.findAll('#layer-crosshair text')).toHaveLength(0)
    svg.dispatchEvent(new MouseEvent('pointerleave'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(wrapper.findAll('.crosshair-ray')).toHaveLength(0)
    expect(wrapper.findAll('.crosshair-arm')).toHaveLength(0)
  })
})
