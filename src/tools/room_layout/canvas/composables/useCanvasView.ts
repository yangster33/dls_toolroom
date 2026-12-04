/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 画布视图：内容框、平移缩放、屏幕尺度、网格。 */
import { computed, ref, watch } from 'vue'
import type { Point } from '../../types'
import { renderGridStep } from '../../model/grid'
import { createScreenSpace, screenScaleOf } from '../screenScale'
import { contentBoxOf, contentOverflows, withAspect, type ViewBoxRect } from '../viewMath'
import { useViewport } from '../useViewport'
import { pointsAttr, polygonPath } from '../geometry/primitives'

export function useCanvasView(props: any, emit: any, d: Record<string, any>) {
  const {
    canvasSize,
    levelWallThickness,
    activeOutline,
    draftOutline,
    draftTray,
    hoverPoint,
    pointsAttr,
    polygonPath,
    contentBoxOf,
    contentOverflows,
    withAspect,
    useViewport,
    createScreenSpace,
    screenScaleOf,
    renderGridStep,
    snapGrid,
  } = d
  const canvasAspect = computed(() =>
    canvasSize.value.w > 0 && canvasSize.value.h > 0
      ? canvasSize.value.w / canvasSize.value.h
      : null,
  )

  /** 冻结的内容范围：只在挂载 / 切楼层 / 点"适应" / 换文档时更新。 */
  const contentBox = ref<ViewBoxRect | null>(null)

  function contentBoxFromScene(): ViewBoxRect {
    const bbox = props.scene.bbox
    const width = bbox.width > 0 ? bbox.width : 12000
    const height = bbox.height > 0 ? bbox.height : 8000
    return contentBoxOf({ ...bbox, width, height })
  }

  /**
   * 视图基准 = 冻结内容 + 容器宽高比。
   * 改墙厚/拖顶点/加图元都不改 contentBox，所以 viewBox 不会被重排；
   * 容器尺寸变化只经 withAspect 扩展覆盖范围，中心不动、zoom/pan 不重置。
   * 额外预留一圈"标注带"（屏幕 72 px），保证尺寸线、箭头和文字不被画布裁掉。
   */
  const baseView = computed(() => {
    const content = contentBox.value ?? contentBoxFromScene()
    const aspect = canvasAspect.value
    const fitted = withAspect(content, aspect)
    const canvasWidth = canvasSize.value.w
    if (canvasWidth <= 0) return fitted
    const scale0 = fitted.w / canvasWidth
    const pad = 80 * scale0
    return withAspect(
      { x: fitted.x - pad, y: fitted.y - pad, w: fitted.w + pad * 2, h: fitted.h + pad * 2 },
      aspect,
    )
  })

  const viewport = useViewport(() => baseView.value)
  const { panX, panY } = viewport
  const viewRect = viewport.viewRect

  /** 内容是否越出当前视图：只在状态栏提示，不做自动跟随。 */
  const contentOverflow = computed(() => contentOverflows(props.scene.bbox, viewRect.value))

  watch(contentOverflow, (value: any) => emit('overflow', value), { immediate: true })

  /*
   * 冻结时机：切楼层，以及父组件在导入/重置后显式调用 fit()。
   * 不能 watch props.doc 的引用：文档每次编辑都是新对象，那样等于"改一笔就重排视图"。
   */

  /** 屏幕尺度：所有"屏幕恒定"的线宽/虚线/命中带都从这里取，见 canvas/screenScale.ts。 */
  const screen = computed(() => {
    const { scale: next, canvasMeasured } = screenScaleOf(viewRect.value.w, canvasSize.value.w)
    return createScreenSpace(next, canvasMeasured)
  })
  const scale = computed(() => screen.value.scale)
  const wallBandVisible = computed(
    () =>
      levelWallThickness.value > 0 &&
      levelWallThickness.value * scale.value >= 1.2 &&
      props.scene.wallOutline.length >= 3,
  )

  const viewBox = computed(() => {
    const rect = viewRect.value
    return `${rect.x.toFixed(1)} ${rect.y.toFixed(1)} ${rect.w.toFixed(1)} ${rect.h.toFixed(1)}`
  })

  const outlinePoints = computed(() => pointsAttr(activeOutline.value))

  /** 静电地板：铺装面环（外环 + 洞）与不铺区环，均为当前层。 */
  const floorRings = computed<Point[][]>(() => {
    const floor = props.scene.floor
    if (!floor || floor.kind === 'none') return []
    return floor.rings.filter((ring: Point[]) => ring.length >= 3)
  })
  const floorCutRings = computed<Point[][]>(() => props.scene.floor?.cutRings ?? [])
  const floorPath = computed(() => polygonPath(floorRings.value))
  const isDrawing = computed(() => draftOutline.value.length > 0 || draftTray.value.length > 0)
  const draftLinePoints = computed(() => {
    const points = draftOutline.value.length ? draftOutline.value : draftTray.value
    if (!points.length || !hoverPoint.value) return points
    return [...points, hoverPoint.value]
  })

  const gridStep = computed(() => renderGridStep(snapGrid.value, scale.value))

  /** 600 模数粗线（机房地板模数）：网格细线负责"整"，粗线负责"量" */
  const GRID_MAJOR_MODULE = 600
  function isGridMajor(value: number): boolean {
    const mod = Math.abs(value % GRID_MAJOR_MODULE)
    return mod < 1e-6 || Math.abs(mod - GRID_MAJOR_MODULE) < 1e-6
  }

  const gridXs = computed(() => {
    const step = gridStep.value
    const rect = viewRect.value
    const result: number[] = []
    const start = Math.ceil(rect.x / step) * step
    for (let x = start; x <= rect.x + rect.w && result.length < 400; x += step) result.push(x)
    return result
  })

  const gridYs = computed(() => {
    const step = gridStep.value
    const rect = viewRect.value
    const result: number[] = []
    const start = Math.ceil(rect.y / step) * step
    for (let y = start; y <= rect.y + rect.h && result.length < 400; y += step) result.push(y)
    return result
  })

  return {
    panX,
    panY,
    canvasAspect,
    contentBox,
    contentBoxFromScene,
    baseView,
    viewport,
    viewRect,
    contentOverflow,
    screen,
    scale,
    wallBandVisible,
    viewBox,
    outlinePoints,
    floorRings,
    floorCutRings,
    floorPath,
    isDrawing,
    draftLinePoints,
    gridStep,
    GRID_MAJOR_MODULE,
    isGridMajor,
    gridXs,
    gridYs,
  }
}

