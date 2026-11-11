import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { CalcStep, CheckDetail } from '../calcTrace'
import { useTraceNavigation } from '../useTraceNavigation'

const step: CalcStep = {
  key: 'capacity',
  index: 5,
  title: '所需容量',
  keyValue: 'Q = 120 Ah',
  formula: '—',
  substitution: '—',
  result: '—',
  symbols: [{ symbol: 'K', name: '设计余量', value: '1.25', source: 'input', inputSymbol: 'K' }],
}

const check: CheckDetail = {
  key: 'capacity',
  label: '安时容量',
  keyValue: 'Q = 120 Ah',
  required: '—',
  actual: '—',
  pass: true,
  controlling: true,
  margin: '—',
  formula: '—',
  substitution: '—',
  symbols: [],
  why: '—',
}

describe('useTraceNavigation', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    HTMLElement.prototype.getClientRects = vi.fn(
      () => [{ width: 100, height: 20 }] as unknown as DOMRectList,
    )
  })

  it('定位输入时精确匹配 data-symbol 并聚焦内部控件', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <label data-symbol="K"><input id="k-input" /></label>
      <label data-symbol="U"><input id="u-input" /></label>
    `
    document.body.append(root)

    const activeSymbol = ref('')
    const navigation = useTraceNavigation({
      inputRoot: () => root,
      calcBook: () => null,
      checkList: () => null,
      steps: () => [step],
      checks: () => [check],
      activeSymbol,
    })

    navigation.locateInput('K')

    expect(document.activeElement).toBe(root.querySelector('#k-input'))
    expect(root.querySelector('[data-symbol="K"]')?.classList.contains('is-located')).toBe(true)
    root.remove()
  })

  it('定位目标分派到计算书或校核，并支持输入预览', () => {
    const openStep = vi.fn()
    const openCheck = vi.fn()
    const activeSymbol = ref('')
    const navigation = useTraceNavigation({
      inputRoot: () => null,
      calcBook: () => ({ openStep }),
      checkList: () => ({ openCheck }),
      steps: () => [step],
      checks: () => [check],
      activeSymbol,
    })

    navigation.locateTarget({ type: 'step', key: 'capacity', label: '', status: 'info' })
    navigation.locateTarget({ type: 'check', key: 'capacity', label: '', status: 'pass' })

    expect(openStep).toHaveBeenCalledWith('capacity')
    expect(openCheck).toHaveBeenCalledWith('capacity')

    navigation.previewSymbol('K')
    expect(activeSymbol.value).toBe('K')
    navigation.clearPreview()
    expect(activeSymbol.value).toBe('')
  })
})
