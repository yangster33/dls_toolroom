/**
 * 键盘层：工具快捷键、方向键微调（1/10/100）、空格临时手型、撤销/重做。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { stepSpec } from '../../model/steps'
import { toolSpecOf } from '../../ui/toolSpecs'
import type { Point } from '../../types'
import type { ToolMode } from '../../model/types'
import type { LayoutSession } from '../session'
import type { useLayoutTools } from './useLayoutTools'
import type { useLayoutSelection } from './useLayoutSelection'

export function useLayoutKeyboard(
  session: LayoutSession,
  tools: ReturnType<typeof useLayoutTools>,
  selectionApi: ReturnType<typeof useLayoutSelection>,
) {
  const {
    tool,
    selection,
    selectionIds,
    activeStep,

    canvasRef,
    undo,
    redo,
    canUndo,
    canRedo,
    notify,
    brush,
  } = session
  const { MODE_TOOL_KEYS } = tools
  const { exitBrush, nudgeSelectionBy } = selectionApi

  const cursorWorld = ref<Point | null>(null)
  const spacePrevTool = ref<ToolMode | null>(null)

  function isTypingTarget(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement | null
    if (!target) return false
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return true
    if (target.isContentEditable) return true
    return target.closest('button, a, [role="button"]') !== null
  }

  /** 单键切工具（只列当前步骤开放的工具，避免按了没反应的"幽灵快捷键"）。 */
  const TOOL_KEYS: Record<string, ToolMode> = {
    v: 'select',
    s: 'format-brush',
    h: 'pan',
    m: 'measure',
    w: 'draw-room',
    g: 'draw-guide',
    c: 'place-column',
    d: 'place-door',
    n: 'place-window',
    t: 'draw-tray',
    r: 'place-row',
    b: 'place-cabinet',
    p: 'place-power',
    a: 'place-ac',
  }

  /** 方向键微调：1mm / Alt 10mm / Shift 100mm；多选时整组生效。返回是否处理。 */
  function handleNudgeKey(event: KeyboardEvent): boolean {
    const ids = selectionIds.value.filter((id) => !id.startsWith('#'))
    if (!ids.length) return false
    const step = event.shiftKey ? 100 : event.altKey ? 10 : 1
    const delta = {
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    }[event.key] as [number, number] | undefined
    if (!delta) return false
    event.preventDefault()
    if (!nudgeSelectionBy(ids, delta[0], delta[1])) {
      notify('该图元不支持方向键微调（门窗随墙移动）')
    } else {
      // 微调后 1s 内的尺寸/净距气泡（多选取主选中）
      canvasRef.value?.flashNudge(ids[ids.length - 1]!)
    }
    return true
  }

  function onGlobalKeyDown(event: KeyboardEvent): void {
    if (isTypingTarget(event)) return
    if (event.key === 'Escape' && brush.value) {
      event.preventDefault()
      exitBrush()
      return
    }
    const mod = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    if (mod && key === 'z') {
      event.preventDefault()
      if (event.shiftKey) doRedo()
      else doUndo()
      return
    }
    if (mod && key === 'y') {
      event.preventDefault()
      doRedo()
      return
    }
    if (!mod && !event.altKey && key === 'f') {
      event.preventDefault()
      canvasRef.value?.fit()
      return
    }
    if (!mod && handleNudgeKey(event)) return
    if (!mod && !event.altKey && !event.shiftKey && TOOL_KEYS[key]) {
      const next = TOOL_KEYS[key]!
      if (next === 'format-brush' && tool.value === 'format-brush') {
        event.preventDefault()
        exitBrush()
        return
      }
      const allowed = stepSpec(activeStep.value).tools
      if (allowed.includes(next) || MODE_TOOL_KEYS.includes(next)) {
        event.preventDefault()
        tool.value = next
        notify(`工具：${toolSpecOf(next).label}`)
      }
      return
    }
    if (
      event.code === 'Space' &&
      !event.repeat &&
      spacePrevTool.value === null &&
      tool.value !== 'pan'
    ) {
      spacePrevTool.value = tool.value
      tool.value = 'pan'
      event.preventDefault()
    }
  }

  function onGlobalKeyUp(event: KeyboardEvent): void {
    if (event.code !== 'Space') return
    if (spacePrevTool.value === null) return
    tool.value = spacePrevTool.value
    spacePrevTool.value = null
  }

  function doUndo(): void {
    if (!canUndo.value) return
    undo()
    selection.value = null
  }

  function doRedo(): void {
    if (!canRedo.value) return
    redo()
    selection.value = null
  }

  onMounted(() => {
    window.addEventListener('keydown', onGlobalKeyDown)
    window.addEventListener('keyup', onGlobalKeyUp)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onGlobalKeyDown)
    window.removeEventListener('keyup', onGlobalKeyUp)
  })

  return {
    cursorWorld,
    isTypingTarget,
    handleNudgeKey,
    onGlobalKeyDown,
    onGlobalKeyUp,
    doUndo,
    doRedo,
  }
}
