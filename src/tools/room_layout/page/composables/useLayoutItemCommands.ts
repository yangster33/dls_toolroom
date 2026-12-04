/**
 * 图元命令：固定/取消固定、属性面板回写、门窗/楼梯编辑、删除语义。
 */
import { findManualItem, makeId } from '../../model/doc'
import { OPENING_LABELS, nearestWallEdge, normalizeOpeningKind } from '../../model/levels'
import { decodeSelection } from '../../model/selection'
import { useLayoutSelection } from './useLayoutSelection'
import { useLayoutPlacement } from './useLayoutPlacement'
import { useLayoutTools } from './useLayoutTools'
import { useRoomStep } from '../steps/room/useRoomStep'
import type {
  EquipmentItem,
  LayoutDoc,
  LayoutItem,
  OpeningItem,
  StairDirection,
} from '../../model/types'
import type { LayoutSession } from '../session'
import { eventNumber, eventText } from '../domEvents'

export function useLayoutItemCommands(session: LayoutSession) {
  const { doc, scene, activeLevel, selection, selectionIds, update, notify } = session
  const { selectedEntity } = useLayoutSelection(session)
  const { commitOpening } = useLayoutPlacement(session, useLayoutTools(session))
  const { deleteVertex } = useRoomStep(session)

  function createManualFromScene(id: string): LayoutItem | null {
    const equipment = scene.value.equipment.find((item) => item.id === id)
    if (equipment) {
      return {
        id: makeId(`man-${equipment.kind}`),
        kind: equipment.kind as EquipmentItem['kind'],
        rect: { ...equipment.rect },
        label: equipment.label,
        rotation: equipment.rotation,
        locked: true,
        ...(equipment.rowId ? { rowId: equipment.rowId } : {}),
      }
    }
    const row = scene.value.rows.find((item) => item.id === id)
    if (row) {
      return {
        id: makeId('man-row'),
        kind: 'row',
        axis: row.axis,
        x: row.x,
        y: row.y,
        length: row.length,
        label: row.label,
        angle: row.angle,
        locked: true,
      }
    }
    const tray = scene.value.trays.find((item) => item.id === id)
    if (tray) {
      return {
        id: makeId('man-tray'),
        kind: 'tray',
        points: tray.points.map((point) => ({ ...point })),
        width: tray.width,
        role: tray.role,
        ...(tray.rowId ? { rowId: tray.rowId } : {}),
        locked: true,
      }
    }
    return null
  }

  function promoteSelection(): void {
    const id = selection.value
    if (!id) return
    if (findManualItem(doc.value, id)) {
      notify('已经是手工/锁定项')
      return
    }
    const item = createManualFromScene(id)
    if (!item) return
    update((draft) => {
      draft.items.push(item)
    }, '固定')
    selection.value = item.id
    notify('已固定，后续算法不会移动它')
  }

  function unlockSelection(): void {
    const id = selection.value
    if (!id) return
    if (!findManualItem(doc.value, id)) {
      notify('自动项未固定；不需要取消')
      return
    }
    update((draft) => {
      draft.items = draft.items.filter((item) => item.id !== id)
    }, '取消固定')
    selection.value = null
    notify('已交还算法，下一次重算会重新安排')
  }

  function patchSelected(mutator: (item: LayoutItem) => void, label: string): void {
    const id = selection.value
    if (!id) return
    const manual = findManualItem(doc.value, id)
    if (manual) {
      update((draft) => {
        const target = draft.items.find((item) => item.id === id)
        if (target) mutator(target)
      }, label)
      return
    }
    const created = createManualFromScene(id)
    if (!created) return
    mutator(created)
    update((draft) => {
      draft.items.push(created)
    }, label)
    selection.value = created.id
  }

  function updateSelectedLabel(event: Event): void {
    const label = eventText(event).trim()
    if (!label) return
    patchSelected((item) => {
      if (item.kind !== 'tray') item.label = label
    }, '改标签')
  }

  function updateSelectedNumber(field: 'x' | 'y' | 'w' | 'h' | 'length', event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    patchSelected((item) => {
      if (item.kind === 'row') {
        if (field === 'x') item.x = value
        else if (field === 'y') item.y = value
        else if (field === 'length') item.length = Math.max(doc.value.rules.cabinetW, value)
        return
      }
      if (item.kind === 'tray' || item.kind === 'ac-pipe') return
      if (field === 'w') item.rect.w = Math.max(100, value)
      else if (field === 'h') item.rect.h = Math.max(100, value)
      else if (field === 'x') item.rect.x = value
      else if (field === 'y') item.rect.y = value
    }, '改几何')
  }

  function updateSelectedAngle(event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    patchSelected((item) => {
      if (item.kind === 'row') item.angle = value
      else if (
        item.kind === 'cabinet' ||
        item.kind === 'power' ||
        item.kind === 'battery' ||
        item.kind === 'ac' ||
        item.kind === 'generator' ||
        item.kind === 'ground-bar'
      ) {
        item.rotation = value
      }
    }, '改角度')
  }

  function updateSelectedTrayWidth(event: Event): void {
    const value = Math.max(50, eventNumber(event))
    patchSelected((item) => {
      if (item.kind === 'tray') item.width = value
    }, '改走线架宽度')
  }

  /** 第 5 步：走线架分层属性（层号 / 介质 / 标高 / 类型 / 支吊架间距）。 */
  function patchSelectedTray(
    patch: Partial<
      Pick<
        import('../../model/types').TrayItem,
        'tier' | 'medium' | 'elevation' | 'kindType' | 'supportSpacing'
      >
    >,
    label: string,
  ): void {
    patchSelected((item) => {
      if (item.kind !== 'tray') return
      Object.assign(item, patch)
    }, label)
  }

  /** 第 5 步规范对齐：桥架高度 / 槽深（30~150，GB 50174 高度不宜大于 150）。 */
  function updateSelectedTrayHeight(event: Event): void {
    const height = Math.max(30, Math.min(150, Math.round(eventNumber(event))))
    patchSelected((item) => {
      if (item.kind === 'tray') item.height = height
    }, '改桥架高度')
  }

  function updateSelectedTrayTier(event: Event): void {
    const tier = Math.min(8, Math.max(0, Math.round(eventNumber(event))))
    patchSelectedTray({ tier }, '改走线架层号')
  }

  function updateSelectedTrayMedium(event: Event): void {
    const medium = (event.target as HTMLSelectElement)
      .value as import('../../model/types').TrayMedium
    patchSelectedTray({ medium }, '改走线架介质')
  }

  function updateSelectedTrayElevation(event: Event): void {
    const elevation = Math.max(100, Math.min(6000, Math.round(eventNumber(event))))
    patchSelectedTray({ elevation }, '改走线架标高')
  }

  function updateSelectedTrayKind(event: Event): void {
    const kindType = (event.target as HTMLSelectElement)
      .value as import('../../model/types').TrayKind
    patchSelectedTray({ kindType }, '改走线架类型')
  }

  function updateSelectedTraySpacing(event: Event): void {
    const supportSpacing = Math.max(300, Math.min(6000, Math.round(eventNumber(event))))
    patchSelectedTray({ supportSpacing }, '改支吊架间距')
  }

  function patchStair(
    mutator: (stair: NonNullable<LayoutDoc['stairs'][number]>) => void,
    label: string,
  ): void {
    const id = selection.value
    if (!id) return
    update((draft) => {
      const target = draft.stairs.find((item) => item.id === id)
      if (target) mutator(target)
    }, label)
  }

  function patchOpening(mutator: (opening: OpeningItem) => void, label: string): void {
    const id = selection.value
    if (!id) return
    update((draft) => {
      const target = draft.openings.find((item) => item.id === id)
      if (target) mutator(target)
    }, label)
  }

  function updateStairLevel(field: 'fromLevelId' | 'toLevelId', event: Event): void {
    const value = (event.target as HTMLSelectElement).value
    patchStair((stair) => {
      stair[field] = value
    }, '改楼梯楼层')
  }

  function updateStairDirection(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as StairDirection
    patchStair((stair) => {
      stair.direction = value
    }, '改楼梯方向')
  }

  function updateStairNumber(field: 'width' | 'x' | 'y' | 'w' | 'h', event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    patchStair((stair) => {
      if (field === 'width') {
        stair.width = Math.max(100, value)
        return
      }
      if (field === 'w') stair.rect.w = Math.max(100, value)
      else if (field === 'h') stair.rect.h = Math.max(100, value)
      else if (field === 'x') stair.rect.x = value
      else stair.rect.y = value
    }, '改楼梯')
  }

  function updateOpeningSwing(event: Event): void {
    const swing = (event.target as HTMLSelectElement).value === 'right' ? 'right' : 'left'
    patchOpening((opening) => {
      opening.swing = swing
    }, '改合页侧')
  }

  function updateOpeningSide(event: Event): void {
    const side = (event.target as HTMLSelectElement).value === 'out' ? 'out' : 'in'
    patchOpening((opening) => {
      opening.side = side
    }, '改开启方向')
  }

  function updateOpeningKind(event: Event): void {
    const kind = normalizeOpeningKind((event.target as HTMLSelectElement).value)
    patchOpening((opening) => {
      opening.openingKind = kind
      if (!opening.label.startsWith(OPENING_LABELS[kind])) {
        opening.label = `${OPENING_LABELS[kind]}${opening.label.replace(/^[^\d]*/, '')}`
      }
    }, '改门窗类型')
  }

  function updateOpeningNumber(field: 'x' | 'y' | 'width' | 'angle', event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value)) return
    patchOpening((opening) => {
      if (field === 'width') opening.width = Math.max(100, value)
      else if (field === 'angle') opening.angle = value
      else opening.point[field] = value
    }, '改门窗')
  }

  function snapOpeningToWall(): void {
    const entity = selectedEntity.value
    if (!entity || entity.type !== 'opening') return
    const edge = nearestWallEdge(activeLevel.value.outline, entity.item.point)
    if (!edge) return
    commitOpening(entity.item.id, edge.point, edge.angle, edge.index)
    notify('已贴到最近的墙边')
  }

  /** 单个图元在草稿里的删除语义：直接删 / 转换布占位 / 跳过。 */
  function removeInDraft(draft: LayoutDoc, id: string): 'removed' | 'keepout' | 'skip' {
    if ((draft.guides ?? []).some((item) => item.id === id)) {
      draft.guides = (draft.guides ?? []).filter((item) => item.id !== id)
      return 'removed'
    }
    if (draft.stairs.some((item) => item.id === id)) {
      draft.stairs = draft.stairs.filter((item) => item.id !== id)
      return 'removed'
    }
    if (draft.openings.some((item) => item.id === id)) {
      draft.openings = draft.openings.filter((item) => item.id !== id)
      return 'removed'
    }
    if (findManualItem(draft, id)) {
      draft.items = draft.items.filter((item) => item.id !== id)
      return 'removed'
    }
    const equipment = scene.value.equipment.find((item) => item.id === id)
    if (equipment) {
      draft.items.push({
        id: makeId('man-keepout'),
        kind: 'keepout',
        rect: { ...equipment.rect },
        label: '手动空位',
        locked: true,
      })
      return 'keepout'
    }
    const row = scene.value.rows.find((item) => item.id === id)
    if (row) {
      draft.items.push({
        id: makeId('man-keepout'),
        kind: 'keepout',
        rect: { x: row.x, y: row.y, w: row.length, h: row.depth },
        label: '手动空位',
        locked: true,
      })
      return 'keepout'
    }
    return 'skip'
  }

  function deleteSelection(): void {
    const ids = selectionIds.value.filter((id) => !id.startsWith('#'))
    if (!ids.length) {
      // 墙边/顶点是单值零件，沿用原来的删点语义
      const id = selection.value
      if (!id) return
      const part = decodeSelection(id)
      if (!part) return
      const count = activeLevel.value.outline.length
      if (part.kind === 'vertex') deleteVertex(part.index)
      else deleteVertex((part.index + 1) % count)
      return
    }
    const counts = { removed: 0, keepout: 0, skip: 0 }
    update(
      (draft) => {
        for (const id of ids) counts[removeInDraft(draft, id)] += 1
      },
      ids.length > 1 ? '批量删除' : '删除',
    )
    selectionIds.value = []
    if (ids.length > 1) {
      const done = counts.removed + counts.keepout
      notify(`已删除 ${done} 项${counts.skip ? `，${counts.skip} 项自动走线架跳过` : ''}`)
    } else if (counts.keepout) {
      notify('已放置“手动空位”禁布，自动补足不会再把设备放回这里')
    } else if (counts.skip) {
      notify('自动走线架由行带生成；请先固定再删除，或清空手工走线')
    }
  }

  return {
    createManualFromScene,
    promoteSelection,
    unlockSelection,
    patchSelected,
    updateSelectedLabel,
    updateSelectedNumber,
    updateSelectedAngle,
    updateSelectedTrayWidth,
    updateSelectedTrayHeight,
    updateSelectedTrayTier,
    updateSelectedTrayMedium,
    updateSelectedTrayElevation,
    updateSelectedTrayKind,
    updateSelectedTraySpacing,
    patchStair,
    patchOpening,
    updateStairLevel,
    updateStairDirection,
    updateStairNumber,
    updateOpeningSwing,
    updateOpeningSide,
    updateOpeningKind,
    updateOpeningNumber,
    snapOpeningToWall,
    deleteSelection,
  }
}
