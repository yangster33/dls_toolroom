/**
 * 编辑器域 composable 的行为测试：历史、单元格编辑、纸张、视图、视口、持久化。
 *
 * 这些用例锁住 B4 的核心承诺：所有写文档的命令都进撤销栈，
 * 草稿损坏只提示不覆盖，显示开关只有一个真值。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref, type Ref } from 'vue'
import { createDefaultDocument, createTemplate } from '../model/presets'
import type { SheetDocument } from '../model/types/model'
import { createDefaultViewState } from '../sheetView'
import { useSheetHistory } from '../editor/useSheetHistory'
import { useSheetSelection } from '../editor/useSheetSelection'
import { useSheetCellEdit } from '../editor/useSheetCellEdit'
import { useSheetPaper } from '../editor/useSheetPaper'
import { useSheetView } from '../editor/useSheetView'
import { useSheetViewport } from '../editor/useSheetViewport'
import { useSheetPersistence } from '../editor/useSheetPersistence'
import { withSetup } from './helpers/withSetup'

function newDoc(): SheetDocument {
  return createDefaultDocument('gb')
}

function paperOptions(doc: Ref<SheetDocument>) {
  return {
    doc,
    fontCustom: ref(false),
    mutate: (fn: () => boolean | void) => fn(),
    selectCell: () => {},
    flash: () => {},
  }
}

/** jsdom 默认没有可用的 localStorage（opaque origin），这里装一个 Map 桩。 */
function installStorage(): void {
  const store = new Map<string, string>()
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, String(value)),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size
      },
    },
  })
}

beforeEach(() => {
  installStorage()
  window.localStorage.clear()
})

describe('编辑器 · 历史事务', () => {
  it('mutate 记录一条历史，undo / redo 往返', () => {
    const doc = ref(newDoc())
    const flasher = { message: '' }
    const history = useSheetHistory({
      doc,
      flash: (message) => {
        flasher.message = message
      },
    })
    const before = doc.value.template.margins.top
    history.mutate(() => {
      doc.value.template.margins.top = 20
    })
    expect(history.history.value.length).toBe(1)
    history.undo()
    expect(doc.value.template.margins.top).toBe(before)
    expect(flasher.message).toBe('已撤销')
    history.redo()
    expect(doc.value.template.margins.top).toBe(20)
    expect(flasher.message).toBe('已重做')
  })

  it('回调返回 false 时不写历史（空操作不留记录）', () => {
    const doc = ref(newDoc())
    const history = useSheetHistory({ doc, flash: () => {} })
    history.mutate(() => false)
    expect(history.history.value.length).toBe(0)
  })

  it('拖拽事务无变化时不写历史，有变化时只写一条', () => {
    const doc = ref(newDoc())
    const history = useSheetHistory({ doc, flash: () => {} })
    history.onBeginEdit()
    history.onEndEdit()
    expect(history.history.value.length).toBe(0)

    history.onBeginEdit()
    doc.value.template.margins.left = 30
    history.onEndEdit()
    expect(history.history.value.length).toBe(1)
  })

  it('历史栈上限 60 条', () => {
    const doc = ref(newDoc())
    const history = useSheetHistory({ doc, flash: () => {} })
    for (let index = 0; index < 70; index += 1) {
      history.mutate(() => {
        doc.value.template.margins.top = index
      })
    }
    expect(history.history.value.length).toBe(60)
  })
})

