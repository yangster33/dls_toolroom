import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import SheetTitleBlock from '../SheetTitleBlock.vue'
import { SITE_DISCLAIMER_HREF, SITE_DISCLAIMER_SHORT, SITE_UPDATED } from '@/data/siteMeta'

/**
 * 站点图签的组件级回归：
 * - 字段齐全 / 缺项打 —（全站几何一致，不因页面不同而变形）
 * - 免责声明与锚点链接（legal 文案不能只在关于页）
 * - 实测高度回报给外层（画布类工具靠 --sheet-footer-h 收缩 100dvh）
 */

/** jsdom 没有 ResizeObserver；用可控假实现验证高度回报 */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []
  disconnected = false
  constructor(public callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this)
  }
  observe() {}
  unobserve() {}
  disconnect() {
    this.disconnected = true
  }
}

const RouterLinkStub = {
  props: ['to'],
  template: '<a :href="String(to)"><slot /></a>',
}

function mountBlock(props: Record<string, unknown> = {}) {
  return mount(SheetTitleBlock, {
    props: { title: '图框图签生成', ...props },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim()

afterEach(() => {
  vi.unstubAllGlobals()
  FakeResizeObserver.instances = []
})

describe('SheetTitleBlock', () => {
  it('渲染图签各字段', () => {
    const wrapper = mountBlock({
      code: 'DLS-27',
      profession: '设备',
      output: 'JSON',
      sheetNo: 27,
      sheetTotal: 28,
    })

    expect(normalize(wrapper.get('.tb-title').text())).toBe('图框图签生成')
    expect(normalize(wrapper.text())).toContain('DLS-27')
    expect(normalize(wrapper.text())).toContain('设备')
    expect(normalize(wrapper.text())).toContain('JSON')
    expect(normalize(wrapper.get('.tb-sheet-no').text())).toBe('第 27 张 · 共 28 张')
    expect(normalize(wrapper.text())).toContain(SITE_UPDATED)
    expect(normalize(wrapper.text())).toContain('DLS Rango')
    expect(normalize(wrapper.text())).toContain('人工')
    expect(normalize(wrapper.text())).toContain('DLS Toolroom')
  })

  it('缺项统一打 —，不留空', () => {
    const wrapper = mountBlock()
    const values = wrapper.findAll('dd').map((node) => normalize(node.text()))

    expect(values).toContain('—') // 代号 / 专业 / 交付物
    expect(normalize(wrapper.get('.tb-sheet-no').text())).toBe('第 — 张 · 共 — 张')
  })

  it('附注带免责声明与关于页锚点', () => {
    const wrapper = mountBlock()

    expect(normalize(wrapper.get('.tb-note').text())).toContain(SITE_DISCLAIMER_SHORT)
    expect(normalize(wrapper.get('.tb-note').text())).toContain('禁止用于商业用途')

    const link = wrapper.get('.tb-note-link')
    expect(link.attributes('href')).toBe(SITE_DISCLAIMER_HREF)
    expect(normalize(link.text())).toBe('查看完整免责声明')
  })

  it('404 变体：只有图名与图号也能成立', () => {
    const wrapper = mountBlock({
      title: '页面未找到',
      code: 'DLS-404',
      ariaLabel: '图签（页面未找到）',
    })

    expect(wrapper.get('section').attributes('aria-label')).toBe('图签（页面未找到）')
    expect(normalize(wrapper.text())).toContain('DLS-404')
    expect(normalize(wrapper.get('.tb-sheet-no').text())).toBe('第 — 张 · 共 — 张')
  })

  it('用 ResizeObserver 实测高度并回报，卸载时断开', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const wrapper = mountBlock()
    const instance = FakeResizeObserver.instances[0]

    expect(instance).toBeTruthy()
    instance!.callback(
      [{ contentRect: { height: 95.4 } } as unknown as ResizeObserverEntry],
      instance as unknown as ResizeObserver,
    )
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('update:height')?.[0]).toEqual([95])

    wrapper.unmount()
    expect(instance!.disconnected).toBe(true)
  })
})
