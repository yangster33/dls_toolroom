/* oxlint-disable no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 选中/拖拽集合：pose 查找、选中框、框选矩形。 */
import { computed } from 'vue'
import type { Point, Rect } from '../../types'

type Pose = { rect: Rect; angle: number; origin: Point }
import { draggedBox, itemBox } from '../../model/multiSelect'
import { centerOf, poseTransform } from '../geometry/primitives'

export function useCanvasSelection(props: any, d: Record<string, any>) {
  const {
    drag,
    activeOutline,
    scene,
    screen,
    centerOf,
    itemBox,
    draggedBox,
    boxOf,
    activeLevelId,
    viewRect,
  } = d
  function findPose(id: string): Pose | null {
    const equipment = props.scene.equipment.find((item: any) => item.id === id)
    if (equipment) {
      return { rect: equipment.rect, angle: equipment.rotation, origin: centerOf(equipment.rect) }
    }
    const row = props.scene.rows.find((item: any) => item.id === id)
    if (row) {
      return {
        rect: { x: row.x, y: row.y, w: row.length, h: row.depth },
        angle: row.angle,
        origin: { x: row.x, y: row.y },
      }
    }
    const stair = props.scene.stairs.find((item: any) => item.id === id)
    if (stair) {
      return { rect: stair.rect, angle: 0, origin: centerOf(stair.rect) }
    }
    const manual = props.doc.items.find((item: any) => item.id === id)
    if (manual && (manual.kind === 'column' || manual.kind === 'keepout')) {
      return { rect: manual.rect, angle: 0, origin: centerOf(manual.rect) }
    }
    return null
  }

  const selectedPose = computed<Pose | null>(() => {
    if (!props.selection) return null
    if (drag.value?.type === 'item' && drag.value.id === props.selection) {
      const pose = findPose(props.selection)
      if (!pose) return null
      const dx = drag.value.current.x - pose.rect.x
      const dy = drag.value.current.y - pose.rect.y
      return {
        rect: drag.value.current,
        angle: pose.angle,
        origin: { x: pose.origin.x + dx, y: pose.origin.y + dy },
      }
    }
    return findPose(props.selection)
  })

  /** 当前选中集合：优先 props.selectionIds，缺省回落到单值 `selection`。 */
  const selectedIds = computed<string[]>(() => {
    if (props.selectionIds && props.selectionIds.length > 0) return props.selectionIds
    return props.selection ? [props.selection] : []
  })

  function isSelected(id: string): boolean {
    return selectedIds.value.includes(id)
  }

  /** 多选时主选中（右栏单值面板认它）用实线加粗区分。 */
  function isPrimary(id: string): boolean {
    return selectedIds.value.length > 1 && props.selection === id
  }

  /** 多选时每个选中项的外接框（单选仍用跟随角度的姿态框）。 */
  const selectedBoxes = computed(() => {
    if (selectedIds.value.length <= 1) return []
    const out: Array<{
      id: string
      box: NonNullable<ReturnType<typeof itemBox>>
      primary: boolean
    }> = []
    for (const id of selectedIds.value) {
      const box = itemBox(props.doc, props.scene, id, activeLevelId.value)
      if (box) out.push({ id, box, primary: isPrimary(id) })
    }
    return out
  })

  /** 多选拖动时的整体预览框（世界坐标）。 */
  const groupDragBox = computed(() => {
    const state = drag.value
    if (!state || state.type !== 'group') return null
    return draggedBox(
      props.doc,
      props.scene,
      state.ids,
      state.delta.x,
      state.delta.y,
      activeLevelId.value,
    )
  })

  /** 框选矩形（世界坐标，已归一化）。 */
  const boxRect = computed<Rect | null>(() => {
    const state = drag.value
    if (!state || state.type !== 'box') return null
    const x = Math.min(state.start.x, state.current.x)
    const y = Math.min(state.start.y, state.current.y)
    return {
      x,
      y,
      w: Math.abs(state.current.x - state.start.x),
      h: Math.abs(state.current.y - state.start.y),
    }
  })

  const rowTransform = (row: { x: number; y: number; angle: number }): string | undefined =>
    Math.abs(row.angle) < 1e-6 ? undefined : `rotate(${row.angle} ${row.x} ${row.y})`

  const equipmentTransform = (item: { rect: Rect; rotation: number }): string | undefined =>
    poseTransform(item.rotation, centerOf(item.rect))

  const vertexHitRadius = computed(() => Math.max(120, viewRect.value.w / 60))

  return {
    findPose,
    selectedPose,
    selectedIds,
    isSelected,
    selectedBoxes,
    groupDragBox,
    boxRect,
    rowTransform,
    equipmentTransform,
    vertexHitRadius,
  }
}

