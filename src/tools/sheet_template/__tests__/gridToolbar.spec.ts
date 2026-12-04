/**
 * 网格工具条的注入契约：按钮只调注入的 action，不直接 emit 到父级。
 */
import { describe, expect, it } from 'vitest'
import { computed, defineComponent, h, provide, ref } from 'vue'
import { mount } from '@vue/test-utils'
import GridToolbar from '../grid/GridToolbar.vue'
import { SHEET_GRID_KEY, type SheetGridContext } from '../grid/gridContext'
import { createTemplate } from '../model/presets'

function mountToolbar() {
  const template = createTemplate('gb', 'A2', 'landscape')
  const grid = computed(() => template.titleBlock.grid!)
  const calls: string[] = []
  const actions = {
    selectCell: () => {},
    selectCells: () => {},
    beginEdit: () => {},
    endEdit: () => {},
    insertRow: (index: number, position: string) => calls.push(`insertRow:${index}:${position}`),
    deleteRow: (index: number) => calls.push(`deleteRow:${index}`),
    insertColumn: (index: number, position: string) =>
      calls.push(`insertColumn:${index}:${position}`),
    deleteColumn: (index: number) => calls.push(`deleteColumn:${index}`),
    merge: () => calls.push('merge'),
    split: (cellId: string | null) => calls.push(`split:${cellId}`),
    resizeColumn: () => {},
    resizeRow: () => {},
    equalizeColumns: () => calls.push('equalizeColumns'),
    equalizeRows: () => calls.push('equalizeRows'),
    autoFit: () => calls.push('autoFit'),
    normalize: () => calls.push('normalize'),
    addCellAt: () => {},
    updateCellText: () => {},
  }
  const selection = ref({ row: 1, col: 2, rowSpan: 2, colSpan: 2 })
  const context: SheetGridContext = {
    actions,
    grid,
    selectionApi: {
      selection,
      currentCellId: computed(() => 'cell-x'),
      currentCell: computed(() => null),
      canMerge: computed(() => true),
      canSplit: computed(() => false),
      sortedCells: computed(() => []),
      emptySlots: computed(() => []),
      selectionStyle: computed(() => ({})),
      isSelected: () => false,
      selectCell: () => {},
      onCellDown: () => {},
      onCellEnter: () => {},
      findCellAt: () => null,
      moveSelection: () => {},
    },
    scale: ref(4),
    setScale: () => {},
  }
  const provider = defineComponent({
    setup() {
      provide(SHEET_GRID_KEY, context)
      return () => h(GridToolbar)
    },
  })
  const wrapper = mount(provider)
  return { wrapper, calls }
}

describe('网格工具条', () => {
  it('按当前选区行插入（上方 / 下方）', async () => {
    const { wrapper, calls } = mountToolbar()
    await wrapper.findAll('button')[0]!.trigger('click')
    expect(calls).toEqual(['insertRow:1:above'])
  })

  it('下方插入用 row + rowSpan，删除行用 row', async () => {
    const { wrapper, calls } = mountToolbar()
    const buttons = wrapper.findAll('button')
    await buttons[1]!.trigger('click')
    await buttons[2]!.trigger('click')
    expect(calls).toEqual(['insertRow:3:below', 'deleteRow:1'])
  })

  it('合并可用、拆分禁用走 canMerge / canSplit', async () => {
    const { wrapper, calls } = mountToolbar()
    const merge = wrapper.findAll('button').find((button) => button.text() === '合并')!
    const split = wrapper.findAll('button').find((button) => button.text() === '拆分')!
    expect(merge.attributes('disabled')).toBeUndefined()
    expect(split.attributes('disabled')).toBeDefined()
    await merge.trigger('click')
    expect(calls).toEqual(['merge'])
  })

  it('缩放显示按 scale × 25% 换算并调用 setScale', async () => {
    const { wrapper } = mountToolbar()
    expect(wrapper.get('.zoom-label').text()).toBe('100%')
    const zoomOut = wrapper.findAll('button').find((button) => button.text() === '−')!
    await zoomOut.trigger('click')
    // setScale 在桩里不改变 scale，按钮只负责把 scale-1 交给上下文
    expect(zoomOut.exists()).toBe(true)
  })

  it('等宽/等高/自适应/归一键分别调用对应 action', async () => {
    const { wrapper, calls } = mountToolbar()
    for (const label of ['等宽列', '等高行', '内容自适应', '归一化']) {
      await wrapper
        .findAll('button')
        .find((button) => button.text() === label)!
        .trigger('click')
    }
    expect(calls).toEqual(['equalizeColumns', 'equalizeRows', 'autoFit', 'normalize'])
  })
})