describe('编辑器 · 选中与单元格编辑', () => {
  it('多选优先用网格 id，并给出位置提示', () => {
    const doc = ref(newDoc())
    const selection = useSheetSelection({ doc })
    const ids = doc.value.template.titleBlock.grid!.cells.slice(0, 2).map((cell) => cell.id)
    selection.selectCells(ids)
    expect(selection.isMultiSelection.value).toBe(true)
    expect(selection.selectedCells.value.length).toBe(2)
    expect(selection.selectedCellPosition.value).toBe('已选 2 个单元格')
  })

  it('字号与对齐命令进历史，且作用于全部选中格', () => {
    const doc = ref(newDoc())
    const selection = useSheetSelection({ doc })
    const history = useSheetHistory({
      doc,
      onResetSelection: () => selection.selectCell(null),
      flash: () => {},
    })
    const cellEdit = useSheetCellEdit({
      doc,
      editCell: selection.editCell,
      selectedCells: selection.selectedCells,
      isMultiSelection: selection.isMultiSelection,
      mutate: history.mutate,
    })

    const ids = doc.value.template.titleBlock.grid!.cells.slice(0, 3).map((cell) => cell.id)
    selection.selectCells(ids)
    cellEdit.setCellFontSizeValue(9)
    expect(history.history.value.length).toBe(1)
    for (const id of ids) {
      const cell = doc.value.template.titleBlock.grid!.cells.find((item) => item.id === id)!
      expect(cell.fontSize).toBe(9)
    }

    history.undo()
    for (const id of ids) {
      const cell = doc.value.template.titleBlock.grid!.cells.find((item) => item.id === id)!
      expect(cell.fontSize).toBeUndefined()
    }
  })

  it('文字输入本身不进历史（由 focus/blur 事务兜底）', () => {
    const doc = ref(newDoc())
    const selection = useSheetSelection({ doc })
    const history = useSheetHistory({ doc, flash: () => {} })
    const cellEdit = useSheetCellEdit({
      doc,
      editCell: selection.editCell,
      selectedCells: selection.selectedCells,
      isMultiSelection: selection.isMultiSelection,
      mutate: history.mutate,
    })
    const target = doc.value.template.titleBlock.grid!.cells[0]!
    selection.selectCell(target.id)
    cellEdit.setContentText({ target: { value: '甲' } } as unknown as Event)
    expect(history.history.value.length).toBe(0)
    // 预设格（有 label 无 text）写回 label，避免 label + text 重复
    expect(target.text ?? target.label).toBe('甲')
  })
})

describe('编辑器 · 纸张与字高', () => {
  it('边距命令可撤销', () => {
    const doc = ref(newDoc())
    const history = useSheetHistory({ doc, flash: () => {} })
    const paper = useSheetPaper({
      doc,
      fontCustom: ref(false),
      mutate: history.mutate,
      selectCell: () => {},
      flash: () => {},
    })
    paper.setMargin('top', 12)
    expect(doc.value.template.margins.top).toBe(12)
    history.undo()
    expect(doc.value.template.margins.top).toBe(10)
  })

  it('改图签宽高会同步归一网格，避免自造校验警告', () => {
    const doc = ref(newDoc())
    const paper = useSheetPaper(paperOptions(doc))
    paper.setTitleBlockWidth(200)
    const grid = doc.value.template.titleBlock.grid!
    const total = grid.columns.reduce((sum, track) => sum + track.size, 0)
    expect(doc.value.template.titleBlock.width).toBe(200)
    expect(total).toBeCloseTo(200, 1)
  })

  it('切 A4 会重算边距与推荐字高', () => {
    const doc = ref(newDoc())
    const paper = useSheetPaper(paperOptions(doc))
    paper.setPaper('A4')
    expect(doc.value.template.paper.size).toBe('A4')
    expect(doc.value.template.margins.left).toBe(25)
    expect(doc.value.template.margins.right).toBe(5)
    expect(doc.value.template.styles.textStyles.body!.fontSize).toBe(3.5)
  })

  it('字高命令进入历史', () => {
    const doc = ref(newDoc())
    const history = useSheetHistory({ doc, flash: () => {} })
    const paper = useSheetPaper({
      doc,
      fontCustom: ref(false),
      mutate: history.mutate,
      selectCell: () => {},
      flash: () => {},
    })
    const before = doc.value.template.styles.textStyles.body!.fontSize
    paper.setTextStyleFontSize('body', 6)
    expect(doc.value.template.styles.textStyles.body!.fontSize).toBe(6)
    history.undo()
    expect(doc.value.template.styles.textStyles.body!.fontSize).toBe(before)
  })
})

