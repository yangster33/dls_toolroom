/**
 * 单元格内容与逐格样式：文字、字体、字号、加粗、文字样式、对齐、边框。
 *
 * 所有写操作都走 `history.mutate`，因此都能撤销；文字输入用
 * `history.onBeginEdit/onEndEdit` 包一次编辑会话，避免逐键写入历史。
 */
import { computed, type Ref } from 'vue'
import type {
  GridCell,
  SheetDocument,
  TextAlign,
  TextVAlign,
  TitleBlockCell,
} from '../model/types/model'
import { snapToSeries } from '../model/paper'
import { syncCellsFromGrid } from '../model/grid'
import { cellPresetText, cellText, resetCellText, setCellText } from '../sheetCellContent'

type EditableCell = GridCell | TitleBlockCell

export interface SheetCellEditOptions {
  doc: Ref<SheetDocument>
  editCell: Ref<EditableCell | null>
  selectedCells: Ref<EditableCell[]>
  isMultiSelection: Ref<boolean>
  mutate: (fn: () => boolean | void) => void
}

export function useSheetCellEdit(options: SheetCellEditOptions) {
  const { doc, editCell, selectedCells, isMultiSelection, mutate } = options

  const contentText = computed(() => cellText(editCell.value))
  const contentPreset = computed(() => cellPresetText(editCell.value))
  const cellFontFamily = computed(() => editCell.value?.fontFamily ?? '')
  const cellFontSize = computed(() => editCell.value?.fontSize ?? '')
  const cellBold = computed(() =>
    editCell.value?.bold === undefined ? '' : editCell.value.bold ? '1' : '0',
  )
  const cellValign = computed(() => editCell.value?.valign ?? 'middle')
  const cellBorder = computed(() => editCell.value?.border !== false)

  function applyToSelected(fn: (cell: EditableCell) => void): void {
    const cells = selectedCells.value
    if (!cells.length) return
    mutate(() => {
      for (const cell of cells) fn(cell)
      syncCellsFromGrid(doc.value.template)
    })
  }

  /** 输入框实时写值：不进历史，配合 focus/blur 的 begin/end-edit 记一条 */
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

  function setCellFontSizeValue(value: number | undefined): void {
    applyToSelected((cell) => {
      cell.fontSize = value && value > 0 ? value : undefined
    })
  }

  function setCellFontSize(event: Event): void {
    const raw = (event.target as HTMLInputElement).value.trim()
    const value = Number(raw)
    setCellFontSizeValue(raw && Number.isFinite(value) ? value : undefined)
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

  return {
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
    setCellFontSizeValue,
    snapSelectedFontSize,
    setCellBold,
    setCellTextStyle,
    setCellAlign,
    setCellValign,
    setCellBorder,
  }
}
