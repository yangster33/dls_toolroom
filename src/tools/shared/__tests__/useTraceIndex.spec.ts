import { describe, expect, it } from 'vitest'
import type { CalcStep, CheckDetail } from '../calcTrace'
import { useTraceIndex } from '../useTraceIndex'

function step(overrides: Partial<CalcStep> = {}): CalcStep {
  return {
    key: 'capacity',
    index: 5,
    title: '所需容量',
    keyValue: 'Q = 120 Ah',
    formula: 'Q = K × I × T',
    substitution: '= 1.25 × 100 × 1',
    result: 'Q = 125 Ah',
    symbols: [],
    ...overrides,
  }
}

function check(overrides: Partial<CheckDetail> = {}): CheckDetail {
  return {
    key: 'capacity',
    label: '安时容量',
    keyValue: 'Q = 120 Ah',
    required: '≥ 120 Ah',
    actual: '200 Ah',
    pass: true,
    controlling: true,
    margin: '+80 Ah',
    formula: '—',
    substitution: '—',
    symbols: [],
    why: '—',
    ...overrides,
  }
}

describe('useTraceIndex', () => {
  it('按 inputSymbol 汇总步骤与校核，步骤在前且去重', () => {
    const index = useTraceIndex(
      () => [
        step({
          symbols: [
            { symbol: 'K', name: '设计余量', value: '1.25', source: 'input', inputSymbol: 'K' },
            { symbol: 'K', name: '设计余量', value: '1.25', source: 'input', inputSymbol: 'K' },
          ],
        }),
        step({
          key: 'power',
          index: 7,
          title: '恒功率',
          symbols: [
            { symbol: 'K', name: '设计余量', value: '1.25', source: 'input', inputSymbol: 'K' },
          ],
        }),
      ],
      () => [
        check({
          symbols: [
            { symbol: 'K', name: '设计余量', value: '1.25', source: 'input', inputSymbol: 'K' },
          ],
        }),
      ],
    )

    const targets = index.targetsFor('K')

    expect(targets.map((target) => target.type)).toEqual(['step', 'step', 'check'])
    expect(targets.map((target) => target.label)).toEqual(['⑤ 所需容量', '⑦ 恒功率', '安时容量'])
  })

  it('忽略没有 inputSymbol 的计算值，并保留校核的人工确认状态', () => {
    const index = useTraceIndex(
      () => [
        step({
          symbols: [{ symbol: 'Q', name: '容量', value: '125', unit: 'Ah', source: 'calc' }],
        }),
      ],
      () => [
        check({
          pass: false,
          confirmed: true,
          symbols: [
            { symbol: 'K', name: '设计余量', value: '1.25', source: 'input', inputSymbol: 'K' },
          ],
        }),
      ],
    )

    expect(index.targetsFor('Q')).toEqual([])
    expect(index.targetsFor('K')).toEqual([
      { type: 'check', key: 'capacity', label: '安时容量', status: 'confirmed' },
    ])
  })
})
