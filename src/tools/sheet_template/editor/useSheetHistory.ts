/**
 * 撤销 / 重做事务：快照、提交、拖拽事务与历史上限。
 *
 * `mutate(fn)` 先拍快照再执行；回调返回 `false` 表示没有实际变更，
 * 丢弃快照、不写历史（合并失败、目标格不存在等空操作不留记录）。
 */
import { ref, type Ref } from 'vue'
import type { SheetDocument } from '../model/types/model'

export interface SheetHistoryOptions {
  doc: Ref<SheetDocument>
  /** 撤销 / 重做后清空选中（由调用方决定语义） */
  onResetSelection?: () => void
  flash: (message: string) => void
}

const HISTORY_LIMIT = 60

export function useSheetHistory(options: SheetHistoryOptions) {
  const { doc, onResetSelection, flash } = options
  const history = ref<SheetDocument[]>([])
  const future = ref<SheetDocument[]>([])
  const dragSnapshot = ref<SheetDocument | null>(null)

  function snapshot(): SheetDocument {
    return JSON.parse(JSON.stringify(doc.value)) as SheetDocument
  }

  function pushHistory(before: SheetDocument): void {
    history.value.push(before)
    if (history.value.length > HISTORY_LIMIT) history.value.shift()
    future.value = []
  }

  function mutate(fn: () => boolean | void): void {
    const before = snapshot()
    if (fn() === false) return
    pushHistory(before)
  }

  function onBeginEdit(): void {
    dragSnapshot.value = snapshot()
  }

  function onEndEdit(): void {
    const before = dragSnapshot.value
    dragSnapshot.value = null
    if (!before) return
    if (JSON.stringify(before) === JSON.stringify(doc.value)) return
    pushHistory(before)
  }

  function undo(): void {
    const previous = history.value.pop()
    if (!previous) return
    future.value.push(snapshot())
    doc.value = previous
    onResetSelection?.()
    flash('已撤销')
  }

  function redo(): void {
    const next = future.value.pop()
    if (!next) return
    history.value.push(snapshot())
    doc.value = next
    onResetSelection?.()
    flash('已重做')
  }

  return {
    history,
    future,
    dragSnapshot,
    snapshot,
    mutate,
    onBeginEdit,
    onEndEdit,
    undo,
    redo,
  }
}
