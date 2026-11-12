import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/**
 * 工作台可用高度：从工作台文档顶部到视口底部，再留一点底部间距。
 * 纯函数，便于单测；组件里只负责把结果写到 CSS 变量。
 */
export function availableWorkbenchHeight(
  documentTop: number,
  viewportHeight: number,
  gap = 16,
  minHeight = 380,
): number {
  if (!Number.isFinite(documentTop) || !Number.isFinite(viewportHeight)) return minHeight
  return Math.max(minHeight, Math.round(viewportHeight - documentTop - Math.max(0, gap)))
}

export interface UseSheetViewportOptions {
  workbenchRef: Ref<HTMLElement | null>
  minHeight?: number
  gap?: number
}

/**
 * 让工作台高度始终贴合当前窗口，而不是用 `100vh - 固定值` 猜。
 *
 * 只在窗口尺寸、字体加载、布局模式变化时重算；高度是“文档位置”而不是
 * “当前滚动位置”，所以页面滚动时高度不会跳。
 */
export function useSheetViewport(options: UseSheetViewportOptions) {
  const { workbenchRef, minHeight = 380, gap = 16 } = options
  const workbenchHeight = ref(0)
  let frame = 0

  function measure(): void {
    const element = workbenchRef.value
    if (!element) return
    const top = element.getBoundingClientRect().top + window.scrollY
    workbenchHeight.value = availableWorkbenchHeight(top, window.innerHeight, gap, minHeight)
  }

  function refresh(): void {
    window.cancelAnimationFrame(frame)
    frame = window.requestAnimationFrame(measure)
  }

  const workbenchStyle = computed<Record<string, string>>(() =>
    workbenchHeight.value > 0
      ? { '--workbench-h': `${workbenchHeight.value}px` }
      : ({} as Record<string, string>),
  )

  onMounted(() => {
    window.addEventListener('resize', refresh, { passive: true })
    window.visualViewport?.addEventListener('resize', refresh, { passive: true })
    if (document.fonts?.ready) {
      void document.fonts.ready.then(refresh).catch(() => {
        /* 字体加载失败时忽略 */
      })
    }
    refresh()
  })

  onBeforeUnmount(() => {
    window.cancelAnimationFrame(frame)
    window.removeEventListener('resize', refresh)
    window.visualViewport?.removeEventListener('resize', refresh)
  })

  return { workbenchHeight, workbenchStyle, measure: refresh }
}
