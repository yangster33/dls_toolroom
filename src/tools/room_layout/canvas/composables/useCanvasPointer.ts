/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 画布指针交互：按下/移动/抬起/双击/滚轮。 */
import {
  clampOpeningOnWall,
  MAX_OPENING_WALL_DISTANCE,
  nearestWallEdge,
  openingFromSpan,
  projectOnEdge,
} from '../../model/levels'
import { rectCenteredAt, visualCenter } from '../../model/centerDrag'
import { distanceAlongNormal, stretchEdge } from '../../model/edgeDrag'
import { encodeEdge, encodeVertex } from '../../model/selection'
import { sameRect, samePoint, normalizeRect } from '../geometry/primitives'

export function useCanvasPointer(d: Record<string, any>) {
  const {
    OPENING_TOOL_KINDS,
    activeOutline,
    cancelLongPress,
    closeAcPipe,
    closeOutline,
    closeTray,
    constrainDraftPoint,
    draftOutline,
    draftTray,
    drag,
    emit,
    findPose,
    findRect,
    findTray,
    hoverPoint,
    isNearFirst,
    isOpeningTool,
    isPolygonTool,
    isRectTool,
    measureLimit,
    measurePoints,
    nearestEdge,
    nearestVertex,
    openings,
    panX,
    panY,
    press,
    props,
    screen,
    selectedIds,
    showBubble,
    snapAt,
    snapGrid,
    snapKind,
    snapMarker,
    svgRef,
    vertexHitRadius,
    viewRect,
    viewport,
    worldFromEvent,
  } = d

  function onPointerDown(event: PointerEvent): void {
    const element = event.target as Element | null
    const trayPoint = element?.closest('[data-tray-point]')
    const vertex = element?.closest('[data-vertex]')
    const item = element?.closest('[data-id]')
    const edgeElement = element?.closest('[data-edge]')
    const guideElement = element?.closest('[data-guide]')
    const openingElement = element?.closest('[data-opening]')

    if (event.button === 0 && (props.tool === 'measure' || props.tool === 'measure-angle')) {
      const point = snapAt(worldFromEvent(event), event)
      const limit = measureLimit.value
      const next = measurePoints.value.length >= limit ? [] : [...measurePoints.value]
      next.push(point)
      measurePoints.value = next
      event.preventDefault()
      return
    }

    // 格式刷：点谁刷谁（空点 = 退出由页面处理）
    if (event.button === 0 && props.tool === 'format-brush') {
      const targetId =
        item?.getAttribute('data-id') ??
        openingElement?.getAttribute('data-opening') ??
        guideElement?.getAttribute('data-guide') ??
        null
      if (targetId) emit('brush-target', targetId)
      else emit('select', null)
      event.preventDefault()
      return
    }

    if (event.button === 1 || props.tool === 'pan') {
      drag.value = {
        type: 'pan',
        startClient: { x: event.clientX, y: event.clientY },
        startView: { x: panX.value, y: panY.value },
      }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }

    if (trayPoint && props.tool === 'select') {
      const trayId = trayPoint.getAttribute('data-tray-point')
      const index = Number(trayPoint.getAttribute('data-tray-index'))
      const tray = trayId ? findTray(trayId) : undefined
      if (trayId && tray && Number.isFinite(index) && tray.points[index]) {
        drag.value = { type: 'tray-point', id: trayId, index, current: { ...tray.points[index]! } }
        svgRef.value?.setPointerCapture(event.pointerId)
        event.preventDefault()
        return
      }
    }

    if (vertex && props.tool === 'select' && props.stage === 'room') {
      const index = Number(vertex.getAttribute('data-vertex'))
      const point = activeOutline.value[index]
      if (point) {
        emit('select', encodeVertex(index))
        drag.value = { type: 'vertex', index, current: { ...point } }
        svgRef.value?.setPointerCapture(event.pointerId)
        event.preventDefault()
        return
      }
    }

    if (edgeElement && props.tool === 'select' && props.stage === 'room') {
      const index = Number(edgeElement.getAttribute('data-edge'))
      if (Number.isFinite(index)) {
        emit('select', encodeEdge(index))
        drag.value = { type: 'edge', index, distance: 0 }
        snapMarker.value = null
        svgRef.value?.setPointerCapture(event.pointerId)
        event.preventDefault()
        return
      }
    }

    if (guideElement && props.tool === 'select') {
      const id = guideElement.getAttribute('data-guide')
      if (id) emit('select', id)
      return
    }

    if (openingElement && props.tool === 'select') {
      const id = openingElement.getAttribute('data-opening')
      const opening = id ? props.doc.openings.find((item: any) => item.id === id) : undefined
      if (id && opening) {
        emit('select', id)
        drag.value = {
          type: 'opening',
          id,
          current: { ...opening.point },
          angle: opening.angle,
          wallEdgeIndex: opening.wallEdgeIndex ?? 0,
        }
        svgRef.value?.setPointerCapture(event.pointerId)
        event.preventDefault()
        return
      }
    }

    if (item && props.tool === 'select') {
      const id = item.getAttribute('data-id')
      if (!id) return
      // Ctrl：切换去留；Shift：并入集合；都不进入拖动
      if (event.ctrlKey || event.metaKey) {
        emit('toggle-select', id)
        event.preventDefault()
        return
      }
      if (event.shiftKey && !isPolygonTool.value) {
        emit('add-select', id)
        event.preventDefault()
        return
      }
      const ids = selectedIds.value
      if (ids.length > 1 && ids.includes(id)) {
        // 整组拖动：保持集合不变，松手一次提交
        cancelLongPress()
        drag.value = {
          type: 'group',
          ids: [...ids],
          startWorld: worldFromEvent(event),
          delta: { x: 0, y: 0 },
        }
        svgRef.value?.setPointerCapture(event.pointerId)
        event.preventDefault()
        return
      }
      emit('select', id)
      // 长按 500ms（未拖动）显示尺寸/净距气泡
      cancelLongPress()
      press.at = { x: event.clientX, y: event.clientY }
      press.timer = setTimeout(() => {
        press.timer = null
        showBubble(id)
      }, 500)
      const rect = findRect(id)
      if (rect) {
        const pose = findPose(id)
        drag.value = {
          type: 'item',
          id,
          pressWorld: worldFromEvent(event),
          anchor: visualCenter(rect, pose?.angle ?? 0, pose?.origin),
          original: { ...rect },
          current: { ...rect },
          armed: false,
        }
        svgRef.value?.setPointerCapture(event.pointerId)
        event.preventDefault()
      }
      return
    }

    const rawPoint = snapAt(worldFromEvent(event), event)
    const point = isPolygonTool.value
      ? constrainDraftPoint(rawPoint, event.shiftKey || !props.ortho)
      : rawPoint
    if (isPolygonTool.value) {
      if (draftOutline.value.length >= 3 && isNearFirst(rawPoint)) {
        closeOutline()
        return
      }
      draftOutline.value = [...draftOutline.value, point]
      return
    }
    if (props.tool === 'draw-guide') {
      const start = draftTray.value[0]
      if (!start) {
        draftTray.value = [point]
        return
      }
      draftTray.value = []
      emit('commit-guide', [start, point])
      return
    }
    if (isRectTool.value) {
      drag.value = { type: 'draw-item', tool: props.tool, start: point, current: point }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
    if (isOpeningTool.value) {
      const edge = nearestWallEdge(activeOutline.value, rawPoint)
      if (!edge || edge.distance > MAX_OPENING_WALL_DISTANCE) {
        emit('place-rejected', '门窗要贴在墙上（离墙 600 mm 内）')
        return
      }
      const startT = projectOnEdge(activeOutline.value, edge.index, rawPoint).t
      drag.value = {
        type: 'draw-opening',
        kind: OPENING_TOOL_KINDS[props.tool] ?? 'door-single',
        edge,
        startT,
        currentT: startT,
        placement: clampOpeningOnWall(activeOutline.value, edge, props.placement?.width ?? 900),
      }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
    if (props.tool === 'draw-tray' || props.tool === 'draw-ac-pipe') {
      draftTray.value = [...draftTray.value, point]
      return
    }
    if (props.tool.startsWith('place-')) {
      emit('place', props.tool, point)
      return
    }
    if (props.tool === 'select') {
      // 空白处按下：拖框多选；松手时位移太小按"点空白清空"处理
      const start = worldFromEvent(event)
      drag.value = { type: 'box', start, current: start }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
    emit('select', null)
  }

  function onPointerMove(event: PointerEvent): void {
    // 长按判定：指针移动超过 4px 即视为拖动，取消气泡
    if (
      press.timer &&
      press.at &&
      Math.hypot(event.clientX - press.at.x, event.clientY - press.at.y) > 4
    ) {
      cancelLongPress()
    }
    const world = worldFromEvent(event)
    const snapped = snapAt(world, event)
    const preview =
      isPolygonTool.value && draftOutline.value.length
        ? constrainDraftPoint(snapped, event.shiftKey || !props.ortho)
        : snapped
    emit('cursor', preview)
    hoverPoint.value = preview
    const state = drag.value
    if (!state) return

    if (state.type === 'pan') {
      snapMarker.value = null
      const scaleValue =
        viewRect.value.w / Math.max(1, svgRef.value?.getBoundingClientRect().width ?? 1)
      panX.value = state.startView.x - (event.clientX - state.startClient.x) * scaleValue
      panY.value = state.startView.y - (event.clientY - state.startClient.y) * scaleValue
      return
    }
    if (state.type === 'item') {
      // 起步阈值：位移还在 4 屏幕像素内就当"点选"，不把图元挪到光标中心；
      // 越过阈值后光标 = 图元中心（与放置新物品同一口径）。
      if (!state.armed) {
        if (
          Math.hypot(world.x - state.pressWorld.x, world.y - state.pressWorld.y) <
          screen.value.px(4)
        ) {
          return
        }
        state.armed = true
      }
      const point = snapAt(world, event)
      state.current = rectCenteredAt(state.original, point, state.anchor)
      return
    }
    if (state.type === 'group') {
      const point = snapAt(world, event)
      state.delta = {
        x: point.x - state.startWorld.x,
        y: point.y - state.startWorld.y,
      }
      return
    }
    if (state.type === 'box') {
      state.current = world
      return
    }
    if (state.type === 'vertex') {
      state.current = snapAt(world, event)
      return
    }
    if (state.type === 'edge') {
      const raw = distanceAlongNormal(activeOutline.value, state.index, world)
      const grid = snapGrid.value
      const snapped =
        props.snap !== false && !event.altKey && grid > 0 ? Math.round(raw / grid) * grid : raw
      state.distance = snapped
      return
    }
    if (state.type === 'tray-point') {
      state.current = snapAt(world, event)
      return
    }
    if (state.type === 'draw-item') {
      state.current = snapAt(world, event)
      return
    }
    if (state.type === 'draw-opening') {
      const t = projectOnEdge(activeOutline.value, state.edge.index, world).t
      state.currentT = t
      state.placement = openingFromSpan(activeOutline.value, state.edge, state.startT, t)
      return
    }
    if (state.type === 'opening') {
      const edge = nearestWallEdge(activeOutline.value, world)
      if (edge) {
        state.current = { x: edge.point.x, y: edge.point.y }
        state.angle = edge.angle
        state.wallEdgeIndex = edge.index
      }
    }
  }

  function onPointerUp(event: PointerEvent): void {
    cancelLongPress()
    const state = drag.value
    drag.value = null
    snapMarker.value = null
    snapKind.value = null
    try {
      svgRef.value?.releasePointerCapture(event.pointerId)
    } catch {
      // 指针已释放或未捕获时忽略
    }
    if (!state) return
    if (state.type === 'item') {
      if (!sameRect(state.original, state.current)) emit('commit-move', state.id, state.current)
    } else if (state.type === 'group') {
      if (Math.abs(state.delta.x) > 0.5 || Math.abs(state.delta.y) > 0.5) {
        emit('commit-move-many', state.ids, state.delta.x, state.delta.y)
      }
    } else if (state.type === 'box') {
      const x = Math.min(state.start.x, state.current.x)
      const y = Math.min(state.start.y, state.current.y)
      const w = Math.abs(state.current.x - state.start.x)
      const h = Math.abs(state.current.y - state.start.y)
      if (w >= screen.value.px(4) && h >= screen.value.px(4)) {
        emit('select-box', { x, y, w, h })
      } else {
        emit('select', null)
      }
    } else if (state.type === 'vertex') {
      const original = activeOutline.value[state.index]
      if (original && !samePoint(original, state.current)) {
        emit('commit-vertex', state.index, state.current)
      }
    } else if (state.type === 'edge') {
      if (Math.abs(state.distance) > 0.5) {
        const result = stretchEdge(activeOutline.value, state.index, state.distance)
        if (!result.ok) {
          emit('place-rejected', result.reason ?? '这样拖不动这条边')
          return
        }
        emit('commit-edge', { index: state.index, outline: result.outline })
      }
    } else if (state.type === 'tray-point') {
      const tray = findTray(state.id)
      const original = tray?.points[state.index]
      if (original && !samePoint(original, state.current)) {
        emit('commit-tray-point', state.id, state.index, state.current)
      }
    } else if (state.type === 'opening') {
      const opening = props.doc.openings.find((item: any) => item.id === state.id)
      if (
        opening &&
        (!samePoint(opening.point, state.current) || Math.abs(opening.angle - state.angle) > 1e-6)
      ) {
        emit('commit-opening', state.id, state.current, state.angle, state.wallEdgeIndex)
      }
    } else if (state.type === 'draw-item') {
      const rect = normalizeRect(state.start, state.current)
      if (rect.w < 100 || rect.h < 100) {
        emit('place', state.tool, state.start)
      } else {
        emit('place-rect', state.tool, rect)
      }
    } else if (state.type === 'draw-opening') {
      const span = Math.abs(state.currentT - state.startT) * state.edge.length
      const payload =
        span >= 100
          ? state.placement
          : clampOpeningOnWall(activeOutline.value, state.edge, props.placement?.width ?? 900)
      if (!payload.valid) {
        emit('place-rejected', '洞宽不足或墙段太短，换个位置')
        return
      }
      emit('place-opening', {
        kind: state.kind,
        point: payload.point,
        angle: payload.angle,
        wallEdgeIndex: payload.wallEdgeIndex,
        width: payload.width,
      })
    }
  }

  function onPointerLeave(): void {
    hoverPoint.value = null
    cancelLongPress()
  }

  function onDoubleClick(event: MouseEvent): void {
    if (isPolygonTool.value) {
      closeOutline()
      return
    }
    if (props.tool === 'draw-tray') {
      closeTray()
      return
    }
    if (props.tool === 'draw-ac-pipe') {
      closeAcPipe()
      return
    }
    if (props.tool === 'select' && props.stage !== 'room') {
      // 双击机柜 = 整排选中；父组件负责判断是不是机柜、有没有行带。
      // 只在非房间阶段生效，避免抢走房间阶段「双击边插顶点」的既有手感。
      const id = (event.target as Element | null)?.closest?.('[data-id]')?.getAttribute('data-id')
      if (id) {
        emit('select-row', id)
        return
      }
    }
    if (props.tool !== 'select' || props.stage !== 'room') return
    const world = worldFromEvent(event)
    const vertex = nearestVertex(world)
    if (vertex && vertex.distance <= vertexHitRadius.value) {
      emit('delete-vertex', vertex.index)
      return
    }
    const edge = nearestEdge(world)
    if (!edge || edge.distance > viewRect.value.w / 100) return
    const endpoints = [
      activeOutline.value[edge.index]!,
      activeOutline.value[(edge.index + 1) % activeOutline.value.length]!,
    ]
    if (
      endpoints.some(
        (endpoint) => Math.hypot(endpoint.x - edge.point.x, endpoint.y - edge.point.y) < 300,
      )
    ) {
      return
    }
    emit('insert-vertex', edge.index, snapAt(edge.point, event))
  }

  function onWheel(event: WheelEvent): void {
    const world = worldFromEvent(event)
    const factor = Math.exp(-event.deltaY * 0.0012)
    viewport.zoomAtWorld(world, factor)
  }

  /** 重新冻结内容范围（点"适应"、切楼层、换文档、首次挂载时调用）。 */

  return { onPointerDown, onPointerMove, onPointerUp, onPointerLeave, onDoubleClick, onWheel }
}

