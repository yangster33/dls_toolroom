/**
 * 本地草稿与视图/导出设置的持久化。
 *
 * 四个键：文档草稿、视图开关、DXF 设置、旧版 v1 清理；写入统一 250ms 防抖。
 * 草稿结构错误时只提示、不覆盖当前文档，由用户选择恢复或忽略。
 */
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { migrateToGrid, syncCellsFromGrid } from '../model/grid'
import { validateTemplate } from '../model/validate'
import type { SheetDocument } from '../model/types/model'
import { createDefaultViewState, type ViewState } from '../sheetView'

const STORAGE_KEY = 'dls.sheet-template.v2'
const LEGACY_STORAGE_KEY = 'dls.sheet-template.v1'
const VIEW_STATE_KEY = 'dls.sheet-template.view.v1'
const DXF_SETTINGS_KEY = 'dls.sheet-template.dxf-settings'
const SAVE_DEBOUNCE = 250

export interface SheetPersistenceOptions {
  doc: Ref<SheetDocument>
  viewState: Ref<ViewState>
  dxfCalibrate: Ref<boolean>
  dxfTextScale: Ref<number>
  snapshot: () => SheetDocument
  mutate: (fn: () => boolean | void) => void
  ensureTextStyles: (template: SheetDocument['template']) => void
  selectFirstCell: () => void
  setCenterTabGrid: () => void
  flash: (message: string) => void
}

export function useSheetPersistence(options: SheetPersistenceOptions) {
  const {
    doc,
    viewState,
    dxfCalibrate,
    dxfTextScale,
    snapshot,
    mutate,
    ensureTextStyles,
    selectFirstCell,
    setCenterTabGrid,
    flash,
  } = options

  const draftNotice = ref<{ errors: number; warnings: number } | null>(null)
  const brokenDraft = ref<SheetDocument | null>(null)
  let saveTimer: number | undefined
  let viewSaveTimer: number | undefined

  function loadViewState(): void {
    try {
      const raw = window.localStorage.getItem(VIEW_STATE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as ViewState
      if (!parsed?.groups) return
      const defaults = createDefaultViewState()
      viewState.value = {
        ...defaults,
        ...parsed,
        groups: { ...defaults.groups, ...parsed.groups },
      }
      // 兼容旧草稿：groups 缺项时回落到 showGrid / showTooltips
      const groups = viewState.value.groups
      if (typeof groups.grid !== 'boolean') groups.grid = parsed.showGrid !== false
      if (typeof groups.tooltip !== 'boolean') groups.tooltip = parsed.showTooltips !== false
    } catch {
      /* 忽略损坏的视图状态 */
    }
  }

  function loadDraft(): void {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY)
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as SheetDocument
      if (parsed?.schemaVersion !== 2 || !parsed.template) {
        window.localStorage.removeItem(STORAGE_KEY)
        flash('旧版草稿已忽略；当前版本使用 v2 图签数据')
        return
      }
      ensureTextStyles(parsed.template)
      migrateToGrid(parsed.template)
      syncCellsFromGrid(parsed.template)
      const savedIssues = validateTemplate(parsed.template)
      const savedErrors = savedIssues.filter((issue) => issue.severity === 'error').length
      if (savedErrors > 0) {
        brokenDraft.value = parsed
        draftNotice.value = {
          errors: savedErrors,
          warnings: savedIssues.filter((issue) => issue.severity === 'warning').length,
        }
        return
      }
      doc.value = parsed
    } catch {
      /* localStorage 不可用时忽略 */
    }
  }

  function loadDxfSettings(): void {
    try {
      const raw = window.localStorage.getItem(DXF_SETTINGS_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as { calibrate?: boolean; textScale?: number }
      if (typeof parsed.calibrate === 'boolean') dxfCalibrate.value = parsed.calibrate
      if (typeof parsed.textScale === 'number' && parsed.textScale > 0) {
        dxfTextScale.value = parsed.textScale
      }
    } catch {
      /* 忽略 */
    }
  }

  function restoreDraft(): void {
    const draft = brokenDraft.value
    if (!draft) return
    ensureTextStyles(draft.template)
    mutate(() => {
      migrateToGrid(draft.template)
      syncCellsFromGrid(draft.template)
      doc.value = draft
      selectFirstCell()
    })
    draftNotice.value = null
    brokenDraft.value = null
    setCenterTabGrid()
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

  onMounted(() => {
    loadDraft()
    loadViewState()
    loadDxfSettings()
    selectFirstCell()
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
          /* 隐私模式 / 配额不足时忽略 */
        }
      }, SAVE_DEBOUNCE)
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
      }, SAVE_DEBOUNCE)
    },
    { deep: true },
  )

  watch([dxfCalibrate, dxfTextScale], () => {
    try {
      window.localStorage.setItem(
        DXF_SETTINGS_KEY,
        JSON.stringify({ calibrate: dxfCalibrate.value, textScale: dxfTextScale.value }),
      )
    } catch {
      /* 忽略 */
    }
  })

  onBeforeUnmount(() => {
    window.clearTimeout(saveTimer)
    window.clearTimeout(viewSaveTimer)
  })

  return { draftNotice, brokenDraft, restoreDraft, dismissDraft }
}
