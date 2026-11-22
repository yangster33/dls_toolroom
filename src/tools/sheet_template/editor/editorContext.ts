/**
 * 页面级编辑器上下文：用 provide/inject 把 useSheetEditor 的返回对象交给各面板，
 * 面板只 inject 一次、解构所需字段，避免每层传十几个 props。
 */
import { inject, type InjectionKey } from 'vue'
import type { useSheetEditor } from '../useSheetEditor'

export type SheetEditorContext = ReturnType<typeof useSheetEditor>

export const SHEET_EDITOR_KEY: InjectionKey<SheetEditorContext> = Symbol('sheet-editor')

export function useSheetEditorContext(): SheetEditorContext {
  const editor = inject(SHEET_EDITOR_KEY)
  if (!editor) throw new Error('图签编辑器上下文未注入')
  return editor
}
