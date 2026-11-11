import { inject, provide, type InjectionKey, type Ref } from 'vue'
import type { TraceTarget } from './useTraceIndex'
import { useTraceIndex } from './useTraceIndex'
import { flashElement, scrollToElement } from './traceFlash'
import type { CalcStep, CheckDetail } from './calcTrace'

export interface TraceNavigation {
  targetsFor(symbol: string): TraceTarget[]
  locateTarget(target: TraceTarget): void
  locateInput(symbol: string): void
  previewSymbol(symbol: string): void
  clearPreview(): void
}

interface TraceNavigationSources {
  inputRoot: () => HTMLElement | null
  calcBook: () => { openStep(key: string): void } | null
  checkList: () => { openCheck(key: string): void } | null
  steps: () => readonly CalcStep[]
  checks: () => readonly CheckDetail[]
  activeSymbol: Ref<string>
}

export const TRACE_NAVIGATION_KEY: InjectionKey<TraceNavigation> = Symbol('trace-navigation')

export function provideTraceNavigation(navigation: TraceNavigation): void {
  provide(TRACE_NAVIGATION_KEY, navigation)
}

export function injectTraceNavigation(): TraceNavigation | null {
  return inject(TRACE_NAVIGATION_KEY, null)
}

export function useTraceNavigation(sources: TraceNavigationSources): TraceNavigation {
  const { targetsFor } = useTraceIndex(sources.steps, sources.checks)

  function locateTarget(target: TraceTarget) {
    if (target.type === 'step') sources.calcBook()?.openStep(target.key)
    else sources.checkList()?.openCheck(target.key)
  }

  function locateInput(symbol: string) {
    const root = sources.inputRoot()
    if (!root) return

    const candidates = Array.from(root.querySelectorAll<HTMLElement>('[data-symbol]')).filter(
      (element) => element.dataset.symbol === symbol && element.getClientRects().length > 0,
    )
    const target = candidates[0]
    if (!target) return

    scrollToElement(target)
    flashElement(target)

    const focusable = target.matches('input, select, textarea')
      ? target
      : target.querySelector<HTMLElement>('input, select, textarea, button')
    focusable?.focus({ preventScroll: true })
  }

  function previewSymbol(symbol: string) {
    sources.activeSymbol.value = symbol
  }

  function clearPreview() {
    sources.activeSymbol.value = ''
  }

  return {
    targetsFor,
    locateTarget,
    locateInput,
    previewSymbol,
    clearPreview,
  }
}
