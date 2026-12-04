import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Router } from 'vue-router'

type UpdateFn = () => Promise<unknown> | unknown

interface TransitionStub {
  ready: Promise<void>
  updateCallbackDone: Promise<void>
  finished: Promise<void>
  skipTransition: () => void
}

function deferred() {
  let resolve!: () => void
  let reject!: (error?: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/**
 * 模拟浏览器的 startViewTransition：会立即执行 update 回调（这是真实行为），
 * 并允许测试控制 finished 的完成时机。
 */
function createTransitionSpy(options: { autoFinish?: boolean; finishWhen?: Promise<void> } = {}) {
  const calls: { kind: string | undefined; update: UpdateFn }[] = []
  const spy = vi.fn((update: UpdateFn): TransitionStub => {
    calls.push({ kind: document.documentElement.dataset.vtKind, update })
    void update()
    const finished =
      options.finishWhen ?? (options.autoFinish === false ? deferred().promise : Promise.resolve())
    return {
      ready: Promise.resolve(),
      updateCallbackDone: Promise.resolve(),
      finished,
      skipTransition: vi.fn(),
    }
  })
  return { spy, calls }
}

function createFakeRouter(currentPath = '/') {
  const push = vi.fn((_to?: unknown) => Promise.resolve())
  const replace = vi.fn((_to?: unknown) => Promise.resolve())
  const router = {
    push,
    replace,
    resolve: (to: unknown) => ({
      path: typeof to === 'string' ? to : ((to as { path?: string }).path ?? '/'),
    }),
    currentRoute: { value: { path: currentPath } },
    beforeEach: vi.fn(),
  }
  return { router, push }
}

function stubViewTransition(spy: unknown) {
  ;(document as unknown as Record<string, unknown>).startViewTransition = spy
}

function cleanup() {
  delete (document as unknown as Record<string, unknown>).startViewTransition
  document.documentElement.removeAttribute('data-motion')
  document.documentElement.removeAttribute('data-vt-kind')
  document.documentElement.removeAttribute('data-navdir')
  document.documentElement.removeAttribute('data-booted')
  document.documentElement.classList.remove('is-theme-switching')
  document.documentElement.style.removeProperty('--vt-x')
  document.documentElement.style.removeProperty('--vt-y')
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('resolveMotionMode', () => {
  it('按支持能力与动效偏好降级', async () => {
    vi.resetModules()
    const { resolveMotionMode } = await import('../usePageMotion')
    expect(resolveMotionMode(true, false)).toBe('view-transition')
    expect(resolveMotionMode(false, false)).toBe('css')
    expect(resolveMotionMode(true, true)).toBe('none')
    expect(resolveMotionMode(false, true)).toBe('none')
  })
})

describe('usePageMotion', () => {
  beforeEach(() => {
    cleanup()
    vi.resetModules()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('无 View Transitions 时，主题切换降级为纸面置换并自动清理', async () => {
    vi.useFakeTimers()
    const { transitionTheme } = await import('../usePageMotion')
    const apply = vi.fn()

    transitionTheme(apply)

    expect(apply).toHaveBeenCalledTimes(1)
    expect(document.documentElement.classList.contains('is-theme-switching')).toBe(true)

    vi.advanceTimersByTime(600)
    expect(document.documentElement.classList.contains('is-theme-switching')).toBe(false)
  })

  it('支持 View Transitions 时，导航与主题切换各自设置正确的转场类型', async () => {
    const { spy, calls } = createTransitionSpy()
    stubViewTransition(spy)
    const { router } = createFakeRouter('/')
    const { initPageMotion, transitionTheme } = await import('../usePageMotion')
    initPageMotion(router as unknown as Router)

    expect(document.documentElement.dataset.motion).toBe('view-transition')

    await router.push('/tools')
    expect(calls[0]?.kind).toBe('nav')
    // 让 finished 的回调先跑完，避免影响下一次判断
    await flush()

    const apply = vi.fn()
    transitionTheme(apply, { scale: 'family', origin: { x: 12, y: 34 } })
    expect(calls[1]?.kind).toBe('theme')
    expect(document.documentElement.style.getPropertyValue('--vt-x')).toBe('12px')
    expect(document.documentElement.style.getPropertyValue('--vt-y')).toBe('34px')
    await flush()
    expect(apply).toHaveBeenCalledTimes(1)
    // 转场结束后遮罩起点被清掉，不会影响后续切换
    expect(document.documentElement.style.getPropertyValue('--vt-x')).toBe('')
  })

  it('同家族明暗切换走轻量档', async () => {
    const { spy, calls } = createTransitionSpy()
    stubViewTransition(spy)
    const { router } = createFakeRouter('/')
    const { initPageMotion, transitionTheme } = await import('../usePageMotion')
    initPageMotion(router as unknown as Router)

    transitionTheme(vi.fn(), { scale: 'mode' })
    expect(calls[0]?.kind).toBe('theme-light')
    await flush()
  })

  it('只有 query 变化时不播放转场', async () => {
    const { spy } = createTransitionSpy()
    stubViewTransition(spy)
    const { router } = createFakeRouter('/tools')
    const { initPageMotion } = await import('../usePageMotion')
    initPageMotion(router as unknown as Router)

    await router.push({ path: '/tools', query: { prof: 'wireless' } })
    expect(spy).not.toHaveBeenCalled()

    await router.push('/about')
    expect(spy).toHaveBeenCalledTimes(1)
    await flush()
  })

  it('转场进行中不叠加第二次 View Transition', async () => {
    const finished = deferred()
    const { spy } = createTransitionSpy({ finishWhen: finished.promise })
    stubViewTransition(spy)
    const { router } = createFakeRouter('/')
    const { initPageMotion } = await import('../usePageMotion')
    initPageMotion(router as unknown as Router)

    await router.push('/tools')
    expect(spy).toHaveBeenCalledTimes(1)

    // 第一次转场还没结束，第二次导航直接放行
    await router.push('/about')
    expect(spy).toHaveBeenCalledTimes(1)

    finished.resolve()
    await flush()

    await router.push('/donate')
    expect(spy).toHaveBeenCalledTimes(2)
    await flush()
  })

  it('减少动效时落到 none 档且不启动转场', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('(prefers-reduced-motion: reduce)'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    const { spy } = createTransitionSpy()
    stubViewTransition(spy)
    const { router } = createFakeRouter('/')
    const { initPageMotion, transitionTheme } = await import('../usePageMotion')
    initPageMotion(router as unknown as Router)

    expect(document.documentElement.dataset.motion).toBe('none')

    const apply = vi.fn()
    transitionTheme(apply)
    expect(apply).toHaveBeenCalledTimes(1)
    expect(document.documentElement.classList.contains('is-theme-switching')).toBe(false)
    expect(spy).not.toHaveBeenCalled()

    await router.push('/tools')
    expect(spy).not.toHaveBeenCalled()
  })

  it('导航后为深层页面写入 back 方向标记', async () => {
    stubViewTransition(createTransitionSpy().spy)
    const { router } = createFakeRouter('/tools')
    const { initPageMotion } = await import('../usePageMotion')
    initPageMotion(router as unknown as Router)

    const guard = vi.mocked(router.beforeEach).mock.calls[0]?.[0] as (
      to: unknown,
      from: unknown,
    ) => void
    expect(guard).toBeTypeOf('function')

    guard({ meta: { depth: 1 } }, { meta: { depth: 2 } })
    expect(document.documentElement.dataset.navdir).toBe('back')

    guard({ meta: { depth: 2 } }, { meta: { depth: 1 } })
    expect(document.documentElement.dataset.navdir).toBe('forward')

    await flush()
  })
})
