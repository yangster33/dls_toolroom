/**
 * 画布视图变换：缩放 / 平移 / 适应。
 *
 * 缩放默认以光标位置为锚点：光标下的世界坐标在缩放前后保持不动。
 * 视图始终以 base（房间包围盒 + 边距）为基准居中，再叠加 pan 偏移。
 */
import { computed, ref } from 'vue'

export interface ViewBase {
  x: number
  y: number
  w: number
  h: number
}

export const MIN_ZOOM = 0.15
export const MAX_ZOOM = 8

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

/** 给定基准、当前缩放/平移与锚点，算出让锚点不动的下一组 pan。纯函数，便于单测。 */
export function anchoredPan(
  base: ViewBase,
  zoom: number,
  nextZoom: number,
  pan: { x: number; y: number },
  anchor: { x: number; y: number },
): { x: number; y: number } {
  const z = clampZoom(nextZoom)
  const w0 = base.w / zoom
  const h0 = base.h / zoom
  const x0 = base.x + (base.w - w0) / 2 + pan.x
  const y0 = base.y + (base.h - h0) / 2 + pan.y
  const tx = (anchor.x - x0) / w0
  const ty = (anchor.y - y0) / h0
  const w1 = base.w / z
  const h1 = base.h / z
  const x1 = anchor.x - tx * w1
  const y1 = anchor.y - ty * h1
  return {
    x: x1 - (base.x + (base.w - w1) / 2),
    y: y1 - (base.y + (base.h - h1) / 2),
  }
}

export function useViewport(getBase: () => ViewBase) {
  const zoom = ref(1)
  const panX = ref(0)
  const panY = ref(0)

  const viewRect = computed(() => {
    const base = getBase()
    const w = base.w / zoom.value
    const h = base.h / zoom.value
    return {
      x: base.x + (base.w - w) / 2 + panX.value,
      y: base.y + (base.h - h) / 2 + panY.value,
      w,
      h,
    }
  })

  /** 缩放到指定倍率；传 anchor（世界坐标）则锚点不动。 */
  function zoomTo(nextZoom: number, anchor?: { x: number; y: number }): void {
    const z = clampZoom(nextZoom)
    if (!anchor) {
      zoom.value = z
      return
    }
    const pan = anchoredPan(getBase(), zoom.value, z, { x: panX.value, y: panY.value }, anchor)
    zoom.value = z
    panX.value = pan.x
    panY.value = pan.y
  }

  function zoomAtWorld(world: { x: number; y: number }, factor: number): void {
    zoomTo(zoom.value * factor, world)
  }

  /** 以视图中心缩放（工具栏 +/−）。 */
  function zoomBy(factor: number): void {
    zoomTo(zoom.value * factor)
  }

  /** 按屏幕像素平移；scale 为“世界单位 / 屏幕像素”。 */
  function panByScreen(dx: number, dy: number, scale: number): void {
    panX.value += dx * scale
    panY.value += dy * scale
  }

  function reset(): void {
    zoom.value = 1
    panX.value = 0
    panY.value = 0
  }

  return { zoom, panX, panY, viewRect, zoomTo, zoomAtWorld, zoomBy, panByScreen, reset }
}
