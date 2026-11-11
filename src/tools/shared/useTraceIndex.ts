import { computed } from 'vue'
import { stepLabelOf, type CalcStep, type CheckDetail } from './calcTrace'

export type TraceTargetType = 'step' | 'check'
export type TraceTargetStatus = 'pass' | 'fail' | 'confirmed' | 'info'

export interface TraceTarget {
  type: TraceTargetType
  key: string
  label: string
  status: TraceTargetStatus
}

/**
 * 输入符号 → 计算书步骤 / 校核明细 的索引。
 *
 * 只登记带 `inputSymbol` 的符号；同一个符号在一个步骤/校核里出现多次只记一次。
 * 步骤按计算书顺序在前，校核按页面顺序在后，菜单展示顺序稳定。
 */
export function useTraceIndex(
  steps: () => readonly CalcStep[],
  checks: () => readonly CheckDetail[],
) {
  const index = computed(() => {
    const map = new Map<string, TraceTarget[]>()

    const add = (inputSymbol: string | undefined, target: TraceTarget) => {
      if (!inputSymbol) return
      const list = map.get(inputSymbol) ?? []
      if (list.some((item) => item.type === target.type && item.key === target.key)) return
      list.push(target)
      map.set(inputSymbol, list)
    }

    for (const step of steps()) {
      const target: TraceTarget = {
        type: 'step',
        key: step.key,
        label: stepLabelOf(step),
        status: step.pass === false ? 'fail' : step.pass === true ? 'pass' : 'info',
      }
      for (const symbol of step.symbols) add(symbol.inputSymbol, target)
    }

    for (const check of checks()) {
      const target: TraceTarget = {
        type: 'check',
        key: check.key,
        label: check.label,
        status: check.confirmed ? 'confirmed' : check.pass ? 'pass' : 'fail',
      }
      for (const symbol of check.symbols) add(symbol.inputSymbol, target)
    }

    return map
  })

  function targetsFor(symbol: string): TraceTarget[] {
    return index.value.get(symbol) ?? []
  }

  return { targetsFor }
}
