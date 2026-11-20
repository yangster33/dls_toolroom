/**
 * 第 1 步 · 基础：楼层、轮廓合并/挖洞、顶点/墙边编辑、指北针与平移。
 */
import { computed } from 'vue'
import {
  createLevel as createLevelForDoc,
  levelHoles,
  setLevelOutline,
} from '../../../model/levels'
import { cutRing, mergeWithRing } from '../../../model/polygons'
import { makeId, findManualItem, nextManualLabel } from '../../../model/doc'
import type { EquipmentItem, LayoutDoc, RowItem, TrayItem } from '../../../model/types'
import type { Point, Rect } from '../../../types'
import type { LayoutSession } from '../../session'
import { eventNumber, eventText } from '../../domEvents'
import { useLayoutSelection } from '../../composables/useLayoutSelection'

function formatLength(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(2)} m`
  return `${Math.round(value)} mm`
}

export function useRoomStep(session: LayoutSession) {
  const { doc, scene, activeLevel, selection, update, notify, tool, setActiveLevel } = session
  const { selectedEntity } = useLayoutSelection(session)

  function setRectPreset(): void {
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        outline.splice(
          0,
          outline.length,
          { x: 0, y: 0 },
          { x: 12000, y: 0 },
          { x: 12000, y: 8000 },
          { x: 0, y: 8000 },
        )
      })
    }, '矩形预设')
    notify(`已把${activeLevel.value.name}恢复为 12×8 m 矩形，柱/禁布保留`)
  }

  /** 在草稿上改当前层（或指定层）轮廓，并同步 room.outline 别名。 */
  function patchActiveOutline(
    draft: LayoutDoc,
    mutate: (outline: Point[]) => void,
    levelId = draft.activeLevelId,
  ): void {
    const level = draft.levels.find((item) => item.id === levelId) ?? draft.levels[0]!
    const outline = level.outline.map((point) => ({ ...point }))
    mutate(outline)
    setLevelOutline(draft, outline, level.id)
  }

  function switchLevel(id: string): void {
    if (doc.value.activeLevelId === id) return
    setActiveLevel(id)
    selection.value = null
    tool.value = 'select'
    const next = doc.value.levels.find((level) => level.id === id)
    notify(`已切到「${next?.name ?? id}」（切楼层不进撤销栈）`)
  }

  function addLevel(): void {
    if (doc.value.levels.length >= 2) {
      notify('首版最多 2 层')
      return
    }
    let created = ''
    update((draft) => {
      const level = createLevelForDoc(draft)
      draft.levels.push(level)
      draft.activeLevelId = level.id
      created = level.name
    }, '加层')
    selection.value = null
    notify(`已新增「${created}」，默认复制 1F 轮廓`)
  }

  function copyLevelOutline(): void {
    const first = doc.value.levels[0]
    if (!first) return
    update((draft) => {
      const level = draft.levels.find((item) => item.id === draft.activeLevelId) ?? draft.levels[0]!
      setLevelOutline(draft, first.outline, level.id)
    }, '复制轮廓')
    notify(`已把 ${first.name} 轮廓复制到${activeLevel.value.name}`)
  }

  function onLevelName(event: Event): void {
    const name = eventText(event).trim()
    if (!name) return
    update((draft) => {
      const level = draft.levels.find((item) => item.id === draft.activeLevelId)
      if (level) level.name = name
    }, '改楼层名')
  }

  function onLevelNumber(field: 'elevation' | 'height' | 'wallThickness', event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    update((draft) => {
      const level = draft.levels.find((item) => item.id === draft.activeLevelId)
      if (!level) return
      if (field === 'elevation') level.elevation = value
      if (field === 'height') level.height = Math.max(1000, value)
      if (field === 'wallThickness') level.wallThickness = Math.max(100, value)
    }, '改楼层参数')
  }

  function commitOutline(points: Point[]): void {
    if (points.length < 3) return
    update((draft) => {
      setLevelOutline(draft, points)
    }, '画房间')
    tool.value = 'select'
    notify(`房间轮廓已更新：${points.length} 个顶点`)
  }

  function currentPolygon(): { outer: Point[]; holes: Point[][] } {
    return { outer: activeLevel.value.outline, holes: levelHoles(activeLevel.value) }
  }

  function applyMerge(points: Point[]): void {
    if (points.length < 3) return
    const result = mergeWithRing(currentPolygon(), points)
    if (!result.ok || !result.result) {
      notify(`合并失败：${result.reason ?? '未知原因'}`)
      return
    }
    const merged = result.result
    update((draft) => {
      const level = draft.levels.find((item) => item.id === draft.activeLevelId) ?? draft.levels[0]!
      level.outline = merged.outer.map((point) => ({ ...point }))
      level.voids = merged.holes.map((hole) => hole.map((point) => ({ ...point })))
      if (level.id === draft.levels[0]!.id) {
        draft.room.outline = level.outline.map((point) => ({ ...point }))
      }
    }, '合并面')
    tool.value = 'select'
    notify(`已合并，当前 ${merged.holes.length} 个洞`)
  }

  function applyCut(points: Point[]): void {
    if (points.length < 3) return
    const result = cutRing(currentPolygon(), points)
    if (!result.ok || !result.result) {
      notify(`挖洞失败：${result.reason ?? '未知原因'}`)
      return
    }
    const cut = result.result
    update((draft) => {
      const level = draft.levels.find((item) => item.id === draft.activeLevelId) ?? draft.levels[0]!
      level.outline = cut.outer.map((point) => ({ ...point }))
      level.voids = cut.holes.map((hole) => hole.map((point) => ({ ...point })))
      if (level.id === draft.levels[0]!.id) {
        draft.room.outline = level.outline.map((point) => ({ ...point }))
      }
    }, '挖洞')
    tool.value = 'select'
    notify(`已挖洞，当前 ${cut.holes.length} 个洞`)
  }

  function addGuide(points: Point[]): void {
    if (points.length < 2) return
    const start = points[0]!
    const end = points[1]!
    if (Math.hypot(end.x - start.x, end.y - start.y) < 1) return
    const level = activeLevel.value
    const label = nextManualLabel(
      '辅助线',
      (doc.value.guides ?? []).map((guide) => guide.label),
    )
    const id = makeId('guide')
    update((draft) => {
      if (!draft.guides) draft.guides = []
      draft.guides.push({
        id,
        kind: 'guide',
        levelId: level.id,
        points: [
          { x: start.x, y: start.y },
          { x: end.x, y: end.y },
        ],
        label,
        locked: true,
      })
    }, '画辅助线')
    selection.value = id
  }

  function commitVertex(index: number, point: Point): void {
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        if (outline[index]) outline[index] = { x: point.x, y: point.y }
      })
    }, '拖顶点')
  }

  function setNorthAngleValue(value: number): void {
    if (!Number.isFinite(value)) return
    const next = (((Math.round(value * 10) / 10) % 360) + 360) % 360
    update((draft) => {
      draft.northAngle = next
    }, '转指北针')
  }

  function setNorthAngle(event: Event): void {
    setNorthAngleValue(eventNumber(event))
  }

  function nudgeNorth(delta: number): void {
    setNorthAngleValue((doc.value.northAngle ?? 0) + delta)
  }

  function commitEdge(payload: { index: number; outline: Point[] }): void {
    if (payload.outline.length < 3) return
    update((draft) => {
      setLevelOutline(draft, payload.outline)
    }, '拖墙边')
    notify(
      `已调整 P${payload.index + 1}→P${((payload.index + 1) % payload.outline.length) + 1} 墙边，相邻边自动伸缩`,
    )
  }

  function insertVertex(index: number, point: Point): void {
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        if (index < 0 || index >= outline.length) return
        outline.splice(index + 1, 0, { x: point.x, y: point.y })
      })
    }, '插入顶点')
    notify('已插入顶点')
  }

  function deleteVertex(index: number): void {
    if (activeLevel.value.outline.length <= 3) {
      notify('房间至少保留 3 个顶点')
      return
    }
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        outline.splice(index, 1)
      })
    }, '删除顶点')
    notify('已删除顶点')
  }

  function updateVertex(index: number, axis: 'x' | 'y', event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        const point = outline[index]
        if (point) point[axis] = value
      })
    }, '改顶点')
  }

  function addVertex(): void {
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        const last = outline[outline.length - 1]
        outline.push(last ? { x: last.x + 1000, y: last.y } : { x: 0, y: 0 })
      })
    }, '加顶点')
    notify('已在末尾追加顶点；可拖动或在顶点表里改坐标')
  }

  function commitMove(id: string, rect: Rect): void {
    const stair = doc.value.stairs.find((item) => item.id === id)
    if (stair) {
      update((draft) => {
        const target = draft.stairs.find((item) => item.id === id)
        if (!target) return
        target.rect = {
          ...target.rect,
          x: rect.x,
          y: rect.y,
          w: Math.max(100, rect.w),
          h: Math.max(100, rect.h),
        }
      }, '移动楼梯')
      return
    }
    const manual = findManualItem(doc.value, id)
    if (manual) {
      update((draft) => {
        const target = draft.items.find((item) => item.id === id)
        if (!target) return
        if (target.kind === 'row') {
          target.x = rect.x
          target.y = rect.y
          target.length = Math.max(doc.value.rules.cabinetW, rect.w)
        } else if (target.kind !== 'tray' && target.kind !== 'ac-pipe') {
          target.rect = { ...target.rect, x: rect.x, y: rect.y }
        }
      }, '移动')
      return
    }

    const equipment = scene.value.equipment.find((item) => item.id === id)
    if (equipment) {
      const next: EquipmentItem = {
        id: makeId(`man-${equipment.kind}`),
        kind: equipment.kind as EquipmentItem['kind'],
        rect: { ...rect },
        label: equipment.label,
        rotation: equipment.rotation,
        locked: true,
        ...(equipment.rowId ? { rowId: equipment.rowId } : {}),
      }
      update((draft) => {
        draft.items.push(next)
      }, '移动并固定')
      selection.value = next.id
      return
    }

    const row = scene.value.rows.find((item) => item.id === id)
    if (row) {
      const next: RowItem = {
        id: makeId('man-row'),
        kind: 'row',
        axis: row.axis,
        x: rect.x,
        y: rect.y,
        length: Math.max(doc.value.rules.cabinetW, rect.w),
        label: row.label,
        angle: row.angle,
        locked: true,
      }
      update((draft) => {
        draft.items.push(next)
      }, '移动并固定行带')
      selection.value = next.id
    }
  }

  function commitTrayPoint(id: string, index: number, point: Point): void {
    const manual = findManualItem(doc.value, id)
    if (manual && manual.kind === 'tray') {
      update((draft) => {
        const target = draft.items.find((item) => item.id === id)
        if (target && target.kind === 'tray' && target.points[index]) {
          target.points[index] = { x: point.x, y: point.y }
        }
      }, '调整走线架')
      return
    }
    const tray = scene.value.trays.find((item) => item.id === id)
    if (!tray || !tray.points[index]) return
    const points = tray.points.map((item) => ({ ...item }))
    points[index] = { x: point.x, y: point.y }
    const next: TrayItem = {
      id: makeId('man-tray'),
      kind: 'tray',
      points,
      width: tray.width,
      role: tray.role,
      ...(tray.rowId ? { rowId: tray.rowId } : {}),
      locked: true,
    }
    update((draft) => {
      draft.items.push(next)
    }, '调整走线架')
    selection.value = next.id
  }

  function commitTray(points: Point[]): void {
    if (points.length < 2) return
    const next: TrayItem = {
      id: makeId('man-tray'),
      kind: 'tray',
      points: points.map((point) => ({ ...point })),
      width: doc.value.rules.trayWidth,
      role: 'main',
      locked: true,
    }
    update((draft) => {
      draft.items.push(next)
    }, '画主干')
    tool.value = 'select'
    selection.value = next.id
    notify('主干走线架已添加；分支会自动连接')
  }

  function selectedEdgeEnds(): { start: Point; end: Point; index: number } | null {
    const entity = selectedEntity.value
    if (!entity || entity.type !== 'edge') return null
    const outline = activeLevel.value.outline
    const start = outline[entity.index]
    const end = outline[(entity.index + 1) % outline.length]
    if (!start || !end) return null
    return { start, end, index: entity.index }
  }

  /** 改边长：起点不动，终点沿边方向移动；相邻边随之伸缩 */
  function updateEdgeLength(event: Event): void {
    const ends = selectedEdgeEnds()
    const value = eventNumber(event)
    if (!ends || !Number.isFinite(value) || value < 100) return
    const length = Math.hypot(ends.end.x - ends.start.x, ends.end.y - ends.start.y) || 1
    const dir = {
      x: (ends.end.x - ends.start.x) / length,
      y: (ends.end.y - ends.start.y) / length,
    }
    const nextPoint = { x: ends.start.x + dir.x * value, y: ends.start.y + dir.y * value }
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        outline[(ends.index + 1) % outline.length] = nextPoint
      })
    }, '改墙边长度')
    notify(
      `P${ends.index + 1}→P${((ends.index + 1) % activeLevel.value.outline.length) + 1} 已改为 ${formatLength(value)}`,
    )
  }

  /** 改方向角：绕起点旋转终点，长度不变 */
  function updateEdgeAngle(event: Event): void {
    const ends = selectedEdgeEnds()
    const value = eventNumber(event)
    if (!ends || !Number.isFinite(value)) return
    const length = Math.hypot(ends.end.x - ends.start.x, ends.end.y - ends.start.y) || 1
    const rad = (value * Math.PI) / 180
    const nextPoint = {
      x: ends.start.x + Math.cos(rad) * length,
      y: ends.start.y + Math.sin(rad) * length,
    }
    update((draft) => {
      patchActiveOutline(draft, (outline) => {
        outline[(ends.index + 1) % outline.length] = nextPoint
      })
    }, '改墙边方向')
  }

  function insertVertexOnSelectedEdge(): void {
    const ends = selectedEdgeEnds()
    if (!ends) return
    insertVertex(ends.index, {
      x: (ends.start.x + ends.end.x) / 2,
      y: (ends.start.y + ends.end.y) / 2,
    })
  }

  function deleteSelectedEdge(): void {
    const ends = selectedEdgeEnds()
    if (!ends) return
    deleteVertex((ends.index + 1) % activeLevel.value.outline.length)
  }

  /** 选中顶点：内角与两条相邻边长（只读展示） */
  const selectedVertexInfo = computed(() => {
    const entity = selectedEntity.value
    if (!entity || entity.type !== 'vertex') return null
    const outline = activeLevel.value.outline
    const count = outline.length
    const prev = outline[(entity.index - 1 + count) % count]
    const next = outline[(entity.index + 1) % count]
    if (!prev || !next) return null
    const v1 = { x: prev.x - entity.point.x, y: prev.y - entity.point.y }
    const v2 = { x: next.x - entity.point.x, y: next.y - entity.point.y }
    const l1 = Math.hypot(v1.x, v1.y) || 1
    const l2 = Math.hypot(v2.x, v2.y) || 1
    const cos = Math.min(1, Math.max(-1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2)))
    return {
      angle: (Math.acos(cos) * 180) / Math.PI,
      prevLength: l1,
      nextLength: l2,
    }
  })

  return {
    setRectPreset,
    switchLevel,
    addLevel,
    copyLevelOutline,
    onLevelName,
    onLevelNumber,
    commitOutline,
    applyMerge,
    applyCut,
    addGuide,
    commitVertex,
    setNorthAngleValue,
    setNorthAngle,
    nudgeNorth,
    commitEdge,
    insertVertex,
    deleteVertex,
    updateVertex,
    addVertex,
    commitMove,
    commitTrayPoint,
    commitTray,
    selectedEdgeEnds,
    updateEdgeLength,
    updateEdgeAngle,
    insertVertexOnSelectedEdge,
    deleteSelectedEdge,
    selectedVertexInfo,
  }
}
