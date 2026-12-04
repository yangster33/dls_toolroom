/**
 * 选中层：实体映射、单选/多选、批量对齐旋转、格式刷。
 */
import { computed } from 'vue'
import type { Point, Rect } from '../../types'
import type {
  ColumnItem,
  GuideItem,
  KeepoutItem,
  LayoutDoc,
  OpeningItem,
  SceneAcPipe,
  SceneEquipment,
  SceneRow,
  SceneStair,
  SceneTray,
} from '../../model/types'
import { decodeSelection } from '../../model/selection'
import {
  ALIGN_LABELS,
  addToSelection,
  alignSelection,
  idsInBox,
  moveItemsBy,
  normalizeSelection,
  rotateSelection,
  selectionBox,
  toggleInSelection,
  type AlignMode,
} from '../../model/multiSelect'
import { applyBrush, brushLabel, extractBrush } from '../../model/formatBrush'
import { OPENING_LABELS, SWING_OPENING_KINDS } from '../../model/levels'
import { makeId } from '../../model/doc'
import type { LayoutSession } from '../session'
import { eventNumber } from '../domEvents'

type SelectedEntity =
  | { type: 'equipment'; item: SceneEquipment }
  | { type: 'row'; item: SceneRow }
  | { type: 'tray'; item: SceneTray }
  | { type: 'pipe'; item: SceneAcPipe }
  | { type: 'stair'; item: SceneStair }
  | { type: 'opening'; item: OpeningItem }
  | { type: 'guide'; item: GuideItem }
  | { type: 'column'; item: ColumnItem }
  | { type: 'keepout'; item: KeepoutItem }
  | { type: 'edge'; index: number; length: number; angle: number }
  | { type: 'vertex'; index: number; point: Point }

