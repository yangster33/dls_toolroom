/**
 * 全局快捷键：撤销 / 重做 / 删除选中单元格。
 *
 * 只注册 keydown；具体动作由 facade 注入，避免键盘层依赖业务 composable。
 */
import { onBeforeUnmount, onMounted } from 'vue'

export interface SheetKeyboardOptions {
  undo: () => void
  redo: () => void
  deleteSelected: () => boolean
}

const EDITABLE = /^(INPUT|TEXTAREA|SELECT)$/

export function useSheetKeyboard(options: SheetKeyboardOptions): void {
  const { undo, redo, deleteSelected } = options

  function onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    if (target && EDITABLE.test(target.tagName)) return

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      event.preventDefault()
      redo()
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (deleteSelected()) event.preventDefault()
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
