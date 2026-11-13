/**
 * 图框图签页的编辑器状态与动作（从 SheetTemplatePage.vue 抽出）。
 *
 * 页面只保留模板；文档/历史/纸张/字体/视图/快捷键/本地草稿都收在这里。
 * 网格编辑与导出分别拆到 useSheetGrid / useSheetExport。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createDefaultDocument,
  createTemplate,
  defaultMargins,
  formatPaper,
  isLandscapeOnlyPaper,
  matchTemplateKind,
  migrateToGrid,
  normalizePaperOrientation,
  paperDimensions,
  recommendedFontSizes,
  resolveTitleBlockCells,
  snapToSeries,
  syncCellsFromGrid,
  validateTemplate,
  type GridCell,
  type Orientation,
  type PaperSize,
  type SheetDocument,
  type SheetTemplate,
  type TextAlign,
  type TextVAlign,
  type TitleBlockCell,
} from './sheetTemplate'
import {
  createDefaultViewState,
  groupState,
  isGroupVisible,
  setGroupState,
  viewGroupsFor,
  VIEW_TREE,
  type ViewGroup,
  type ViewState,
} from './sheetView'
import { alignOptions, fontPresets, paperSizes, valignOptions } from './sheetTemplateUi'
import { cellPresetText, cellText, resetCellText, setCellText } from './sheetCellContent'
import { useSheetStatus } from './useSheetStatus'
import { useSheetGrid } from './useSheetGrid'
import { useSheetExport } from './useSheetExport'

const STORAGE_KEY = 'dls.sheet-template.v2'
const LEGACY_STORAGE_KEY = 'dls.sheet-template.v1'
const VIEW_STATE_KEY = 'dls.sheet-template.view.v1'
const DXF_SETTINGS_KEY = 'dls.sheet-template.dxf-settings'

export function useSheetEditor() {
  const { status, flash, dispose: disposeStatus } = useSheetStatus()

  const doc = ref<SheetDocument>(createDefaultDocument('gb'))
  // 预设状态由当前图签结构与字体样式推导；改过任意一处即自动变为 custom
  const activeTemplateKind = computed(() => matchTemplateKind(doc.value.template))
  const selectedCellId = ref<string | null>(null)
  const selectedCellIds = ref<string[]>([])
  const zoom = ref(1)
  const fitMode = ref(true)
  const snapEnabled = ref(true)
  const snapStep = ref(1)
  const history = ref<SheetDocument[]>([])
  const future = ref<SheetDocument[]>([])
  const dragSnapshot = ref<SheetDocument | null>(null)
  const canvasScrollRef = ref<HTMLDivElement | null>(null)
  const viewState = ref<ViewState>(createDefaultViewState())
  const centerTab = ref<'grid' | 'preview'>('grid')
  const fontCustom = ref(false)
  const draftNotice = ref<{ errors: number; warnings: number } | null>(null)
  const brokenDraft = ref<SheetDocument | null>(null)
  let saveTimer: number | undefined
  let viewSaveTimer: number | undefined

  const issues = computed(() => validateTemplate(doc.value.template))
  const errorCount = computed(
    () => issues.value.filter((issue) => issue.severity === 'error').length,
  )
  const warningCount = computed(
    () => issues.value.filter((issue) => issue.severity === 'warning').length,
  )
  const titleBlockCells = computed(() => resolveTitleBlockCells(doc.value.template))
  const isGridMode = computed(
    () =>
      doc.value.template.titleBlock.layoutMode === 'grid' &&
      Boolean(doc.value.template.titleBlock.grid),
  )
  const paperOrientationLocked = computed(() => isLandscapeOnlyPaper(doc.value.template.paper.size))
  // 双状态收口：只有网格模板按 tab 切面板；绝对坐标模板保持全量面板
  const showFrameSettings = computed(() => !isGridMode.value || centerTab.value === 'preview')
  const showTitleSettings = computed(() => !isGridMode.value || centerTab.value === 'grid')
  const showCellPanel = computed(() => !isGridMode.value || centerTab.value === 'grid')
  const selectedCell = computed<TitleBlockCell | null>(
    () => titleBlockCells.value.find((cell) => cell.id === selectedCellId.value) ?? null,
  )
  const selectedGridCell = computed<GridCell | null>(
    () =>
      doc.value.template.titleBlock.grid?.cells.find((cell) => cell.id === selectedCellId.value) ??
      null,
  )
  const editCell = computed<GridCell | TitleBlockCell | null>(
    () => selectedGridCell.value ?? selectedCell.value,
  )
  const selectedCells = computed<(GridCell | TitleBlockCell)[]>(() => {
    const ids = new Set(selectedCellIds.value)
    if (!ids.size) return editCell.value ? [editCell.value] : []
    const gridCells = doc.value.template.titleBlock.grid?.cells
    if (gridCells?.length) {
      const matched = gridCells.filter((cell) => ids.has(cell.id))
      if (matched.length) return matched
    }
    const absolute = titleBlockCells.value.filter((cell) => ids.has(cell.id))
    if (absolute.length) return absolute
    return editCell.value ? [editCell.value] : []
  })
  const isMultiSelection = computed(() => selectedCells.value.length > 1)
  const contentText = computed(() => cellText(editCell.value))
  const contentPreset = computed(() => cellPresetText(editCell.value))
  const selectedCellPosition = computed(() => {
    if (isMultiSelection.value) return `已选 ${selectedCells.value.length} 个单元格`
    const gridCell = selectedGridCell.value
    if (gridCell) return `第 ${gridCell.row + 1} 行 · ${gridColumnName(gridCell.col)} 列`
    const cell = selectedCell.value
    return cell ? `X ${cell.x} · Y ${cell.y}` : ''
  })
  const paperLabel = computed(() =>
    formatPaper(
      doc.value.template.paper.size,
      doc.value.template.paper.orientation,
      doc.value.template.paper.width,
      doc.value.template.paper.height,
    ),
  )
  const zoomLabel = computed(() => (fitMode.value ? '适应' : `${Math.round(zoom.value * 100)}%`))
  const textStyleKeys = computed(() =>
    Object.keys(doc.value.template.styles.textStyles).filter((key) => key !== 'zone'),
  )
  const fontPreset = computed(() => {
    if (fontCustom.value) return 'custom'
    return (
      fontPresets.find((preset) => preset.value === doc.value.template.styles.fontFamily)?.value ??
      'custom'
    )
  })
  const viewTree = computed(() =>
    isGridMode.value
      ? viewGroupsFor(centerTab.value === 'preview' ? 'frame' : 'titleBlock')
      : VIEW_TREE,
  )
  // 图签字体只留标题/正文/注释；分区编号（label）归图框侧
  const fontRows = computed(() => [
    { key: 'title', label: '标题', style: doc.value.template.styles.textStyles.title! },
    { key: 'body', label: '正文', style: doc.value.template.styles.textStyles.body! },
    { key: 'note', label: '注释', style: doc.value.template.styles.textStyles.note! },
  ])
  const zoneFontRows = computed(() => [
    { key: 'zone', label: '分区编号', style: doc.value.template.styles.textStyles.zone! },
  ])
  const cellFontFamily = computed(() => editCell.value?.fontFamily ?? '')
  const cellFontSize = computed(() => editCell.value?.fontSize ?? '')
  const cellBold = computed(() =>
    editCell.value?.bold === undefined ? '' : editCell.value.bold ? '1' : '0',
  )
  const cellValign = computed(() => editCell.value?.valign ?? 'middle')
  const cellBorder = computed(() => editCell.value?.border !== false)

  function gridColumnName(index: number): string {
    let value = index + 1
    let label = ''
    while (value > 0) {
      const remainder = (value - 1) % 26
      label = String.fromCharCode(65 + remainder) + label
      value = Math.floor((value - 1) / 26)
    }
    return label
  }

  function snapshot(): SheetDocument {
    return JSON.parse(JSON.stringify(doc.value)) as SheetDocument
  }

  function mutate(fn: () => void): void {
    history.value.push(snapshot())
    if (history.value.length > 60) history.value.shift()
    future.value = []
    fn()
  }

  function applyToSelected(fn: (cell: GridCell | TitleBlockCell) => void): void {
    const cells = selectedCells.value
    if (!cells.length) return
    mutate(() => {
      for (const cell of cells) fn(cell)
      syncCellsFromGrid(doc.value.template)
    })
  }

  function selectCell(id: string | null): void {
    selectedCellId.value = id
    selectedCellIds.value = id ? [id] : []
  }

  function selectCells(ids: string[]): void {
    selectedCellIds.value = ids
    if (!ids.length) {
      selectedCellId.value = null
      return
    }
    if (!selectedCellId.value || !ids.includes(selectedCellId.value)) {
      selectedCellId.value = ids[0] ?? null
    }
  }

  function setFontPreset(event: Event): void {
    const value = (event.target as HTMLSelectElement).value
    if (value === 'custom') {
      fontCustom.value = true
    } else {
      fontCustom.value = false
      doc.value.template.styles.fontFamily = value
    }
  }

  function setContentText(event: Event): void {
    const cell = editCell.value
    if (!cell || isMultiSelection.value) return
    setCellText(cell, (event.target as HTMLInputElement).value)
    syncCellsFromGrid(doc.value.template)
  }

  function resetContentText(): void {
    const cell = editCell.value
    if (!cell) return
    mutate(() => {
      resetCellText(cell)
      syncCellsFromGrid(doc.value.template)
    })
  }

  function setCellFontFamily(event: Event): void {
    const value = (event.target as HTMLSelectElement).value
    applyToSelected((cell) => {
      cell.fontFamily = value || undefined
    })
  }

  function setCellFontSize(event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim()
    const value = Number(raw)
    applyToSelected((cell) => {
      cell.fontSize = raw && Number.isFinite(value) && value > 0 ? value : undefined
    })
  }

  function snapSelectedFontSize(): void {
    applyToSelected((cell) => {
      const style = doc.value.template.styles.textStyles[cell.textStyle ?? 'body']!
      cell.fontSize = snapToSeries(cell.fontSize ?? style.fontSize)
    })
  }

  function setCellBold(event: Event): void {
    const value = (event.target as HTMLSelectElement).value
    applyToSelected((cell) => {
      cell.bold = value === '' ? undefined : value === '1'
    })
  }

  function setCellTextStyle(event: Event): void {
    const value = (event.target as HTMLSelectElement).value
    applyToSelected((cell) => {
      cell.textStyle = value
    })
  }

  function setCellAlign(align: TextAlign): void {
    applyToSelected((cell) => {
      cell.align = align
    })
  }

  function setCellValign(valign: TextVAlign): void {
    applyToSelected((cell) => {
      cell.valign = valign
    })
  }

  function setCellBorder(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked
    applyToSelected((cell) => {
      cell.border = checked
    })
  }
  function setPaper(size: PaperSize): void {
    mutate(() => {
      const orientation: Orientation = isLandscapeOnlyPaper(size)
        ? 'landscape'
        : doc.value.template.paper.orientation
      const dims = paperDimensions(size, orientation)
      doc.value.template.paper = { size, orientation, width: dims.width, height: dims.height }
      doc.value.template.margins = defaultMargins(
        size,
        doc.value.template.bindingEdge,
        doc.value.template.margins.binding,
      )
      applyRecommendedFontsInternal()
    })
  }

  function setOrientation(orientation: Orientation): void {
    mutate(() => {
      const t = doc.value.template
      const nextOrientation: Orientation = isLandscapeOnlyPaper(t.paper.size)
        ? 'landscape'
        : orientation
      const dims = paperDimensions(t.paper.size, nextOrientation)
      t.paper.orientation = nextOrientation
      t.paper.width = dims.width
      t.paper.height = dims.height
      t.margins = defaultMargins(t.paper.size, t.bindingEdge, t.margins.binding)
    })
  }

  function setBindingEdge(edge: 'left' | 'right'): void {
    mutate(() => {
      const t = doc.value.template
      t.bindingEdge = edge
      t.margins = defaultMargins(t.paper.size, edge, t.margins.binding)
    })
  }

  function applyBindingMargins(): void {
    mutate(() => {
      const t = doc.value.template
      t.margins = defaultMargins(t.paper.size, t.bindingEdge, t.margins.binding)
    })
  }

  function applyRecommendedFontsInternal(includeLabel = true): void {
    const f = recommendedFontSizes(doc.value.template.paper.size)
    const styles = doc.value.template.styles.textStyles
    styles.title = { ...styles.title!, fontSize: f.title }
    styles.body = { ...styles.body!, fontSize: f.body }
    styles.note = { ...styles.note!, fontSize: f.note }
    if (includeLabel) {
      styles.label = { ...styles.label!, fontSize: f.note }
      styles.zone = { ...styles.zone!, fontSize: f.note }
    }
  }

  function ensureTextStyles(template: SheetTemplate): void {
    normalizePaperOrientation(template)
    const f = recommendedFontSizes(template.paper.size)
    const defaults: Record<string, number> = {
      title: f.title,
      body: f.body,
      note: f.note,
      label: f.note,
      zone: f.note,
    }
    for (const [key, fontSize] of Object.entries(defaults)) {
      if (!template.styles.textStyles[key]) {
        template.styles.textStyles[key] = {
          fontSize,
          lineHeight: 1.2,
          bold: key === 'title',
          widthFactor: 1,
        }
      }
    }
  }

  function applyRecommendedFonts(): void {
    mutate(() => {
      applyRecommendedFontsInternal(false)
      flash('已按图幅应用图签推荐字高')
    })
  }

  function applyRecommendedZoneFont(): void {
    mutate(() => {
      const f = recommendedFontSizes(doc.value.template.paper.size)
      const styles = doc.value.template.styles.textStyles
      styles.zone = { ...styles.zone!, fontSize: f.note }
      flash('已按图幅应用分区字高')
    })
  }

  function snapFont(key: string): void {
    mutate(() => {
      const style = doc.value.template.styles.textStyles[key]
      if (!style) return
      const before = style.fontSize
      const next = snapToSeries(before)
      style.fontSize = next
      const label = key === 'zone' ? '分区字高' : `${key} 字高`
      flash(`${label} ${before} → ${next} mm`)
    })
  }

  function setTemplateKind(kind: 'gb' | 'simple' | 'minimal'): void {
    mutate(() => {
      const current = doc.value.template
      const next = createTemplate(kind, current.paper.size, current.paper.orientation)
      next.paper = { ...current.paper }
      next.margins = { ...current.margins }
      next.bindingEdge = current.bindingEdge
      next.frame = { ...current.frame }
      next.theme = { ...current.theme }
      doc.value.template = next
      selectedCellId.value = null
    })
  }

  function onCanvasUpdateCell(
    id: string,
    patch: { x?: number; y?: number; w?: number; h?: number },
  ): void {
    if (isGridMode.value) return
    const cell = doc.value.template.titleBlock.cells.find((item) => item.id === id)
    if (!cell) return
    Object.assign(cell, patch)
  }

  function onBeginEdit(): void {
    dragSnapshot.value = snapshot()
  }

  function onEndEdit(): void {
    const before = dragSnapshot.value
    dragSnapshot.value = null
    if (!before) return
    if (JSON.stringify(before) === JSON.stringify(doc.value)) return
    history.value.push(before)
    if (history.value.length > 60) history.value.shift()
    future.value = []
  }

  function undo(): void {
    const previous = history.value.pop()
    if (!previous) return
    future.value.push(snapshot())
    doc.value = previous
    selectCell(null)
    flash('已撤销')
  }

  function redo(): void {
    const next = future.value.pop()
    if (!next) return
    history.value.push(snapshot())
    doc.value = next
    selectCell(null)
    flash('已重做')
  }

  function reset(): void {
    mutate(() => {
      const kind = activeTemplateKind.value === 'custom' ? 'gb' : activeTemplateKind.value
      doc.value = createDefaultDocument(kind)
      selectCell(resolveTitleBlockCells(doc.value.template)[0]?.id ?? null)
      draftNotice.value = null
      brokenDraft.value = null
      zoom.value = 1
      flash('已恢复默认模板')
    })
  }

  function restoreDraft(): void {
    const draft = brokenDraft.value
    if (!draft) return
    ensureTextStyles(draft.template)
    migrateToGrid(draft.template)
    syncCellsFromGrid(draft.template)
    doc.value = draft
    selectCell(resolveTitleBlockCells(draft.template)[0]?.id ?? null)
    draftNotice.value = null
    brokenDraft.value = null
    centerTab.value = 'grid'
    flash('已恢复上次草稿，请处理校验问题')
  }

  function dismissDraft(): void {
    draftNotice.value = null
    brokenDraft.value = null
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* 忽略 */
    }
    flash('已忽略上次草稿')
  }

  function nudge(dx: number, dy: number): void {
    if (isGridMode.value) {
      flash('网格模式下请用行列工具调整')
      return
    }
    const cell = selectedCell.value
    if (!cell) return
    mutate(() => {
      const tb = doc.value.template.titleBlock
      cell.x = Math.min(Math.max(0, cell.x + dx), Math.max(0, tb.width - cell.w))
      cell.y = Math.min(Math.max(0, cell.y + dy), Math.max(0, tb.height - cell.h))
    })
  }

  function isViewVisible(id: string): boolean {
    if (id === 'grid') return viewState.value.showGrid
    if (id === 'tooltip') return viewState.value.showTooltips
    return isGroupVisible(viewState.value, id)
  }

  function toggleView(id: string, visible: boolean): void {
    if (id === 'grid') {
      viewState.value.showGrid = visible
      viewState.value.groups.grid = visible
      return
    }
    if (id === 'tooltip') {
      viewState.value.showTooltips = visible
      viewState.value.groups.tooltip = visible
      return
    }
    viewState.value.groups[id] = visible
  }

  function onViewCheck(id: string, event: Event): void {
    toggleView(id, (event.target as HTMLInputElement).checked)
  }

  function toggleParent(group: ViewGroup, visible: boolean): void {
    setGroupState(viewState.value, group, visible)
    viewState.value.showGrid = viewState.value.groups.grid !== false
    viewState.value.showTooltips = viewState.value.groups.tooltip !== false
  }

  function setAllView(visible: boolean): void {
    for (const group of viewTree.value) setGroupState(viewState.value, group, visible)
    viewState.value.showGrid = visible
    viewState.value.showTooltips = visible
  }

  function viewGroupState(group: ViewGroup): 'all' | 'some' | 'none' {
    return groupState(viewState.value, group)
  }

  function viewGroupStateLabel(group: ViewGroup): string {
    const state = viewGroupState(group)
    return state === 'all' ? '全显' : state === 'none' ? '全隐' : '部分'
  }

  const grid = useSheetGrid({
    doc,
    selectedCellId,
    selectedCellIds,
    selectedGridCell,
    isGridMode,
    centerTab,
    mutate,
    flash,
  })

  function addCell(): void {
    if (isGridMode.value) {
      grid.addGridCell()
      selectCell(selectedCellId.value)
      return
    }
    mutate(() => {
      const cells = doc.value.template.titleBlock.cells
      const id = `cell-${Date.now().toString(36)}`
      const cell: TitleBlockCell = {
        id,
        label: '新单元格',
        x: 0,
        y: 0,
        w: 40,
        h: 10,
        textStyle: 'body',
        align: 'center',
        valign: 'middle',
        border: true,
      }
      cells.push(cell)
      selectCell(id)
    })
  }

  function deleteCell(): void {
    const id = selectedCellId.value
    if (!id) return
    if (isGridMode.value) {
      grid.withGrid((gridValue) => {
        gridValue.cells = gridValue.cells.filter((cell) => cell.id !== id)
        selectCell(null)
      }, '已删除单元格')
      return
    }
    mutate(() => {
      const cells = doc.value.template.titleBlock.cells
      const index = cells.findIndex((cell) => cell.id === id)
      if (index >= 0) cells.splice(index, 1)
      selectCell(null)
    })
  }

  function duplicateCell(): void {
    const current = selectedCell.value
    if (!current) return
    if (isGridMode.value) {
      grid.duplicateGridCell(current)
      selectCell(selectedCellId.value)
      return
    }
    mutate(() => {
      const cells = doc.value.template.titleBlock.cells
      const clone: TitleBlockCell = {
        ...current,
        id: `${current.id}-copy-${Date.now().toString(36)}`,
        x: current.x + 2,
        y: current.y + 2,
      }
      cells.push(clone)
      selectCell(clone.id)
    })
  }

  function currentFitZoom(): number {
    const element = canvasScrollRef.value
    if (!element) return 1
    const width = Math.max(1, element.clientWidth - 28)
    const height = Math.max(1, element.clientHeight - 28)
    const paper = doc.value.template.paper
    if (!paper.width || !paper.height) return 1
    const scale = Math.min(width / paper.width, height / paper.height)
    return Math.max(0.1, Math.min(2.5, (paper.width * scale) / width))
  }

  function setZoom(next: number): void {
    fitMode.value = false
    zoom.value = Math.min(3, Math.max(0.2, Math.round(next * 100) / 100))
  }

  function adjustZoom(delta: number): void {
    const base = fitMode.value ? currentFitZoom() : zoom.value
    setZoom(base + delta)
  }

  function fitToWindow(): void {
    fitMode.value = true
  }

  function focusTitleBlock(): void {
    fitMode.value = false
    zoom.value = 2.2
    nextTick(() => {
      window.setTimeout(() => {
        const element = canvasScrollRef.value
        if (!element) return
        element.scrollTo({
          left: element.scrollWidth,
          top: element.scrollHeight,
          behavior: 'smooth',
        })
      }, 240)
    })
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
    ensureTextStyles,
  })

  function onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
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
      if (selectedCell.value) {
        event.preventDefault()
        deleteCell()
      }
      return
    }
    const step = event.shiftKey ? 5 : 1
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      nudge(-step, 0)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      nudge(step, 0)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      nudge(0, -step)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      nudge(0, step)
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeydown)
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY)
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as SheetDocument
        if (parsed?.schemaVersion === 2 && parsed.template) {
          ensureTextStyles(parsed.template)
          migrateToGrid(parsed.template)
          syncCellsFromGrid(parsed.template)
          const savedIssues = validateTemplate(parsed.template)
          const savedErrors = savedIssues.filter((issue) => issue.severity === 'error').length
          const savedWarnings = savedIssues.filter((issue) => issue.severity === 'warning').length
          if (savedErrors > 0) {
            brokenDraft.value = parsed
            draftNotice.value = { errors: savedErrors, warnings: savedWarnings }
          } else {
            doc.value = parsed
          }
        } else {
          window.localStorage.removeItem(STORAGE_KEY)
          flash('旧版草稿已忽略；当前版本使用 v2 图签数据')
        }
      }
      const rawView = window.localStorage.getItem(VIEW_STATE_KEY)
      if (rawView) {
        const parsedView = JSON.parse(rawView) as ViewState
        if (parsedView?.groups) {
          const defaults = createDefaultViewState()
          viewState.value = {
            ...defaults,
            ...parsedView,
            groups: { ...defaults.groups, ...parsedView.groups },
          }
        }
      }
      const rawDxfSettings = window.localStorage.getItem(DXF_SETTINGS_KEY)
      if (rawDxfSettings) {
        const parsed = JSON.parse(rawDxfSettings) as { calibrate?: boolean; textScale?: number }
        if (typeof parsed.calibrate === 'boolean') exporter.dxfCalibrate.value = parsed.calibrate
        if (typeof parsed.textScale === 'number' && parsed.textScale > 0) {
          exporter.dxfTextScale.value = parsed.textScale
        }
      }
    } catch {
      /* localStorage 不可用时忽略 */
    }
    if (!selectedCellId.value) {
      const first = resolveTitleBlockCells(doc.value.template)[0]
      if (first) {
        selectedCellId.value = first.id
        selectedCellIds.value = [first.id]
      }
    }
  })

  watch(
    doc,
    () => {
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => {
        try {
          const data = snapshot()
          syncCellsFromGrid(data.template)
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
        } catch {
          /* 隐私模式/配额不足时忽略 */
        }
      }, 250)
    },
    { deep: true },
  )

  watch(
    viewState,
    () => {
      window.clearTimeout(viewSaveTimer)
      viewSaveTimer = window.setTimeout(() => {
        try {
          window.localStorage.setItem(VIEW_STATE_KEY, JSON.stringify(viewState.value))
        } catch {
          /* 忽略 */
        }
      }, 250)
    },
    { deep: true },
  )

  watch([exporter.dxfCalibrate, exporter.dxfTextScale], () => {
    try {
      window.localStorage.setItem(
        DXF_SETTINGS_KEY,
        JSON.stringify({
          calibrate: exporter.dxfCalibrate.value,
          textScale: exporter.dxfTextScale.value,
        }),
      )
    } catch {
      /* 忽略 */
    }
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeydown)
    disposeStatus()
    window.clearTimeout(saveTimer)
    window.clearTimeout(viewSaveTimer)
  })

  return {
    status,
    flash,
    doc,
    activeTemplateKind,
    selectedCellId,
    zoom,
    fitMode,
    snapEnabled,
    snapStep,
    history,
    future,
    dragSnapshot,
    canvasScrollRef,
    viewState,
    centerTab,
    draftNotice,
    brokenDraft,
    issues,
    errorCount,
    warningCount,
    titleBlockCells,
    isGridMode,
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
    paperLabel,
    paperOrientationLocked,
    zoomLabel,
    textStyleKeys,
    fontPreset,
    viewTree,
    fontRows,
    zoneFontRows,
    showFrameSettings,
    showTitleSettings,
    showCellPanel,
    paperSizes,
    fontPresets,
    alignOptions,
    valignOptions,
    selectCell,
    selectCells,
    setFontPreset,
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
    setPaper,
    setOrientation,
    setBindingEdge,
    applyBindingMargins,
    applyRecommendedFonts,
    applyRecommendedZoneFont,
    snapFont,
    setTemplateKind,
    onCanvasUpdateCell,
    onBeginEdit,
    onEndEdit,
    undo,
    redo,
    reset,
    restoreDraft,
    dismissDraft,
    nudge,
    isViewVisible,
    toggleView,
    onViewCheck,
    toggleParent,
    setAllView,
    viewGroupState,
    viewGroupStateLabel,
    addCell,
    deleteCell,
    duplicateCell,
    setZoom,
    currentFitZoom,
    adjustZoom,
    fitToWindow,
    focusTitleBlock,
    ...grid,
    ...exporter,
  }
}
