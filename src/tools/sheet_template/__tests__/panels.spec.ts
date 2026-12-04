/**
 * 面板组件：折叠契约与校验面板的点击选中。
 */
import { describe, expect, it } from 'vitest'
import { defineComponent, h, provide, ref } from 'vue'
import { mount } from '@vue/test-utils'
import PanelSection from '../panels/PanelSection.vue'
import SheetIssuesPanel from '../panels/SheetIssuesPanel.vue'
import { SHEET_EDITOR_KEY, type SheetEditorContext } from '../editor/editorContext'

function provideContext(overrides: Record<string, unknown>) {
  const context = overrides as unknown as SheetEditorContext
  return defineComponent({
    setup() {
      provide(SHEET_EDITOR_KEY, context)
      return () => h(SheetIssuesPanel)
    },
  })
}

describe('面板 · 折叠', () => {
  it('默认展开，点击后 aria-expanded 与内容可见性同步', async () => {
    const wrapper = mount(PanelSection, {
      props: { title: '边距 / 图框', groupId: 'sheet-group-margin', label: '边距图框', hint: 'mm' },
      slots: { default: '<p class="body">内容</p>' },
    })
    const toggle = wrapper.get('button')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.attributes('aria-label')).toBe('收起边距图框')
    expect(wrapper.get('#sheet-group-margin').attributes('style') ?? '').not.toContain(
      'display: none',
    )

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-label')).toBe('展开边距图框')
    expect(wrapper.get('#sheet-group-margin').attributes('style')).toContain('display: none')
  })

  it('defaultOpen=false 时初始收起', () => {
    const wrapper = mount(PanelSection, {
      props: {
        title: '导出',
        groupId: 'sheet-group-export',
        label: '导出',
        defaultOpen: false,
      },
    })
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('false')
  })

  it('不可折叠时只显示提示、没有切换按钮', () => {
    const wrapper = mount(PanelSection, {
      props: { title: '校验', groupId: 'sheet-group-issues', hint: '0 项', collapsible: false },
    })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.get('.panel-hint').text()).toBe('0 项')
  })
})

describe('面板 · 校验', () => {
  it('无问题时显示通过提示', () => {
    const wrapper = mount(provideContext({ issues: ref([]) }))
    expect(wrapper.get('.ok-box').text()).toContain('检查通过')
  })

  it('有问题时按 severity 渲染，点击带 cellId 的项会选中单元格', async () => {
    const selected: string[] = []
    const issues = ref([
      { severity: 'error', message: '边距越界', cellId: 'cell-1' },
      { severity: 'warning', message: '文字溢出' },
    ])
    const wrapper = mount(
      provideContext({
        issues,
        selectCell: (id: string | null) => {
          if (id) selected.push(id)
        },
      }),
    )
    const items = wrapper.findAll('.issue-list li')
    expect(items).toHaveLength(2)
    expect(items[0]!.classes()).toContain('error')
    expect(items[1]!.classes()).toContain('warning')
    await items[0]!.trigger('click')
    expect(selected).toEqual(['cell-1'])
    await items[1]!.trigger('click')
    expect(selected).toEqual(['cell-1'])
  })
})
