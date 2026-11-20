/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 画布场景派生：楼层/门窗/设备可见性/墙带/地板环。 */
import { computed, ref } from 'vue'
import type { ColumnItem, KeepoutItem, OpeningKind, ToolMode } from '../../model/types'
import type { Point } from '../../types'
import type { SnapKind } from '../../model/snap'
import { activeLevel, openingsOnLevel, stairsVisibleOn } from '../../model/levels'
import { pairGap } from '../../model/clearance'
import { polygonPath } from '../geometry/primitives'

export function useCanvasScene(props: any, emit: any) {
  const svgRef = ref<SVGSVGElement | null>(null)
  const rootRef = ref<HTMLElement | null>(null)
  const drag = ref<any | null>(null)
  const draftOutline = ref<Point[]>([])
  /** 直接距离输入的缓冲区：绘制墙/走线架时敲数字，回车按该长度落点（CAD 直接距离输入） */
  const typedLength = ref('')
  const draftTray = ref<Point[]>([])
  const hoverPoint = ref<Point | null>(null)
  const canvasSize = ref({ w: 0, h: 0 })
  const snapMarker = ref<Point | null>(null)
  const snapKind = ref<SnapKind | null>(null)
  /** 逐轴对齐参考线：命中时画一条贯穿画布的虚线（x=竖线坐标，y=横线坐标） */
  /** 长按/微调气泡：名称 + 外形 + 最近净距（显隐由定时器控制） */
  const bubble = ref<{ id: string; x: number; y: number; text: string } | null>(null)
  let bubbleTimer: ReturnType<typeof setTimeout> | null = null
  const press = {
    timer: null as ReturnType<typeof setTimeout> | null,
    at: null as { x: number; y: number } | null,
  }

  function cancelLongPress(): void {
    if (press.timer) {
      clearTimeout(press.timer)
      press.timer = null
    }
    press.at = null
  }

  /** 显示对象气泡：长按 500ms、或页面在微调后调用（1s）。 */
  function showBubble(id: string, duration = 2600, tag = ''): void {
    const item = props.scene.equipment.find((entry: any) => entry.id === id)
    if (!item) return
    let nearest = Number.POSITIVE_INFINITY
    for (const other of props.scene.equipment) {
      if (other.id === id) continue
      const gap = pairGap(
        { id: item.id, rect: item.rect, rotation: item.rotation ?? 0 },
        { id: other.id, rect: other.rect, rotation: other.rotation ?? 0 },
      )
      nearest = Math.min(nearest, Math.max(gap.x, gap.y))
    }
    const parts = [item.label, `${Math.round(item.rect.w)}×${Math.round(item.rect.h)}`]
    if (Number.isFinite(nearest)) parts.push(`净距 ${Math.round(nearest)}mm`)
    if (tag) parts.push(tag)
    bubble.value = {
      id,
      x: item.rect.x + item.rect.w / 2,
      y: item.rect.y,
      text: parts.join('｜'),
    }
    if (bubbleTimer) clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => {
      bubble.value = null
      bubbleTimer = null
    }, duration)
  }

  /** 微调后 1s 隐去：方向键微调时短暂显示同一气泡。 */
  function flashNudge(id: string): void {
    showBubble(id, 1000, '微调')
  }
  const snapKindLabel = computed(() => {
    const labels: Record<SnapKind, string> = {
      'guide-end': '辅助线',
      vertex: '顶点',
      'item-corner': '角点',
      midpoint: '中点',
      edge: '边',
      grid: '网格',
      'edge-line': '对齐边',
      'center-line': '中线',
    }
    return snapKind.value ? labels[snapKind.value] : ''
  })

  const OPENING_TOOLS: ToolMode[] = ['place-door', 'place-window', 'place-feeder-window']
  const OPENING_TOOL_KINDS: Partial<Record<ToolMode, OpeningKind>> = {
    'place-door': 'door-single',
    'place-window': 'window-sliding',
    'place-feeder-window': 'feeder-window',
  }

  const keepouts = computed(() =>
    props.doc.items.filter((item: any): item is KeepoutItem => item.kind === 'keepout'),
  )
  const columns = computed(() =>
    props.doc.items.filter((item: any): item is ColumnItem => item.kind === 'column'),
  )
  const activeLevelId = computed(() => activeLevel(props.doc, props.levelId).id)
  const activeOutline = computed(() => activeLevel(props.doc, props.levelId).outline)
  const stairs = computed(() => stairsVisibleOn(props.doc, activeLevelId.value))
  const openings = computed(() => openingsOnLevel(props.doc, activeLevelId.value))
  const guides = computed(() =>
    (props.doc.guides ?? []).filter((guide: any) => guide.levelId === activeLevelId.value),
  )
  const visibleEquipment = computed(() =>
    props.showCabinets
      ? props.scene.equipment
      : props.scene.equipment.filter((item: any) => item.kind !== 'cabinet'),
  )
  const isOpeningTool = computed(() => OPENING_TOOLS.includes(props.tool))
  const isPolygonTool = computed(() =>
    ['draw-room', 'draw-room-merge', 'draw-room-cut', 'draw-floor-cut', 'draw-floor-area'].includes(
      props.tool,
    ),
  )

  const levelWallThickness = computed(() => activeLevel(props.doc, props.levelId).wallThickness)
  const wallBandPath = computed(() => polygonPath([props.scene.wallOutline, props.scene.outline]))

  const maskRect = computed(() => {
    const bbox = props.scene.bbox
    const margin = Math.max(2000, levelWallThickness.value * 6)
    return {
      x: bbox.minX - margin,
      y: bbox.minY - margin,
      w: bbox.width + margin * 2,
      h: bbox.height + margin * 2,
    }
  })

  const openingThickness = computed(() => Math.max(levelWallThickness.value, 80))

  function roomCentroid(): Point {
    const outline = props.scene.outline
    const count = Math.max(1, outline.length)
    return {
      x: outline.reduce((sum: number, point: Point) => sum + point.x, 0) / count,
      y: outline.reduce((sum: number, point: Point) => sum + point.y, 0) / count,
    }
  }

  function openingFrame(
    point: Point,
    angle: number,
  ): {
    dir: Point
    normal: Point
    sign: number
  } {
    const rad = (angle * Math.PI) / 180
    const dir = { x: Math.cos(rad), y: Math.sin(rad) }
    const normal = { x: -Math.sin(rad), y: Math.cos(rad) }
    const center = roomCentroid()
    const sign = (point.x - center.x) * normal.x + (point.y - center.y) * normal.y >= 0 ? 1 : -1
    return { dir, normal, sign }
  }

  function openingCutoutPoints(opening: { point: Point; angle: number; width: number }): string {
    const { dir, normal, sign } = openingFrame(opening.point, opening.angle)
    const outwardNorm = { x: normal.x * sign, y: normal.y * sign }
    // 与 OpeningSymbol 的洞口面板同尺寸：沿墙 ±洞宽/2、法向 [0, 墙厚]。
    // 早先两侧各留 20/60 mm 余量，墙洞里会浮着一个小矩形，看着像没嵌进墙。
    const halfW = opening.width / 2
    const inner = 0
    const outer = openingThickness.value
    const corners: Array<[number, number]> = [
      [-halfW, inner],
      [halfW, inner],
      [halfW, outer],
      [-halfW, outer],
    ]
    return corners
      .map(([along, out]) => {
        const x = opening.point.x + dir.x * along + outwardNorm.x * out
        const y = opening.point.y + dir.y * along + outwardNorm.y * out
        return `${x},${y}`
      })
      .join(' ')
  }

  const openingCutouts = computed(() => openings.value.map(openingCutoutPoints))

  function openingLabelPoint(opening: { point: Point; angle: number }): Point {
    const { normal, sign } = openingFrame(opening.point, opening.angle)
    // 标签放在房间内侧，避免贴外墙时被画布裁掉
    const offset = openingThickness.value + 220
    return {
      x: opening.point.x - normal.x * sign * offset,
      y: opening.point.y - normal.y * sign * offset,
    }
  }

  /** 角度标注：顶点内角画圆弧 + 屏幕字号文字，边方位角只留文字 */

  return {
    svgRef,
    rootRef,
    drag,
    draftOutline,
    typedLength,
    draftTray,
    hoverPoint,
    canvasSize,
    snapMarker,
    snapKind,
    bubble,
    bubbleTimer,
    press,
    cancelLongPress,
    showBubble,
    flashNudge,
    snapKindLabel,
    OPENING_TOOLS,
    OPENING_TOOL_KINDS,
    keepouts,
    columns,
    activeLevelId,
    activeOutline,
    stairs,
    openings,
    guides,
    visibleEquipment,
    isOpeningTool,
    isPolygonTool,
    levelWallThickness,
    wallBandPath,
    maskRect,
    openingThickness,
    roomCentroid,
    openingFrame,
    openingCutoutPoints,
    openingCutouts,
    openingLabelPoint,
  }
}

