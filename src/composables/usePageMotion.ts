/**
 * usePageMotion.ts
 * 页面转场与主题切换的运行时调度。
 *
 * 三档（写在 html[data-motion]，由 index.html 内联脚本首帧前给出）：
 *   view-transition —— 原生 View Transitions，根快照遮罩揭示；
 *   css             —— 页面淡入位移 + 主题"纸面置换"；
 *   none            —— 关闭全部动效（prefers-reduced-motion）。
 *
 * 为什么把导航包装在 router 实例上而不是改模板：
 *   站内既有 <router-link>，也有 9 处 router.push/replace；RoleLink 内部调用的
 *   就是实例方法，包装一次即可全覆盖。反过来，若在模板上加 vue-router 的
 *   view-transition 属性，会与这里的包装嵌套调用 startViewTransition
 *   （后一次会中断前一次，表现为"偶发没有动画"）。所以模板层不要用那个属性。
 *
 * 为什么只对根快照加遮罩、不给页面单独命名：
 *   给 .page-shell 命名会生成一张整页大小的快照位图，长页面（选型/图签）容易
 *   触到浏览器的快照尺寸上限；同时命名组的默认动画会在不同高度的页面之间拉伸。
 *   根快照是视口大小，开销稳定，且图框在两张快照里像素一致，看起来完全静止。
 */
import { nextTick, ref, type Ref } from 'vue'
import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'
import { logger } from '@/utils/logger'

export type MotionMode = 'view-transition' | 'css' | 'none'

export interface ThemeTransitionOptions {
  /** 遮罩扩散起点（视口坐标），通常取主题切换按钮的中心 */
  origin?: { x: number; y: number }
  /** family：跨家族（仪式）；mode：同家族明暗切换（轻量） */
  scale?: 'family' | 'mode'
}

interface ViewTransitionLike {
  ready: Promise<void>
  updateCallbackDone: Promise<void>
  finished: Promise<void>
  skipTransition: () => void
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => Promise<unknown> | unknown) => ViewTransitionLike
}

type NavigateFn = (to: RouteLocationRaw) => Promise<unknown>

/** 纸面置换覆盖层的存活时间，略长于 CSS 动画（240ms 淡出 + 余量） */
const PAPER_SWAP_MS = 480

const motionMode = ref<MotionMode>('css')
const motionRunning = ref(false)
const themeSwitching = ref(false)

let initialized = false
let paperSwapTimer: ReturnType<typeof setTimeout> | null = null
let reduceQuery: MediaQueryList | null = null

function rootEl(): HTMLElement {
  return document.documentElement
}

