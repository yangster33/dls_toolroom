/**
 * 图框图签页的编辑器 facade。
 *
 * 状态按域拆到 `editor/`：
 * - `useSheetHistory`：快照 / 事务 / 撤销重做；
 * - `useSheetSelection`：选中与派生单元格；
 * - `useSheetCellEdit`：内容与逐格样式；
 * - `useSheetPaper`：幅面 / 边距 / 图框 / 字高 / 预设；
 * - `useSheetView`：元素显示开关（单一真值 `groups`）；
 * - `useSheetViewport`：缩放 / 适应 / 聚焦；
 * - `useSheetKeyboard`：全局快捷键；
 * - `useSheetPersistence`：草稿与设置的本地持久化。
 *
 * 网格编辑与导出分别留在 `useSheetGrid` / `useSheetExport`；这里只做装配与公共 API 平铺。
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { createDefaultDocument } from './model/presets'
import { resolveTitleBlockCells } from './model/grid'
import { validateTemplate } from './model/validate'
import type { SheetDocument } from './model/types/model'
import { createDefaultViewState } from './sheetView'
import { alignOptions, fontPresets, paperSizes, valignOptions } from './sheetTemplateUi'
import { useSheetStatus } from './useSheetStatus'
import { useSheetGrid } from './useSheetGrid'
import { useSheetExport } from './export/useSheetExport'
import { useSheetHistory } from './editor/useSheetHistory'
import { useSheetSelection } from './editor/useSheetSelection'
import { useSheetCellEdit } from './editor/useSheetCellEdit'
import { useSheetPaper } from './editor/useSheetPaper'
import { useSheetView } from './editor/useSheetView'
import { useSheetViewport } from './editor/useSheetViewport'
import { useSheetKeyboard } from './editor/useSheetKeyboard'
import { useSheetPersistence } from './editor/useSheetPersistence'
import type { TemplatePresetKind } from './model/presets'

export function useSheetEditor() {
  const { status, flash, dispose: disposeStatus } = useSheetStatus()

  const doc = ref<SheetDocument>(createDefaultDocument('gb'))
  const viewState = ref(createDefaultViewState())
  const centerTab = ref<'grid' | 'preview'>('grid')
  const fontCustom = ref(false)

  const selection = useSheetSelection({ doc })
  const {
    selectedCellId,
    selectedCellIds,
    titleBlockCells,
    selectedCell,
    selectedGridCell,
    selectedCells,
    isMultiSelection,
    editCell,
    selectedCellPosition,
    selectCell,
    selectCells,
  } = selection

  const { history, future, dragSnapshot, snapshot, mutate, onBeginEdit, onEndEdit, undo, redo } =
    useSheetHistory({ doc, onResetSelection: () => selectCell(null), flash })

  const {
    contentText,
    contentPreset,
    cellFontFamily,
    cellFontSize,
    cellBold,
    cellValign,
    cellBorder,
    setContentText,
    resetContentText,
    setCellFontFamily,
    setCellFontSize,
    snapSelectedFontSize,
    setCellBold,
    setCellTextStyle,
    setCellAlign,
    setCellValign,
    setCellBorder,
  } = useSheetCellEdit({ doc, editCell, selectedCells, isMultiSelection, mutate })

  const paper = useSheetPaper({ doc, fontCustom, mutate, selectCell, flash })
  const view = useSheetView({ viewState, centerTab })
  const viewport = useSheetViewport({ doc })

  const issues = computed(() => validateTemplate(doc.value.template))
  const errorCount = computed(
    () => issues.value.filter((issue) => issue.severity === 'error').length,
  )
  const warningCount = computed(
    () => issues.value.filter((issue) => issue.severity === 'warning').length,
  )
  const showFrameSettings = computed(() => centerTab.value === 'preview')
  const showTitleSettings = computed(() => centerTab.value === 'grid')
  const showCellPanel = computed(() => centerTab.value === 'grid')

  const grid = useSheetGrid({
    doc,
    selectedCellId,
    selectedCellIds,
    selectedGridCell,
    centerTab,
    mutate,
    flash,
  })

  function addCell(): void {
    grid.addGridCell()
  }

  function deleteCell(): boolean {
    const id = selectedCellId.value
    if (!id) return false
    grid.withGrid((gridValue) => {
      gridValue.cells = gridValue.cells.filter((cell) => cell.id !== id)
      selectCell(null)
    }, '已删除单元格')
    return true
  }

  function duplicateCell(): void {
    const current = selectedCell.value
    if (!current) return
    grid.duplicateGridCell(current)
  }

  const exporter = useSheetExport({
    doc,
    viewState,
    selectedCellId,
    selectedCellIds,
    centerTab,
    snapshot,
    mutate,
    flash,
    ensureTextStyles: paper.ensureTextStyles,
  })

  function selectFirstCell(): void {
    const first = resolveTitleBlockCells(doc.value.template)[0]
    if (first) selectCell(first.id)
  }

  const { draftNotice, brokenDraft, restoreDraft, dismissDraft } = useSheetPersistence({
    doc,
    viewState,
    dxfCalibrate: exporter.dxfCalibrate,
    dxfTextScale: exporter.dxfTextScale,
    snapshot,
    mutate,
    ensureTextStyles: paper.ensureTextStyles,
    selectFirstCell,
    setCenterTabGrid: () => {
      centerTab.value = 'grid'
    },
    flash,
  })

  function reset(): void {
    mutate(() => {
      const kind: TemplatePresetKind =
        paper.activeTemplateKind.value === 'custom' ? 'gb' : paper.activeTemplateKind.value
      paper.resetToKind(kind)
      draftNotice.value = null
      brokenDraft.value = null
      viewport.zoom.value = 1
      flash('已恢复默认模板')
    })
  }

  useSheetKeyboard({
    undo,
    redo,
    deleteSelected: deleteCell,
  })

  onBeforeUnmount(() => {
    disposeStatus()
  })

  return {
    status,
    flash,
    doc,
    activeTemplateKind: paper.activeTemplateKind,
    selectedCellId,
    zoom: viewport.zoom,
    fitMode: viewport.fitMode,
    history,
    future,
    dragSnapshot,
    canvasScrollRef: viewport.canvasScrollRef,
    viewState,
    centerTab,
    draftNotice,
    brokenDraft,
    issues,
    errorCount,
    warningCount,
    titleBlockCells,
    selectedCell,
    selectedGridCell,
    selectedCellIds,
    selectedCells,
    isMultiSelection,
    editCell,
    contentText,
    contentPreset,
    selectedCellPosition,
    cellFontFamily,
    cellFontSize,
    cellBold,
    cellValign,
    cellBorder,
    paperLabel: paper.paperLabel,
    paperOrientationLocked: paper.paperOrientationLocked,
    zoomLabel: viewport.zoomLabel,
    textStyleKeys: paper.textStyleKeys,
    fontPreset: paper.fontPreset,
    viewTree: view.viewTree,
    fontRows: paper.fontRows,
    zoneFontRows: paper.zoneFontRows,
    showFrameSettings,
    showTitleSettings,
    showCellPanel,
    paperSizes,
    fontPresets,
    alignOptions,
    valignOptions,
    selectCell,
    selectCells,
    setFontPreset: paper.setFontPreset,
    setContentText,
    resetContentText,
    setCellFontFamily,
    setCellFontSize,
    snapSelectedFontSize,
    setCellBold,
    setCellTextStyle,
    setCellAlign,
    setCellValign,
    setCellBorder,
    setPaper: paper.setPaper,
    setOrientation: paper.setOrientation,
    setBindingEdge: paper.setBindingEdge,
    applyBindingMargins: paper.applyBindingMargins,
    applyRecommendedFonts: paper.applyRecommendedFonts,
    applyRecommendedZoneFont: paper.applyRecommendedZoneFont,
    snapFont: paper.snapFont,
    setTemplateKind: paper.setTemplateKind,
    setMargin: paper.setMargin,
    setFrameNumber: paper.setFrameNumber,
    setFrameFlag: paper.setFrameFlag,
    setFontFamilyValue: paper.setFontFamilyValue,
    setTitleBlockWidth: paper.setTitleBlockWidth,
    setTitleBlockHeight: paper.setTitleBlockHeight,
    setTitleBlockPosition: paper.setTitleBlockPosition,
    setTextStyleFontSize: paper.setTextStyleFontSize,
    setTextStyleBold: paper.setTextStyleBold,
    onBeginEdit,
    onEndEdit,
    undo,
    redo,
    reset,
    restoreDraft,
    dismissDraft,
    isViewVisible: view.isViewVisible,
    toggleView: view.toggleView,
    onViewCheck: view.onViewCheck,
    onGridToggle: view.onGridToggle,
    toggleParent: view.toggleParent,
    setAllView: view.setAllView,
    viewGroupState: view.viewGroupState,
    viewGroupStateLabel: view.viewGroupStateLabel,
    showGrid: view.showGrid,
    showTooltips: view.showTooltips,
    addCell,
    deleteCell,
    duplicateCell,
    setZoom: viewport.setZoom,
    currentFitZoom: viewport.currentFitZoom,
    adjustZoom: viewport.adjustZoom,
    fitToWindow: viewport.fitToWindow,
    focusTitleBlock: viewport.focusTitleBlock,
    ...grid,
    ...exporter,
  }
}
