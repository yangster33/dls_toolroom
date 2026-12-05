/* eslint-disable @typescript-eslint/no-explicit-any */
import { onBeforeUnmount, onMounted } from 'vue'

/** 画布挂载：键盘监听、尺寸测量、ResizeObserver。 */
export function useCanvasLifecycle(d: Record<string, any>) {
  const { onKeyDown, measureCanvas, freezeBase, rootRef } = d
  let resizeObserver: ResizeObserver | null = null

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    measureCanvas()
    freezeBase()
    if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
      // 只重新量尺寸：基准由 withAspect 按新宽高比扩展，zoom/pan 与内容中心都不动
      resizeObserver = new ResizeObserver(() => measureCanvas())
      resizeObserver.observe(rootRef.value)
    }
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeyDown)
    resizeObserver?.disconnect()
    resizeObserver = null
  })
}