function hasViewTransition(doc: Document = document): boolean {
  return typeof (doc as DocumentWithViewTransition).startViewTransition === 'function'
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * 纯函数：决定当前环境该走哪一档。抽出来便于单测。
 */
export function resolveMotionMode(
  supportsViewTransition: boolean,
  reducedMotion: boolean,
): MotionMode {
  if (reducedMotion) return 'none'
  return supportsViewTransition ? 'view-transition' : 'css'
}

function syncMotionMode(): void {
  motionMode.value = resolveMotionMode(hasViewTransition(), prefersReducedMotion())
  if (typeof document !== 'undefined') {
    rootEl().setAttribute('data-motion', motionMode.value)
  }
}

/**
 * 初始化：在 app.mount 之前调用。重复调用无副作用。
 */
export function initPageMotion(router: Router): void {
  if (initialized) return
  initialized = true
  if (typeof document === 'undefined') return

  syncMotionMode()
  patchNavigation(router)
  installNavDirection(router)
  installRoutePrefetch(router)
  watchSystemMotion()
  markBooted()
}

export interface PageMotionApi {
  mode: Ref<MotionMode>
  running: Ref<boolean>
  themeSwitching: Ref<boolean>
  transitionTheme: (fn: () => void, options?: ThemeTransitionOptions) => void
}

export function usePageMotion(): PageMotionApi {
  return {
    mode: motionMode,
    running: motionRunning,
    themeSwitching,
    transitionTheme,
  }
}

/**
 * 带转场地切换主题。fn 内部只负责改状态（ThemeProvider.setFamily / setMode），
 * 动画与降级都在这里决定。
 */
export function transitionTheme(fn: () => void, options: ThemeTransitionOptions = {}): void {
  if (typeof document === 'undefined') {
    safeRun(fn)
    return
  }

  const root = rootEl()
  const scale = options.scale ?? 'family'

  // 不支持 VT 或已关闭动效：不叠加任何遮罩
  if (motionMode.value !== 'view-transition' || !hasViewTransition()) {
    if (motionMode.value === 'css') beginPaperSwap(root)
    safeRun(fn)
    if (motionMode.value === 'css') endPaperSwapLater(root)
    return
  }

  // 并发规则：转场进行中时让路，只切状态不做仪式
  if (motionRunning.value) {
    safeRun(fn)
    return
  }

  applyOrigin(options.origin)
  startViewTransition(scale === 'mode' ? 'theme-light' : 'theme', () => {
    safeRun(fn)
    return nextTick()
  })
}

// ---------------------------------------------------------------------------
// 内部实现
// ---------------------------------------------------------------------------

function patchNavigation(router: Router): void {
  const rawPush = router.push.bind(router) as NavigateFn
  const rawReplace = router.replace.bind(router) as NavigateFn

  const wrap =
    (raw: NavigateFn): NavigateFn =>
    (to) => {
      if (!shouldAnimateNavigation(router, to)) return raw(to)
      const navigation = raw(to)
      startViewTransition('nav', () => navigation.then(() => nextTick()))
      return navigation
    }

  router.push = wrap(rawPush) as Router['push']
  router.replace = wrap(rawReplace) as Router['replace']
}

function shouldAnimateNavigation(router: Router, to: RouteLocationRaw): boolean {
  if (motionMode.value !== 'view-transition') return false
  if (motionRunning.value) return false

  let resolved
  try {
    resolved = router.resolve(to)
  } catch {
    return false
  }
  // 只有 query / hash 变化时不换页，不播转场
  return resolved.path !== router.currentRoute.value.path
}

function installNavDirection(router: Router): void {
  router.beforeEach((to, from) => {
    if (typeof document === 'undefined') return
    rootEl().setAttribute('data-navdir', depthOf(to) < depthOf(from) ? 'back' : 'forward')
  })
}

function depthOf(route: RouteLocationNormalized): number {
  const depth = route.meta.depth
  return typeof depth === 'number' ? depth : 0
}

/**
 * 链接悬停 / 聚焦时预取目标路由的懒加载 chunk。
 *
 * 转场动画要等目标页完成首次渲染才开始（View Transitions 的 update 回调语义），
 * chunk 还在路上时点击，会先出现一段"旧页面静止"的空白。提前把 chunk 拉下来，
 * 这段空白可以从 140ms 量级压到几十毫秒。
 * 只处理站内绝对路径；重复悬停同一链接只触发一次。
 */
function installRoutePrefetch(router: Router): void {
  const warmed = new Set<string>()

  const warm = (href: string): void => {
    if (!href.startsWith('/') || href.startsWith('//') || warmed.has(href)) return
    warmed.add(href)

    let resolved
    try {
      resolved = router.resolve(href)
    } catch {
      return
    }

    for (const record of resolved.matched) {
      const components = record.components
      if (!components) continue
      for (const value of Object.values(components)) {
        // 懒加载路由的 components 是 loader 函数；vue-router 自己也是这么判断的
        if (typeof value === 'function') {
          void Promise.resolve((value as () => Promise<unknown>)()).catch(() => undefined)
        }
      }
    }
  }

  const onIntent = (event: Event): void => {
    const target = event.target
    if (!(target instanceof Element)) return
    const href = target.closest('a[href]')?.getAttribute('href')
    if (href) warm(href)
  }

  document.addEventListener('pointerover', onIntent, { passive: true })
  document.addEventListener('pointerdown', onIntent, { passive: true })
  document.addEventListener('focusin', onIntent, { passive: true })
}

function startViewTransition(
  kind: 'nav' | 'theme' | 'theme-light',
  update: () => Promise<unknown>,
): void {
  const doc = document as DocumentWithViewTransition
  if (!doc.startViewTransition) return

  const root = rootEl()
  const isTheme = kind !== 'nav'
  root.setAttribute('data-vt-kind', kind)

  try {
    const transition = doc.startViewTransition(update)
    motionRunning.value = true
    if (isTheme) themeSwitching.value = true

    // 更新回调失败时导航会被中止，避免 unhandled rejection
    void transition.updateCallbackDone.catch(() => undefined)

    const finish = (): void => {
      motionRunning.value = false
      themeSwitching.value = false
      root.removeAttribute('data-vt-kind')
      if (isTheme) clearOrigin()
      else focusPageAfterNavigation()
    }

    transition.finished.then(finish, finish)
  } catch (error) {
    motionRunning.value = false
    themeSwitching.value = false
    root.removeAttribute('data-vt-kind')
    if (isTheme) clearOrigin()
    logger.warn('[usePageMotion] View Transition 启动失败', error)
  }
}

/**
 * 导航完成后，如果焦点落在了 body（被点掉的链接已卸载），把焦点交给新页面，
 * 读屏顺序不断裂；键盘用户点侧栏链接时焦点仍在链接上，这里不抢。
 */
function focusPageAfterNavigation(): void {
  if (typeof document === 'undefined') return
  const active = document.activeElement
  if (active && active !== document.body) return
  document.querySelector<HTMLElement>('.page-shell')?.focus({ preventScroll: true })
}

function applyOrigin(origin?: { x: number; y: number }): void {
  const root = rootEl()
  if (!origin) {
    root.style.removeProperty('--vt-x')
    root.style.removeProperty('--vt-y')
    return
  }
  root.style.setProperty('--vt-x', `${Math.round(origin.x)}px`)
  root.style.setProperty('--vt-y', `${Math.round(origin.y)}px`)
}

function clearOrigin(): void {
  const root = rootEl()
  root.style.removeProperty('--vt-x')
  root.style.removeProperty('--vt-y')
}

function beginPaperSwap(root: HTMLElement): void {
  root.classList.add('is-theme-switching')
}

function endPaperSwapLater(root: HTMLElement): void {
  if (paperSwapTimer) clearTimeout(paperSwapTimer)
  paperSwapTimer = setTimeout(() => {
    root.classList.remove('is-theme-switching')
    paperSwapTimer = null
  }, PAPER_SWAP_MS)
}

function safeRun(fn: () => void): void {
  try {
    fn()
  } catch (error) {
    logger.error('[usePageMotion] 主题切换回调失败', error)
  }
}

function watchSystemMotion(): void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
  reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduceQuery.addEventListener?.('change', syncMotionMode)
}

/** 首帧之后才允许播放页面转场，避免刷新时重放一次进场 */
function markBooted(): void {
  const mark = (): void => {
    rootEl().setAttribute('data-booted', '')
  }
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(mark))
  } else {
    mark()
  }
}
