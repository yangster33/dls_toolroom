/**
 * 幅面 / 边距 / 图框 / 字高与预设切换。
 *
 * 检查器的数字输入都走这里的命令（一次输入一条历史），不再用 v-model 直写文档。
 */
import { computed, type Ref } from 'vue'
import { createDefaultDocument, createTemplate, matchTemplateKind } from '../model/presets'
import {
  defaultMargins,
  formatPaper,
  isLandscapeOnlyPaper,
  normalizePaperOrientation,
  paperDimensions,
  recommendedFontSizes,
  snapToSeries,
} from '../model/paper'
import { normalizeGrid, resolveTitleBlockCells } from '../model/grid'
import type {
  Margins,
  Orientation,
  PaperSize,
  SheetDocument,
  SheetTemplate,
} from '../model/types/model'
import type { TemplatePresetKind } from '../model/presets'
import { fontPresets } from '../sheetTemplateUi'

type MarginKey = keyof Margins & ('binding' | 'top' | 'right' | 'bottom' | 'left')
type FrameNumberKey = 'lineWidth' | 'innerOffset' | 'zoneColumns' | 'zoneRows'
type FrameFlagKey = 'centeringMarks' | 'zoneMarking'
type TitleBlockPosition = SheetTemplate['titleBlock']['position']

export interface SheetPaperOptions {
  doc: Ref<SheetDocument>
  fontCustom: Ref<boolean>
  mutate: (fn: () => boolean | void) => void
  selectCell: (id: string | null) => void
  flash: (message: string) => void
}

export function useSheetPaper(options: SheetPaperOptions) {
  const { doc, fontCustom, mutate, selectCell, flash } = options

  const activeTemplateKind = computed(() => matchTemplateKind(doc.value.template))
  const paperOrientationLocked = computed(() => isLandscapeOnlyPaper(doc.value.template.paper.size))
  const paperLabel = computed(() =>
    formatPaper(
      doc.value.template.paper.size,
      doc.value.template.paper.orientation,
      doc.value.template.paper.width,
      doc.value.template.paper.height,
    ),
  )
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
  // 图签字体只留标题/正文/注释；分区编号（label）归图框侧
  const fontRows = computed(() => [
    { key: 'title', label: '标题', style: doc.value.template.styles.textStyles.title! },
    { key: 'body', label: '正文', style: doc.value.template.styles.textStyles.body! },
    { key: 'note', label: '注释', style: doc.value.template.styles.textStyles.note! },
  ])
  const zoneFontRows = computed(() => [
    { key: 'zone', label: '分区编号', style: doc.value.template.styles.textStyles.zone! },
  ])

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

  function setFontPreset(event: Event): void {
    const value = (event.target as HTMLSelectElement).value
    if (value === 'custom') {
      fontCustom.value = true
      return
    }
    mutate(() => {
      fontCustom.value = false
      doc.value.template.styles.fontFamily = value
    })
  }

  function setFontFamilyValue(value: string): void {
    mutate(() => {
      doc.value.template.styles.fontFamily = value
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

  function setMargin(key: MarginKey, value: number): void {
    if (!Number.isFinite(value) || value < 0) return
    mutate(() => {
      doc.value.template.margins[key] = value
    })
  }

  function setFrameNumber(key: FrameNumberKey, value: number): void {
    if (!Number.isFinite(value)) return
    mutate(() => {
      doc.value.template.frame[key] =
        key === 'lineWidth' || key === 'innerOffset'
          ? Math.max(0.1, value)
          : Math.max(0, Math.round(value))
    })
  }

  function setFrameFlag(key: FrameFlagKey, checked: boolean): void {
    mutate(() => {
      doc.value.template.frame[key] = checked
    })
  }

  function setTitleBlockWidth(value: number): void {
    if (!Number.isFinite(value) || value <= 0) return
    mutate(() => {
      const tb = doc.value.template.titleBlock
      tb.width = value
      if (tb.grid) normalizeGrid(tb.grid, tb.width, tb.height)
    })
  }

  function setTitleBlockHeight(value: number): void {
    if (!Number.isFinite(value) || value <= 0) return
    mutate(() => {
      const tb = doc.value.template.titleBlock
      tb.height = value
      if (tb.grid) normalizeGrid(tb.grid, tb.width, tb.height)
    })
  }

  function setTitleBlockPosition(position: TitleBlockPosition): void {
    mutate(() => {
      doc.value.template.titleBlock.position = position
    })
  }

  function setTextStyleFontSize(key: string, value: number): void {
    if (!Number.isFinite(value) || value <= 0) return
    mutate(() => {
      const style = doc.value.template.styles.textStyles[key]
      if (style) style.fontSize = value
    })
  }

  function setTextStyleBold(key: string, checked: boolean): void {
    mutate(() => {
      const style = doc.value.template.styles.textStyles[key]
      if (style) style.bold = checked
    })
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
      if (!style) return false
      const before = style.fontSize
      const next = snapToSeries(before)
      style.fontSize = next
      const label = key === 'zone' ? '分区字高' : `${key} 字高`
      flash(`${label} ${before} → ${next} mm`)
    })
  }

  function setTemplateKind(kind: TemplatePresetKind): void {
    mutate(() => {
      const current = doc.value.template
      const next = createTemplate(kind, current.paper.size, current.paper.orientation)
      next.paper = { ...current.paper }
      next.margins = { ...current.margins }
      next.bindingEdge = current.bindingEdge
      next.frame = { ...current.frame }
      next.theme = { ...current.theme }
      doc.value.template = next
      selectCell(null)
    })
  }

  function resetToKind(kind: TemplatePresetKind): void {
    doc.value = createDefaultDocument(kind)
    selectCell(resolveTitleBlockCells(doc.value.template)[0]?.id ?? null)
  }

  return {
    activeTemplateKind,
    paperOrientationLocked,
    paperLabel,
    textStyleKeys,
    fontPreset,
    fontRows,
    zoneFontRows,
    setFontPreset,
    setFontFamilyValue,
    setPaper,
    setOrientation,
    setBindingEdge,
    applyBindingMargins,
    setMargin,
    setFrameNumber,
    setFrameFlag,
    setTitleBlockWidth,
    setTitleBlockHeight,
    setTitleBlockPosition,
    setTextStyleFontSize,
    setTextStyleBold,
    applyRecommendedFonts,
    applyRecommendedZoneFont,
    snapFont,
    setTemplateKind,
    ensureTextStyles,
    resetToKind,
  }
}