export function useLayoutSelection(session: LayoutSession) {
  const {
    doc,
    scene,
    activeLevel,
    activeLevelId,
    selection,
    selectionIds,
    update,
    commit,
    notify,
    tool,
    brush,
  } = session

  function entityOf(id: string | null): SelectedEntity | null {
    if (!id) return null
    const part = decodeSelection(id)
    if (part) {
      const outline = activeLevel.value.outline
      if (part.kind === 'vertex') {
        const point = outline[part.index]
        return point ? { type: 'vertex', index: part.index, point } : null
      }
      const start = outline[part.index]
      const end = outline[(part.index + 1) % outline.length]
      if (!start || !end) return null
      const length = Math.hypot(end.x - start.x, end.y - start.y)
      const angle = ((Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI + 360) % 360
      return { type: 'edge', index: part.index, length, angle }
    }
    const equipment = scene.value.equipment.find((item) => item.id === id)
    if (equipment) return { type: 'equipment', item: equipment }
    const row = scene.value.rows.find((item) => item.id === id)
    if (row) return { type: 'row', item: row }
    const tray = scene.value.trays.find((item) => item.id === id)
    if (tray) return { type: 'tray', item: tray }
    const pipe = scene.value.acPipes.find((item) => item.id === id)
    if (pipe) return { type: 'pipe', item: pipe }
    const stair = scene.value.stairs.find((item) => item.id === id)
    if (stair) return { type: 'stair', item: stair }
    const opening = doc.value.openings.find((item) => item.id === id)
    if (opening) return { type: 'opening', item: opening }
    const guide = (doc.value.guides ?? []).find((item) => item.id === id)
    if (guide) return { type: 'guide', item: guide }
    const column = doc.value.items.find(
      (item): item is ColumnItem => item.id === id && item.kind === 'column',
    )
    if (column) return { type: 'column', item: column }
    const keepout = doc.value.items.find(
      (item): item is KeepoutItem => item.id === id && item.kind === 'keepout',
    )
    if (keepout) return { type: 'keepout', item: keepout }
    return null
  }

  const selectedEntity = computed(() => entityOf(selection.value))

  const outlineVertexCount = computed(() => activeLevel.value.outline.length)

  /** 选中的门窗类型是否带开启弧（单开/双开/平开），决定是否显示合页与开向控件 */
  const selectedOpeningSwing = computed(() => {
    const entity = selectedEntity.value
    if (!entity || entity.type !== 'opening') return false
    return SWING_OPENING_KINDS.includes(entity.item.openingKind)
  })

  const selectedEntityLabel = computed(() => {
    const entity = selectedEntity.value
    if (!entity) return ''
    if (entity.type === 'vertex') return `P${entity.index + 1}`
    if (entity.type === 'edge') {
      return `P${entity.index + 1}→P${((entity.index + 1) % outlineVertexCount.value) + 1}`
    }
    if (entity.type === 'row') return `${entity.item.label} 列`
    if (entity.type === 'tray') return entity.item.role === 'main' ? '主干走线架' : '分支走线架'
    if (entity.type === 'pipe') return entity.item.label
    return entity.item.label
  })

  function entityTypeLabelOf(entity: SelectedEntity | null): string {
    if (!entity) return ''
    if (entity.type === 'vertex') return '墙顶点'
    if (entity.type === 'edge') return '墙边'
    if (entity.type === 'equipment') {
      return (
        {
          cabinet: '机柜',
          power: '电源',
          battery: '电池',
          ac: '空调',
          'ac-outdoor': '空调室外机',
          generator: '油机',
          'ground-bar': '接地排',
          column: '柱',
        }[entity.item.kind] ?? entity.item.kind
      )
    }
    if (entity.type === 'opening') return OPENING_LABELS[entity.item.openingKind]
    return {
      row: '行带',
      tray: '走线架',
      pipe: '冷媒铜管',
      stair: '楼梯',
      guide: '辅助线',
      column: '柱',
      keepout: '禁布',
    }[entity.type]
  }

  const selectedEntityTypeLabel = computed(() => entityTypeLabelOf(selectedEntity.value))

  /* ---------------- 多选（选择层地基） ---------------- */

  const multiSelected = computed(() => selectionIds.value.length > 1)
  const multiCount = computed(() => selectionIds.value.length)
  const multiBox = computed(() =>
    multiSelected.value
      ? selectionBox(doc.value, scene.value, selectionIds.value, activeLevelId.value)
      : null,
  )
  const multiSummary = computed(() => {
    const counts = new Map<string, number>()
    for (const id of selectionIds.value) {
      const label = entityTypeLabelOf(entityOf(id)) || '对象'
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    return [...counts.entries()].map(([label, count]) => `${label}×${count}`).join(' · ')
  })

  /** 多选共同尺寸：全是矩形类且宽/深一致时给具体值，否则 null（显示「—」）。 */
  const multiSize = computed<{ w: number | null; h: number | null } | null>(() => {
    const ids = selectionIds.value
    if (ids.length < 2) return null
    const widths = new Set<number>()
    const heights = new Set<number>()
    for (const id of ids) {
      const entity = entityOf(id)
      if (!entity) return null
      if (
        entity.type !== 'equipment' &&
        entity.type !== 'column' &&
        entity.type !== 'keepout' &&
        entity.type !== 'stair'
      ) {
        return null
      }
      // 转了 90° 的对象，外接盒宽深与 rect 宽深互换，不能直接改
      if (entity.type === 'equipment' && (entity.item.rotation ?? 0) % 180 !== 0) return null
      const box = itemBoxOf(id)
      if (!box) return null
      widths.add(Math.round(box.width))
      heights.add(Math.round(box.height))
    }
    return {
      w: widths.size === 1 ? [...widths][0]! : null,
      h: heights.size === 1 ? [...heights][0]! : null,
    }
  })

  function itemBoxOf(id: string) {
    return selectionBox(doc.value, scene.value, [id], activeLevelId.value)
  }

  /** 画布 `select`：单选替换；格式刷工具下点空白 = 退出格式刷 */
  function onCanvasSelect(id: string | null): void {
    if (id === null && tool.value === 'format-brush' && brush.value) {
      exitBrush()
      return
    }
    selection.value = id
  }

  /** Ctrl 单击：切换去留 */
  function onToggleSelect(id: string): void {
    if (id.startsWith('#')) {
      selectionIds.value = [id]
      return
    }
    selectionIds.value = toggleInSelection(selectionIds.value, id)
  }

  /** Shift 单击：并入集合 */
  function onAddSelect(id: string): void {
    if (id.startsWith('#')) {
      selectionIds.value = [id]
      return
    }
    selectionIds.value = addToSelection(selectionIds.value, id)
  }

  /** 空白拖框 */
  function onSelectBox(rect: Rect): void {
    const ids = idsInBox(doc.value, scene.value, rect, activeLevelId.value)
    selectionIds.value = normalizeSelection(ids)
    if (ids.length) notify(`框选 ${ids.length} 项`)
  }

  /**
   * 整排选中：入参可以是**机柜**（展开它所在行带）或**行带**（直接展开该排）。
   *
   * 点中的那台作为主选中；其它图元退化成单选，避免双击手感丢失。
   */
  function onSelectRow(id: string): void {
    const cabinet = scene.value.equipment.find(
      (equipment) => equipment.id === id && equipment.kind === 'cabinet',
    )
    const rowId = cabinet?.rowId ?? (scene.value.rows.some((row) => row.id === id) ? id : undefined)
    if (!rowId) {
      selection.value = id
      return
    }
    const ids = scene.value.equipment
      .filter((equipment) => equipment.kind === 'cabinet' && equipment.rowId === rowId)
      .map((equipment) => equipment.id)
    if (ids.length === 0) return
    const primary = cabinet?.id ?? ids[ids.length - 1]!
    selectionIds.value = [...ids.filter((equipmentId) => equipmentId !== primary), primary]
    if (ids.length > 1) notify(`整排选中 ${ids.length} 台机柜`)
  }

  function clearSelection(): void {
    selectionIds.value = []
  }

  /** 批量操作后把"自动项转固定"的旧 id 映射到新 id，保证选中态不丢。 */
  function remapSelection(replacements: Array<{ from: string; to: string }>): void {
    if (!replacements.length) return
    const map = new Map(replacements.map((entry) => [entry.from, entry.to]))
    selectionIds.value = selectionIds.value.map((id) => map.get(id) ?? id)
  }

  /** 整组拖动（画布松手一次提交） */
  function commitMoveMany(ids: string[], dx: number, dy: number): void {
    const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
    const outcome = moveItemsBy(draft, scene.value, ids, dx, dy, makeId)
    if (!outcome.moved.length && !outcome.fixed.length) return
    commit(draft, '整组移动')
    remapSelection(outcome.replacements)
    if (outcome.fixed.length) {
      notify(`整组移动：${outcome.fixed.length} 个自动项已转固定`)
    }
  }

  /** 集合整体微调（方向键）：1s 内同键合并为一步撤销 */
  function nudgeSelectionBy(ids: string[], dx: number, dy: number): boolean {
    const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
    const outcome = moveItemsBy(draft, scene.value, ids, dx, dy, makeId)
    if (!outcome.moved.length && !outcome.fixed.length) return false
    commit(draft, '微调', { coalesce: `nudge:${[...ids].sort().join(',')}` })
    remapSelection(outcome.replacements)
    return true
  }

  /** 六向对齐 */
  function alignMulti(mode: AlignMode): void {
    const ids = [...selectionIds.value]
    if (ids.length < 2) return
    const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
    const outcome = alignSelection(draft, scene.value, ids, mode, makeId, activeLevelId.value)
    if (!outcome.moved.length && !outcome.fixed.length) {
      notify(`${ALIGN_LABELS[mode]}：没有可移动的对象（门窗随墙）`)
      return
    }
    commit(draft, ALIGN_LABELS[mode])
    remapSelection(outcome.replacements)
    notify(`${ALIGN_LABELS[mode]}：${outcome.moved.length + outcome.fixed.length} 项`)
  }

  /** 批量旋转 90°（设备类） */
  function rotateMulti(): void {
    const ids = [...selectionIds.value]
    if (ids.length < 2) return
    const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
    const result = rotateSelection(draft, scene.value, ids, makeId)
    if (!result.rotated.length && !result.fixed.length) {
      notify('选中的图元不支持旋转（行带 / 走线架 / 门窗）')
      return
    }
    commit(draft, '批量旋转 90°')
    remapSelection(result.replacements)
    notify(`已旋转 ${result.rotated.length + result.fixed.length} 项`)
  }

  /** 多值尺寸统一下发（只对手工项与楼梯生效） */
  function multiSizeChange(field: 'w' | 'h', event: Event): void {
    const value = eventNumber(event)
    if (!Number.isFinite(value) || value < 100) return
    const ids = new Set(selectionIds.value)
    let changed = 0
    let skipped = 0
    update((draft) => {
      for (const item of draft.items) {
        if (!ids.has(item.id)) continue
        if (item.kind === 'row' || item.kind === 'tray' || item.kind === 'ac-pipe') {
          skipped += 1
          continue
        }
        if ('rotation' in item && (item.rotation ?? 0) % 180 !== 0) {
          skipped += 1
          continue
        }
        item.rect = { ...item.rect, [field]: Math.max(100, value) }
        changed += 1
      }
      for (const stair of draft.stairs) {
        if (!ids.has(stair.id)) continue
        stair.rect = { ...stair.rect, [field]: Math.max(100, value) }
        changed += 1
      }
    }, '批量改尺寸')
    const auto = selectionIds.value.length - changed - skipped
    if (auto > 0) notify(`已改 ${changed} 项；${auto} 个自动项需先拖动固定`)
  }

  /* ---------------- 格式刷 ---------------- */

  function pickBrush(id: string): boolean {
    const style = extractBrush(doc.value, scene.value, id)
    if (!style) {
      notify('这个对象不能作格式源（辅助线 / 行带没有可刷的规格）')
      return false
    }
    brush.value = { style, sourceLabel: entityTypeLabelOf(entityOf(id)) || style.label }
    notify(`格式刷：已拾取「${brushLabel(style)}」，点同类图元套用`)
    return true
  }

  /** 多选卡：把主选中当格式源 */
  function pickBrushFromPrimary(): void {
    const id = selection.value
    if (!id) return
    if (pickBrush(id)) tool.value = 'format-brush'
  }

  function brushTarget(id: string): void {
    if (!brush.value) {
      pickBrush(id)
      return
    }
    const draft = JSON.parse(JSON.stringify(doc.value)) as LayoutDoc
    const result = applyBrush(draft, scene.value, id, brush.value.style, makeId)
    if (!result.ok) {
      notify(result.reason ?? '不能套用这个格式')
      return
    }
    commit(draft, '格式刷')
    notify(result.created ? '格式已套用（该自动项已转固定）' : '格式已套用')
  }

  function exitBrush(): void {
    brush.value = null
    if (tool.value === 'format-brush') tool.value = 'select'
  }

  return {
    entityOf,
    selectedEntity,
    outlineVertexCount,
    selectedOpeningSwing,
    selectedEntityLabel,
    entityTypeLabelOf,
    selectedEntityTypeLabel,
    multiSelected,
    multiCount,
    multiBox,
    multiSummary,
    multiSize,
    itemBoxOf,
    onCanvasSelect,
    onToggleSelect,
    onAddSelect,
    onSelectBox,
    onSelectRow,
    clearSelection,
    remapSelection,
    commitMoveMany,
    nudgeSelectionBy,
    alignMulti,
    rotateMulti,
    multiSizeChange,
    pickBrush,
    pickBrushFromPrimary,
    brushTarget,
    exitBrush,
  }
}
