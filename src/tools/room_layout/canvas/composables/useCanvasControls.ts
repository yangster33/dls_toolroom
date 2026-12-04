/* eslint-disable @typescript-eslint/no-explicit-any */
/** 画布视图控制：适应/缩放/输入尺寸/键盘。 */
import { watch } from 'vue'

export function useCanvasControls(d: Record<string, any>) {
  const {
    closeAcPipe,
    closeOutline,
    closeTray,
    contentBox,
    contentBoxFromScene,
    draftOutline,
    draftTray,
    drag,
    emit,
    hoverPoint,
    isPolygonTool,
    measurePoints,
    props,
    snapMarker,
    svgRef,
    typedLength,
    viewport,
  } = d

  function freezeBase(): void {
    contentBox.value = contentBoxFromScene()
  }

  function fit(): void {
    freezeBase()
    viewport.reset()
  }

  function zoomBy(factor: number): void {
    viewport.zoomBy(factor)
  }

  /** 直接距离输入：以最后一点为基准，沿当前鼠标方向（正交开启时吸附主轴）落下一段实测长度。 */
  function commitTypedSegment(): void {
    const length = Number.parseFloat(typedLength.value)
    typedLength.value = ''
    if (!Number.isFinite(length) || length <= 0) return
    const polygon = isPolygonTool.value
    const points = polygon ? draftOutline.value : draftTray.value
    const last = points[points.length - 1]
    if (!last) return
    const target = hoverPoint.value ?? last
    let dx = target.x - last.x
    let dy = target.y - last.y
    if (props.ortho) {
      if (Math.abs(dx) >= Math.abs(dy)) dy = 0
      else dx = 0
    }
    const distance = Math.hypot(dx, dy)
    if (distance < 1e-6) return
    const next = {
      x: Math.round(last.x + (dx / distance) * length),
      y: Math.round(last.y + (dy / distance) * length),
    }
    if (polygon) draftOutline.value = [...draftOutline.value, next]
    else draftTray.value = [...draftTray.value, next]
  }

  function onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
    const drawingChain = isPolygonTool.value || props.tool === 'draw-tray'
    // 直接距离输入：绘制中敲数字（支持小数点），回车按该长度落下一段
    if (
      drawingChain &&
      /^[0-9.]$/.test(event.key) &&
      (draftOutline.value.length || draftTray.value.length)
    ) {
      event.preventDefault()
      typedLength.value = `${typedLength.value}${event.key}`.slice(0, 8)
      return
    }
    if (drawingChain && event.key === 'Backspace' && typedLength.value) {
      event.preventDefault()
      typedLength.value = typedLength.value.slice(0, -1)
      return
    }
    if (event.key === 'Escape') {
      typedLength.value = ''
      draftOutline.value = []
      drag.value = null
      snapMarker.value = null
      measurePoints.value = []
      return
    }
    if (event.key === 'Enter') {
      if (drawingChain && typedLength.value) {
        event.preventDefault()
        commitTypedSegment()
        return
      }
      if (isPolygonTool.value) closeOutline()
      if (props.tool === 'draw-tray') closeTray()
      if (props.tool === 'draw-ac-pipe') closeAcPipe()
      return
    }
    if (event.key === 'Backspace' && isPolygonTool.value && draftOutline.value.length) {
      draftOutline.value = draftOutline.value.slice(0, -1)
      event.preventDefault()
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      emit('delete-selection')
    }
  }

  watch(
    () => props.tool,
    () => {
      typedLength.value = ''
      draftOutline.value = []
      draftTray.value = []
      drag.value = null
      measurePoints.value = []
    },
  )

  /** 图例点击：命中的图元闪烁两下（同键连点也重播）。 */
  watch(
    () => props.flash,
    (value) => {
      if (!value) return
      const root = svgRef.value as SVGSVGElement | null
      if (!root) return
      const nodes = Array.from(root.querySelectorAll<SVGElement>(`[data-legend="${value.key}"]`))
      for (const node of nodes) {
        node.classList.remove('is-flashing')
        void node.getBoundingClientRect()
        node.classList.add('is-flashing')
        window.setTimeout(() => node.classList.remove('is-flashing'), 1000)
      }
    },
    { deep: true },
  )

  return { freezeBase, fit, zoomBy, commitTypedSegment, onKeyDown }
}
