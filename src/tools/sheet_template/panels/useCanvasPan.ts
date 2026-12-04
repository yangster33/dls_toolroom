/**
 * 预览画布的滚轮缩放与左键平移（仅图纸预览页签）。
 */
import { nextTick, ref, type Ref } from 'vue'

export interface CanvasPanOptions {
  canvasScrollRef: Ref<HTMLDivElement | null>
  zoom: Ref<number>
  fitMode: Ref<boolean>
  currentFitZoom: () => number
  setZoom: (next: number) => void
}

export function useCanvasPan(options: CanvasPanOptions) {
  const { canvasScrollRef, zoom, fitMode, currentFitZoom, setZoom } = options
  const isPanning = ref(false)
  let panState: {
    pointerId: number
    startX: number
    startY: number
    left: number
    top: number
  } | null = null

  function onCanvasWheel(event: WheelEvent): void {
    const element = canvasScrollRef.value
    if (!element || !event.deltaY) return
    const rect = element.getBoundingClientRect()
    const offsetX = event.clientX - rect.left
    const offsetY = event.clientY - rect.top
    const beforeWidth = Math.max(1, element.scrollWidth)
    const beforeHeight = Math.max(1, element.scrollHeight)
    const ratioX = (element.scrollLeft + offsetX) / beforeWidth
    const ratioY = (element.scrollTop + offsetY) / beforeHeight
    const base = fitMode.value ? currentFitZoom() : zoom.value
    const factor = Math.exp(-event.deltaY * 0.0015)
    setZoom(base * factor)
    nextTick(() => {
      element.scrollLeft = ratioX * element.scrollWidth - offsetX
      element.scrollTop = ratioY * element.scrollHeight - offsetY
    })
  }

  function onCanvasPanStart(event: PointerEvent): void {
    if (event.button !== 0) return
    const element = canvasScrollRef.value
    if (!element) return
    panState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
    }
    isPanning.value = true
    element.setPointerCapture?.(event.pointerId)
    window.addEventListener('pointermove', onCanvasPanMove)
    window.addEventListener('pointerup', onCanvasPanEnd, { once: true })
    window.addEventListener('pointercancel', onCanvasPanEnd, { once: true })
  }

  function onCanvasPanMove(event: PointerEvent): void {
    const element = canvasScrollRef.value
    const state = panState
    if (!element || !state) return
    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return
    event.preventDefault()
    element.scrollLeft = state.left - dx
    element.scrollTop = state.top - dy
  }

  function onCanvasPanEnd(): void {
    window.removeEventListener('pointermove', onCanvasPanMove)
    window.removeEventListener('pointerup', onCanvasPanEnd)
    window.removeEventListener('pointercancel', onCanvasPanEnd)
    const element = canvasScrollRef.value
    if (element && panState) {
      try {
        element.releasePointerCapture?.(panState.pointerId)
      } catch {
        /* 指针已释放 */
      }
    }
    panState = null
    isPanning.value = false
  }

  return { isPanning, onCanvasWheel, onCanvasPanStart }
}
