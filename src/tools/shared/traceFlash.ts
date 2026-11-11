/** 定位后的短暂高亮；`is-located` 样式在 calc-trace.css。 */
export function flashElement(element: Element | null): void {
  if (!(element instanceof HTMLElement)) return
  element.classList.remove('is-located')
  // 强制重排，确保连续定位同一目标时动画会重新播放
  void element.offsetWidth
  element.classList.add('is-located')
  window.setTimeout(() => element.classList.remove('is-located'), 1400)
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  )
}

export function scrollToElement(
  element: Element | null,
  block: ScrollLogicalPosition = 'center',
): void {
  element?.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block,
  })
}