describe('编辑器 · 视图与视口', () => {
  it('显示开关只有 groups 一个真值', () => {
    const viewState = ref(createDefaultViewState())
    const view = useSheetView({ viewState, centerTab: ref<'grid' | 'preview'>('preview') })
    expect(view.showGrid.value).toBe(true)
    view.toggleView('grid', false)
    expect(view.showGrid.value).toBe(false)
    expect(viewState.value.groups.grid).toBe(false)
    view.setAllView(false)
    expect(view.showTooltips.value).toBe(false)
  })

  it('缩放夹在 0.2–3，适应模式恢复', () => {
    const doc = ref(newDoc())
    const viewport = useSheetViewport({ doc })
    viewport.setZoom(5)
    expect(viewport.zoom.value).toBe(3)
    viewport.setZoom(0.01)
    expect(viewport.zoom.value).toBe(0.2)
    viewport.fitToWindow()
    expect(viewport.fitMode.value).toBe(true)
    expect(viewport.zoomLabel.value).toBe('适应')
  })
})

describe('编辑器 · 本地草稿', () => {
  function mountPersistence(initial: SheetDocument) {
    const doc = ref(initial)
    const viewState = ref(createDefaultViewState())
    const dxfCalibrate = ref(true)
    const dxfTextScale = ref(1)
    return withSetup(() => {
      const persistence = useSheetPersistence({
        doc,
        viewState,
        dxfCalibrate,
        dxfTextScale,
        snapshot: () => JSON.parse(JSON.stringify(doc.value)) as SheetDocument,
        mutate: (fn: () => boolean | void) => fn(),
        ensureTextStyles: () => {},
        selectFirstCell: () => {},
        setCenterTabGrid: () => {},
        flash: () => {},
      })
      return { ...persistence, doc, viewState }
    })
  }

  it('损坏草稿只提示、不覆盖当前文档；恢复后转网格', () => {
    const broken = createDefaultDocument('gb')
    broken.template.margins.left = 999 // 左右边距之和超过纸张宽度 → error
    window.localStorage.setItem('dls.sheet-template.v2', JSON.stringify(broken))

    const current = createTemplate('minimal', 'A4', 'portrait')
    const mounted = mountPersistence({ schemaVersion: 2, template: current })
    expect(mounted.result.draftNotice.value?.errors).toBeGreaterThan(0)
    expect(mounted.result.doc.value.template.id).toBe(current.id)

    mounted.result.restoreDraft()
    expect(mounted.result.doc.value.template.titleBlock.layoutMode).toBe('grid')
    expect(mounted.result.draftNotice.value).toBeNull()
    mounted.unmount()
  })

  it('清理旧版 v1 键，并忽略 v1 草稿', () => {
    window.localStorage.setItem('dls.sheet-template.v1', '{}')
    window.localStorage.setItem(
      'dls.sheet-template.v2',
      JSON.stringify({ schemaVersion: 1, template: {} }),
    )
    const mounted = mountPersistence(createDefaultDocument('gb'))
    expect(window.localStorage.getItem('dls.sheet-template.v1')).toBeNull()
    expect(window.localStorage.getItem('dls.sheet-template.v2')).toBeNull()
    mounted.unmount()
  })

  it('文档变化后 250ms 防抖写入草稿', async () => {
    vi.useFakeTimers()
    const mounted = mountPersistence(createDefaultDocument('gb'))
    mounted.result.doc.value.template.margins.top = 33
    await nextTick()
    vi.advanceTimersByTime(300)
    const raw = window.localStorage.getItem('dls.sheet-template.v2')
    expect(raw).toBeTruthy()
    expect(JSON.parse(raw!).template.margins.top).toBe(33)
    mounted.unmount()
    vi.useRealTimers()
  })
})
