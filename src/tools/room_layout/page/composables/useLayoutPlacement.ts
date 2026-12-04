/**
 * 放置层：放置参数面板 + 柱/门窗/楼梯/机柜/行带/配套的落点与提交。
 */
import { makeId, nextManualLabel, nextRowLabel } from '../../model/doc'
import { nextSupportLabel, propsOf, supportDefault } from '../../model/support'
import { OPENING_LABELS, stairTargetLevel } from '../../model/levels'
import type { PlacementSize } from '../../ui/usePlacementPrefs'
import type {
  ColumnItem,
  EquipmentItem,
  KeepoutItem,
  OpeningKind,
  PowerFamily,
  RowItem,
  SceneRow,
  SupportProps,
  ToolMode,
} from '../../model/types'
import type { Rect, Point } from '../../types'
import type { LayoutSession } from '../session'
import type { useLayoutTools } from './useLayoutTools'
import { eventNumber } from '../domEvents'

export function useLayoutPlacement(
  session: LayoutSession,
  tools: ReturnType<typeof useLayoutTools>,
) {
  const {
    doc,
    scene,
    update,
    notify,
    tool,
    selection,
    activeLevel,
    activeLevelId,
    placement,
    powerFamily,
  } = session
  const { activePlaceKind, activeSupportKind, activeSupportMount, activeToolLabel } = tools
  const { placementFor, setField: setPlaceField, reset: resetPlacementFor } = placement

  function placementPropText(key: keyof SupportProps): string {
    const kind = activeSupportKind.value
    if (!kind || !activePlaceKind.value) return ''
    const remembered = placement.propFor(activePlaceKind.value)[key]
    if (remembered !== undefined) return String(remembered)
    const preset = supportDefault(kind, kind === 'power' ? powerFamily.value : undefined, doc.value)
    const fallback = (preset as unknown as Record<string, unknown>)[key as string]
    if (fallback !== undefined) return String(fallback)
    if (key === 'mount') return activeSupportMount.value
    if (key === 'family' && kind === 'power') return powerFamily.value
    return ''
  }

  function setPlacementProp(key: keyof SupportProps, event: Event): void {
    const kind = activeSupportKind.value
    const placeKind = activePlaceKind.value
    if (!kind || !placeKind) return
    const target = event.target as HTMLInputElement | HTMLSelectElement
    const raw = target.value
    if (key === 'family') {
      const family = raw as PowerFamily
      placement.setProp(placeKind, 'family', family)
      powerFamily.value = family
      return
    }
    if (key === 'mount') {
      placement.setProp(placeKind, 'mount', raw === 'wall' ? 'wall' : 'floor')
      return
    }
    if (key === 'fuelType') {
      placement.setProp(placeKind, 'fuelType', raw === 'gas' ? 'gas' : 'diesel')
      return
    }
    if (key === 'model' || key === 'refrigerant' || key === 'remark') {
      placement.setProp(placeKind, key, raw)
      return
    }
    const value = Number(raw)
    if (!Number.isFinite(value)) return
    placement.setProp(placeKind, key, Math.max(0, value))
  }

  function resetActiveSupportProps(): void {
    placement.resetProps(tool.value)
    notify('已清空该设备的预置参数，恢复默认值')
  }

  function onPlaceNumber(field: keyof PlacementSize, event: Event): void {
    const kind = activePlaceKind.value
    if (!kind) return
    setPlaceField(kind, field, eventNumber(event))
  }

  function resetActivePlacement(): void {
    resetPlacementFor(tool.value)
    notify(`已恢复「${activeToolLabel.value}」的默认尺寸`)
  }
  function place(placeTool: ToolMode, point: Point): void {
    if (placeTool === 'place-cabinet') placeCabinet(point)
    else if (placeTool === 'place-row') placeRow(point)
    else if (placeTool === 'place-power') placeSupport('power', point)
    else if (placeTool === 'place-battery') placeSupport('battery', point)
    else if (placeTool === 'place-ac') placeSupport('ac', point)
    else if (placeTool === 'place-ac-outdoor') placeSupport('ac-outdoor', point)
    else if (placeTool === 'place-generator') placeSupport('generator', point)
    else if (placeTool === 'place-ground-bar') placeSupport('ground-bar', point)
    else if (placeTool === 'place-column') placeStructure('column', point)
    else if (placeTool === 'place-keepout') placeStructure('keepout', point)
    else if (placeTool === 'place-stair') placeStair(point)
  }

  function centeredRect(point: Point, w: number, h: number): Rect {
    // 只取整到 mm：光标已经被吸附引擎对齐到参考线，这里再按 100 mm 取整会把对齐结果推走
    return {
      x: Math.round(point.x - w / 2),
      y: Math.round(point.y - h / 2),
      w: Math.round(w),
      h: Math.round(h),
    }
  }

  /** 拖拽画出的矩形直接落到对应图元（旋转角为 0）。 */
  function placeRect(placeTool: ToolMode, rect: Rect): void {
    const center = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
    if (placeTool === 'place-column') placeStructure('column', center, rect)
    else if (placeTool === 'place-keepout') placeStructure('keepout', center, rect)
    else if (placeTool === 'place-stair') placeStair(center, rect)
    else if (placeTool === 'place-power') placeSupport('power', center, rect)
    else if (placeTool === 'place-battery') placeSupport('battery', center, rect)
    else if (placeTool === 'place-ac') placeSupport('ac', center, rect)
    else if (placeTool === 'place-ac-outdoor') placeSupport('ac-outdoor', center, rect)
    else if (placeTool === 'place-generator') placeSupport('generator', center, rect)
    else if (placeTool === 'place-ground-bar') placeSupport('ground-bar', center, rect)
  }

  function placeStair(point: Point, rectOverride?: Rect): void {
    const levelId = activeLevelId.value
    const placement = placementFor('place-stair')
    const label = nextManualLabel(
      '楼梯',
      doc.value.stairs.map((stair) => stair.label),
    )
    const id = makeId('stair')
    update((draft) => {
      const level = draft.levels.find((item) => item.id === levelId) ?? draft.levels[0]!
      draft.stairs.push({
        id,
        kind: 'stair',
        levelId: level.id,
        rect: rectOverride
          ? { ...rectOverride }
          : centeredRect(point, placement?.w ?? 2400, placement?.h ?? 2400),
        fromLevelId: level.id,
        toLevelId: stairTargetLevel(draft, level.id),
        direction: 'up',
        width: placement?.width ?? 1200,
        label,
        locked: true,
      })
    }, '放楼梯')
    tool.value = 'select'
    selection.value = id
    notify(
      doc.value.levels.length < 2
        ? '楼梯已放置；只有一层时只是符号，可先加 2F'
        : '楼梯已放置，可在右侧改起止楼层',
    )
  }

  function roundedOpening(point: Point, angle: number): { point: Point; angle: number } {
    return {
      point: { x: Math.round(point.x), y: Math.round(point.y) },
      angle: Math.round(angle * 10) / 10,
    }
  }

  function placeOpening(payload: {
    kind: OpeningKind
    point: Point
    angle: number
    wallEdgeIndex: number
    width: number
  }): void {
    const level = activeLevel.value
    const prefix = OPENING_LABELS[payload.kind]
    const label = nextManualLabel(
      prefix,
      doc.value.openings.map((opening) => opening.label),
    )
    const id = makeId('opening')
    const pose = roundedOpening(payload.point, payload.angle)
    update((draft) => {
      draft.openings.push({
        id,
        kind: 'opening',
        levelId: level.id,
        openingKind: payload.kind,
        point: pose.point,
        angle: pose.angle,
        width: Math.max(100, Math.round(payload.width)),
        wallEdgeIndex: payload.wallEdgeIndex,
        label,
        locked: true,
      })
    }, `放${prefix}`)
    selection.value = id
    notify(`${prefix}已贴墙放置；拖动可沿墙移动`)
  }

  function commitOpening(id: string, point: Point, angle: number, wallEdgeIndex: number): void {
    const pose = roundedOpening(point, angle)
    update((draft) => {
      const opening = draft.openings.find((item) => item.id === id)
      if (!opening) return
      opening.point = pose.point
      opening.angle = pose.angle
      opening.wallEdgeIndex = wallEdgeIndex
    }, '移动门窗')
  }

  function allLabels(): string[] {
    return doc.value.items.map((item) => ('label' in item ? item.label : ''))
  }

  function placeCabinet(point: Point): void {
    const { cabinetW, cabinetD } = doc.value.rules
    let best: { row: SceneRow; center: Point; distance: number } | null = null
    for (const row of scene.value.rows) {
      for (const slot of row.slots) {
        if (slot.state === 'locked' || slot.state === 'blocked') continue
        const distance = Math.hypot(point.x - slot.center.x, point.y - slot.center.y)
        if (!best || distance < best.distance) {
          best = { row, center: slot.center, distance }
        }
      }
    }
    const label = nextManualLabel('M', allLabels())
    const id = makeId('man-cab')
    const rect = best
      ? {
          x: Math.round((best.center.x - cabinetW / 2) / 10) * 10,
          y: Math.round((best.center.y - cabinetD / 2) / 10) * 10,
          w: cabinetW,
          h: cabinetD,
        }
      : {
          x: Math.round((point.x - cabinetW / 2) / 100) * 100,
          y: Math.round((point.y - cabinetD / 2) / 100) * 100,
          w: cabinetW,
          h: cabinetD,
        }
    const item: EquipmentItem = {
      id,
      kind: 'cabinet',
      rect,
      label,
      rotation: best ? best.row.angle : 0,
      locked: true,
      ...(best ? { rowId: best.row.id } : {}),
    }
    update((draft) => {
      draft.items.push(item)
    }, '放机柜')
    selection.value = id
    notify(
      best
        ? `机柜 ${label} 已锁定在 ${best.row.label} 列`
        : `机柜 ${label} 已自由放置；自动补足会避开它`,
    )
  }

  function placeRow(point: Point): void {
    const count = doc.value.auto.perRow > 0 ? doc.value.auto.perRow : 3
    const label = nextRowLabel(scene.value.rows.map((row) => row.label))
    const id = makeId('man-row')
    const row: RowItem = {
      id,
      kind: 'row',
      axis: 'x',
      x: Math.round(point.x / 100) * 100,
      y: Math.round(point.y / 100) * 100,
      length: count * doc.value.rules.cabinetW,
      label,
      angle: 0,
      locked: true,
    }
    update((draft) => {
      draft.items.push(row)
    }, '加行带')
    selection.value = id
  }

  function supportSize(
    kind: 'power' | 'battery' | 'ac' | 'ac-outdoor' | 'generator' | 'ground-bar',
  ): {
    w: number
    h: number
    rotation: number
  } {
    const placement = placementFor(`place-${kind}` as ToolMode)
    if (placement) return { w: placement.w, h: placement.h, rotation: placement.rotation }
    const preset = supportDefault(kind, kind === 'power' ? powerFamily.value : undefined, doc.value)
    return { w: preset.w, h: preset.d, rotation: 0 }
  }

  function placeSupport(
    kind: 'power' | 'battery' | 'ac' | 'ac-outdoor' | 'generator' | 'ground-bar',
    point: Point,
    rectOverride?: Rect,
  ): void {
    const size = supportSize(kind)
    const { w, h } = rectOverride ?? { w: size.w, h: size.h }
    const family = kind === 'power' ? powerFamily.value : undefined
    const rect = rectOverride ?? centeredRect(point, w, h)
    const label = nextSupportLabel(kind, family, new Set(allLabels()), rect)
    const id = makeId(`man-${kind}`)
    const remembered = activePlaceKind.value === kind ? placement.propFor(kind) : {}
    const preset = supportDefault(kind, family, doc.value)
    const props = propsOf(
      kind,
      {
        ...preset,
        ...remembered,
        ...(family ? { family } : {}),
        mount: remembered.mount ?? preset.mount,
      } as SupportProps,
      doc.value,
    )
    const item: EquipmentItem = {
      id,
      kind,
      rect,
      label,
      rotation: rectOverride ? 0 : size.rotation,
      props,
      locked: true,
    }
    update((draft) => {
      draft.items.push(item)
    }, '放配套')
    selection.value = id
  }

  function placeStructure(kind: 'column' | 'keepout', point: Point, rectOverride?: Rect): void {
    const placement = placementFor(kind === 'column' ? 'place-column' : 'place-keepout')
    const w = rectOverride?.w ?? placement?.w ?? (kind === 'column' ? 400 : 1000)
    const h = rectOverride?.h ?? placement?.h ?? (kind === 'column' ? 400 : 1000)
    const label = nextManualLabel(kind === 'column' ? 'C' : '禁布', allLabels())
    const id = makeId(`man-${kind}`)
    const item: ColumnItem | KeepoutItem = {
      id,
      kind,
      rect: rectOverride ?? centeredRect(point, w, h),
      label,
      locked: true,
    }
    update(
      (draft) => {
        draft.items.push(item)
      },
      kind === 'column' ? '加柱' : '加禁布',
    )
    selection.value = id
  }

  return {
    placementPropText,
    setPlacementProp,
    resetActiveSupportProps,
    onPlaceNumber,
    resetActivePlacement,
    place,
    centeredRect,
    placeRect,
    placeStair,
    placeOpening,
    commitOpening,
    placeCabinet,
    placeRow,
    placeSupport,
    placeStructure,
  }
}
