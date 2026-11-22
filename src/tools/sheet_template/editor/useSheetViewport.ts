/**
 * 预览视口：缩放、适应窗口、聚焦图签与滚动容器引用。
 *
 * 唯一持有 DOM 引用的编辑器模块；画布的滚轮/平移手势由页面 composable 处理。
 */
import { computed, nextTick, ref, type Ref } from 'vue'
import type { SheetDocument } from '../model/types/model'

export function useSheetViewport(options: { doc: Ref<SheetDocument> }) {
  const { doc } = options
  const zoom = ref(1)
  const fitMode = ref(true)
  const canvasScrollRef = ref<HTMLDivElement | null>(null)

  const zoomLabel = computed(() => (fitMode.value ? '适应' : `${Math.round(zoom.value * 100)}%`))

  function currentFitZoom(): number {
    const element = canvasScrollRef.value
    if (!element) return 1
    const width = Math.max(1, element.clientWidth - 28)
    const height = Math.max(1, element.clientHeight - 28)
    const paper = doc.value.template.paper
    if (!paper.width || !paper.height) return 1
    const scale = Math.min(width / paper.width, height / paper.height)
    return Math.max(0.1, Math.min(2.5, (paper.width * scale) / width))
  }

  function setZoom(next: number): void {
    fitMode.value = false
    zoom.value = Math.min(3, Math.max(0.2, Math.round(next * 100) / 100))
  }

  function adjustZoom(delta: number): void {
    setZoom((fitMode.value ? currentFitZoom() : zoom.value) + delta)
  }

  function fitToWindow(): void {
    fitMode.value = true
  }

  function focusTitleBlock(): void {
    fitMode.value = false
    zoom.value = 2.2
    nextTick(() => {
      window.setTimeout(() => {
        const element = canvasScrollRef.value
        if (!element) return
        element.scrollTo({
          left: element.scrollWidth,
          top: element.scrollHeight,
          behavior: 'smooth',
        })
      }, 240)
    })
  }

  return {
    zoom,
    fitMode,
    canvasScrollRef,
    zoomLabel,
    currentFitZoom,
    setZoom,
    adjustZoom,
    fitToWindow,
    focusTitleBlock,
  }
}
