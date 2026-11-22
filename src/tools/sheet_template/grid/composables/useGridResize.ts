/**
 * 列宽 / 行高拖拽：手柄按下后按 px 位移换算 mm，拖拽包在 begin/end 事务里。
 */
import { onBeforeUnmount, ref, type ComputedRef, type Ref } from 'vue'
import type { TitleBlockGrid } from '../../model/types/model'

export interface GridResizeOptions {
  grid: ComputedRef<TitleBlockGrid>
  scale: Ref<number>
  onBeginEdit: () => void
  onEndEdit: () => void
  onResizeColumn: (index: number, size: number) => void
  onResizeRow: (index: number, size: number) => void
}

interface ResizeState {
  axis: 'col' | 'row'
  index: number
  start: number
  size: number
}

export function useGridResize(options: GridResizeOptions) {
  const { grid, scale, onBeginEdit, onEndEdit, onResizeColumn, onResizeRow } = options
  const resize = ref<ResizeState | null>(null)

  function onResizeMove(event: PointerEvent): void {
    const state = resize.value
    if (!state) return
    const delta = state.axis === 'col' ? event.clientX - state.start : event.clientY - state.start
    const size = Math.max(2, Math.round((state.size + delta / scale.value) * 10) / 10)
    if (state.axis === 'col') onResizeColumn(state.index, size)
    else onResizeRow(state.index, size)
  }

  function onResizeEnd(): void {
    window.removeEventListener('pointermove', onResizeMove)
    if (resize.value) onEndEdit()
    resize.value = null
  }

  function start(axis: 'col' | 'row', event: PointerEvent, index: number, size: number): void {
    onBeginEdit()
    resize.value = {
      axis,
      index,
      start: axis === 'col' ? event.clientX : event.clientY,
      size,
    }
    const target = event.currentTarget as Element | null
    target?.setPointerCapture?.(event.pointerId)
    window.addEventListener('pointermove', onResizeMove)
    window.addEventListener('pointerup', onResizeEnd, { once: true })
  }

  function startResizeColumn(event: PointerEvent, index: number): void {
    const column = grid.value.columns[index]
    if (!column) return
    start('col', event, index, column.size)
  }

  function startResizeRow(event: PointerEvent, index: number): void {
    const row = grid.value.rows[index]
    if (!row) return
    start('row', event, index, row.size)
  }

  onBeforeUnmount(() => {
    window.removeEventListener('pointermove', onResizeMove)
    window.removeEventListener('pointerup', onResizeEnd)
  })

  return { startResizeColumn, startResizeRow }
}
