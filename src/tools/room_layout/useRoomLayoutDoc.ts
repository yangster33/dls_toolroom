/**
 * 文档状态 + 手动生成/自动接力 + 撤销/重做 + 本地持久化。
 *
 * 手动模式（默认）：
 * - 编辑只改当前文档，不自动重算下游；
 * - 点“生成本步/生成全部”才把当前文档固化为 generatedDoc 并推进 through；
 * - 显示 scene = 已生成的自动项 + 当前手工项（见 engine/view.ts）。
 *
 * 自动模式：保持旧的“编辑即全量重算”。
 */
import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import {
  LEGACY_STORAGE_KEYS,
  STORAGE_KEY,
  cloneDoc,
  createDefaultDoc,
  normalizeDoc,
} from './model/doc'
import { activeLevel } from './model/levels'
import { diffScene } from './model/diff'
import { nudgeItem } from './model/nudge'
import { compute } from './engine/compute'
import { loadCheckConfig, saveCheckConfig, type CheckConfig } from './model/checkConfig'
import { mergeScenes } from './engine/view'
import {
  STAGE_ORDER,
  generatedThrough,
  isStageKey,
  migrateThroughFromV2,
  stageAtThrough,
} from './model/stage'
import type { LayoutDoc, LayoutScene, SceneDiff, StageKey } from './model/types'

export type GenerationMode = 'manual' | 'auto'

/** UI 状态存「已生成到哪个阶段」，不存数字：阶段顺序一改，数字含义就变了。 */
const UI_KEY = 'dls.room_layout.ui.v3'
/** ui.v2 存的是数字（按旧序计数）；读到就迁移一次并改存 v3。只读不写。 */
const LEGACY_UI_KEY = 'dls.room_layout.ui.v2'

const STAGE_LABELS: Record<StageKey, string> = {
  room: '房间',
  rows: '机柜列',
  cabinets: '机柜',
  support: '配套',
  trays: '走线架',
  cables: '线缆/校核',
}

export interface ChangeSummary extends SceneDiff {
  label: string
  at: number
}

interface UiState {
  mode: GenerationMode
  through: number
  /** 第 4 步：用户声明「本机房无机柜」。纯 UI 态，不进文档、不进导出、不进撤销栈。 */
  noCabinets: boolean
  /** 第 5 步：声明「这些行带不接走线架」。 */
  skipTrayRows: string[]
  /** 第 5 步：单层 / 多层视图开关（逻辑标记，不改路由）。 */
  trayMultiLayer: boolean
}

const DEFAULT_UI: UiState = {
  mode: 'manual',
  through: 1,
  noCabinets: false,
  skipTrayRows: [],
  trayMultiLayer: false,
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

/** 写 UI 状态：v3 只认 `throughStage` / `noCabinets` / 第 5 步两项。 */
function writeUi(state: UiState): void {
  try {
    if (typeof localStorage === 'undefined') return
    const throughStage = stageAtThrough(state.through) ?? 'room'
    localStorage.setItem(
      UI_KEY,
      JSON.stringify({
        mode: state.mode,
        throughStage,
        noCabinets: state.noCabinets,
        skipTrayRows: state.skipTrayRows,
        trayMultiLayer: state.trayMultiLayer,
      }),
    )
  } catch {
    // 存储不可用时只保留内存
  }
}

/** v3：解析缺字段一律回落；stage 不认识就按「只生成房间」读，不抛错。 */
function readUiV3(raw: string): UiState | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const mode: GenerationMode = parsed.mode === 'auto' ? 'auto' : 'manual'
    const stage = isStageKey(parsed.throughStage) ? parsed.throughStage : 'room'
    return {
      mode,
      through: mode === 'auto' ? STAGE_ORDER.length : generatedThrough(stage),
      noCabinets: parsed.noCabinets === true,
      skipTrayRows: stringArray(parsed.skipTrayRows),
      trayMultiLayer: parsed.trayMultiLayer === true,
    }
  } catch {
    return null
  }
}

/** v2：`{ mode, through: number }`，数字按旧序计数，交给 `migrateThroughFromV2` 重算。 */
function readUiV2(raw: string): UiState | null {
  try {
    const parsed = JSON.parse(raw) as { mode?: unknown; through?: unknown }
    const mode: GenerationMode = parsed.mode === 'auto' ? 'auto' : 'manual'
    return {
      mode,
      through: mode === 'auto' ? STAGE_ORDER.length : migrateThroughFromV2(parsed.through),
      noCabinets: false,
      skipTrayRows: [],
      trayMultiLayer: false,
    }
  } catch {
    return null
  }
}

/**
 * 读 UI 状态：v3 → v2 迁移 → 默认值。
 *
 * 迁移或解析失败一律回落「只生成房间 + 手动模式」（`DEFAULT_UI`），
 * 不允许因为一条 localStorage 把首屏卡死。
 */
function loadUi(): UiState {
  if (typeof localStorage === 'undefined') return DEFAULT_UI
  try {
    const rawV3 = localStorage.getItem(UI_KEY)
    if (rawV3) return readUiV3(rawV3) ?? DEFAULT_UI
    const rawV2 = localStorage.getItem(LEGACY_UI_KEY)
    if (!rawV2) return DEFAULT_UI
    const migrated = readUiV2(rawV2) ?? DEFAULT_UI
    writeUi(migrated)
    return migrated
  } catch {
    return DEFAULT_UI
  }
}

function readStoredDoc(): unknown {
  if (typeof localStorage === 'undefined') return null
  const primary = localStorage.getItem(STORAGE_KEY)
  if (primary) return JSON.parse(primary) as unknown
  for (const key of LEGACY_STORAGE_KEYS) {
    const legacy = localStorage.getItem(key)
    if (legacy) return JSON.parse(legacy) as unknown
  }
  return null
}

function loadDoc(): LayoutDoc {
  try {
    const parsed = readStoredDoc()
    if (!parsed || typeof parsed !== 'object') return createDefaultDoc()
    const schema = (parsed as { schema?: unknown }).schema
    // schema 2 是旧单层文档，交给 normalizeDoc 生成 L1。
    if (schema !== 2 && schema !== 3) return createDefaultDoc()
    const normalized = normalizeDoc(parsed as LayoutDoc)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
    } catch {
      // 存储不可用时只保留内存
    }
    return normalized
  } catch {
    return createDefaultDoc()
  }
}

function safeScene(doc: LayoutDoc, checks: CheckConfig): LayoutScene {
  try {
    return compute(doc, { checks })
  } catch {
    const level = activeLevel(doc)
    return {
      outline: level.outline,
      holes: [],
      wallOutline: level.outline,
      area: 0,
      grossArea: 0,
      netArea: 0,
      bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
      levels: [],
      activeLevelId: level.id,
      stairs: [],
      openings: [],
      guides: [],
      floor: null,
      acPipes: [],
      rows: [],
      equipment: [],
      trays: [],
      cables: [],
      checks: [],
      issues: [
        {
          id: 'scene-fatal',
          stage: 'room',
          severity: 'error',
          message: '场景计算失败，已保留空场景。',
          elementIds: [],
        },
      ],
      metrics: {
        cabinetCount: 0,
        targetCabinets: 0,
        rowCount: 0,
        areaUtilization: 0,
        cableLengthM: 0,
        trayLengthM: 0,
        coldAisle: 0,
        hotAisle: 0,
        handlingAisle: 0,
        score: 0,
        supportCounts: {
          power: 0,
          battery: 0,
          ac: 0,
          'ac-outdoor': 0,
          generator: 0,
          'ground-bar': 0,
        },
        floorArea: 0,
        floorPanelCount: 0,
        acPipeLengthM: 0,
      },
    }
  }
}

export interface HistoryEntry {
  label: string
  doc: LayoutDoc
  generatedDoc: LayoutDoc
  through: number
  mode: GenerationMode
}

export function useRoomLayoutDoc() {
  const initialDoc = loadDoc()
  const initialUi = loadUi()
  const doc = ref<LayoutDoc>(initialDoc)
  const generatedDoc = ref<LayoutDoc>(cloneDoc(initialDoc))
  const mode = ref<GenerationMode>(initialUi.mode)
  const through = ref(initialUi.through)
  const noCabinets = ref(initialUi.noCabinets)
  const skipTrayRows = ref<string[]>(initialUi.skipTrayRows)
  const trayMultiLayer = ref(initialUi.trayMultiLayer)
  const past = shallowRef<HistoryEntry[]>([])
  const future = shallowRef<HistoryEntry[]>([])
  const changedIds = ref<string[]>([])
  const lastChange = ref<ChangeSummary | null>(null)
  /** 撤销/重做后自增：页面据此清空选中项。 */
  const historyVersion = ref(0)
  /** 校核配置（阈值 + 开关）：改它即时重算 scene，独立于文档与撤销栈 */
  const checkConfig = ref<CheckConfig>(loadCheckConfig())

  function setCheckConfig(next: CheckConfig): void {
    checkConfig.value = next
    saveCheckConfig(next)
  }
  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)
  const undoLabel = computed(() => past.value[past.value.length - 1]?.label ?? '')
  const redoLabel = computed(() => future.value[future.value.length - 1]?.label ?? '')

  const generatedScene = computed(() => safeScene(generatedDoc.value, checkConfig.value))
  const draftScene = computed(() => safeScene(doc.value, checkConfig.value))
  const scene = computed(() =>
    mode.value === 'auto'
      ? draftScene.value
      : mergeScenes(doc.value, generatedScene.value, draftScene.value, through.value),
  )
  const dirty = computed(() => contentKey(doc.value) !== contentKey(generatedDoc.value))

  let changeTimer: ReturnType<typeof setTimeout> | null = null
  /** 连续微调的合并键：同 key 且间隔 ≤1s 只压一次撤销栈（方向键连点回到一步） */
  let lastCoalesce: { key: string; at: number } | null = null

  function save(next: LayoutDoc): void {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // 浏览器禁用 localStorage 时静默降级为仅内存
    }
  }

  function saveUi(): void {
    writeUi({
      mode: mode.value,
      through: through.value,
      noCabinets: noCabinets.value,
      skipTrayRows: skipTrayRows.value,
      trayMultiLayer: trayMultiLayer.value,
    })
  }

  /** 第 4 步「本机房无机柜」：纯 UI 态，只写 UI 键，不进文档与撤销栈。 */
  function setNoCabinets(value: boolean): void {
    if (noCabinets.value === value) return
    noCabinets.value = value
    saveUi()
  }

  /** 第 5 步：切换行带的「不接线」声明。 */
  function toggleSkipTrayRow(id: string): void {
    skipTrayRows.value = skipTrayRows.value.includes(id)
      ? skipTrayRows.value.filter((item) => item !== id)
      : [...skipTrayRows.value, id]
    saveUi()
  }

  /** 第 5 步：单层 / 多层视图开关（逻辑标记）。 */
  function setTrayMultiLayer(value: boolean): void {
    if (trayMultiLayer.value === value) return
    trayMultiLayer.value = value
    saveUi()
  }

  function flashDiff(label: string, before: LayoutScene, after: LayoutScene): void {
    const diff = diffScene(before, after)
    lastChange.value = { ...diff, label, at: Date.now() }
    changedIds.value = [...new Set([...diff.added, ...diff.moved])]
    if (changeTimer) clearTimeout(changeTimer)
    changeTimer = setTimeout(() => {
      changedIds.value = []
    }, 1600)
  }

  function contentKey(value: LayoutDoc): string {
    const { updatedAt: _updatedAt, ...rest } = value
    return JSON.stringify(rest)
  }

  function snapshot(label: string): HistoryEntry {
    return {
      label,
      doc: cloneDoc(doc.value),
      generatedDoc: cloneDoc(generatedDoc.value),
      through: through.value,
      mode: mode.value,
    }
  }

  function pushHistory(label: string): void {
    past.value = [...past.value.slice(-99), snapshot(label)]
    future.value = []
    lastCoalesce = null
  }

  function applyEntry(entry: HistoryEntry): void {
    doc.value = entry.doc
    generatedDoc.value = entry.generatedDoc
    through.value = entry.through
    mode.value = entry.mode
    save(doc.value)
    saveUi()
    historyVersion.value += 1
    lastCoalesce = null
  }

  function commit(
    next: LayoutDoc,
    label = '编辑',
    options: { record?: boolean; coalesce?: string } = {},
  ): void {
    const normalized = normalizeDoc(next)
    if (contentKey(normalized) === contentKey(doc.value)) return
    const before = scene.value
    // 合并连续同类操作（如方向键连点）：同 key 且间隔 ≤1s 只压一次撤销栈
    const now = Date.now()
    const merged =
      !!options.coalesce && lastCoalesce?.key === options.coalesce && now - lastCoalesce.at <= 1000
    if (options.record !== false && !merged) pushHistory(label)
    lastCoalesce = options.coalesce ? { key: options.coalesce, at: now } : null
    doc.value = normalized
    save(normalized)
    flashDiff(label, before, scene.value)
  }

  function update(mutator: (draft: LayoutDoc) => void, label = '编辑'): void {
    const draft = cloneDoc(doc.value)
    mutator(draft)
    commit(draft, label)
  }

  /** 方向键微调：同一次连续操作（1s 内）合并为一步撤销。 */
  function nudge(id: string, dx: number, dy: number): boolean {
    const draft = cloneDoc(doc.value)
    if (!nudgeItem(draft, id, dx, dy)) return false
    commit(draft, '微调', { coalesce: `nudge:${id}` })
    return true
  }

  /** 切换楼层：只换当前层，不进撤销栈。 */
  function setActiveLevel(levelId: string): void {
    if (doc.value.activeLevelId === levelId) return
    const draft = cloneDoc(doc.value)
    draft.activeLevelId = levelId
    const generated = cloneDoc(generatedDoc.value)
    generated.activeLevelId = levelId
    doc.value = normalizeDoc(draft)
    generatedDoc.value = normalizeDoc(generated)
    save(doc.value)
  }

  function generateTo(stage: StageKey): void {
    const before = scene.value
    pushHistory(`生成${STAGE_LABELS[stage]}`)
    generatedDoc.value = cloneDoc(doc.value)
    through.value = generatedThrough(stage)
    saveUi()
    flashDiff(`生成${STAGE_LABELS[stage]}`, before, scene.value)
  }

  function generateAll(): void {
    const before = scene.value
    pushHistory('生成全部')
    generatedDoc.value = cloneDoc(doc.value)
    through.value = STAGE_ORDER.length
    saveUi()
    flashDiff('生成全部', before, scene.value)
  }

  function setMode(next: GenerationMode): void {
    if (next === mode.value) return
    const before = scene.value
    pushHistory(next === 'auto' ? '切换自动接力' : '切换手动生成')
    mode.value = next
    if (next === 'manual') generatedDoc.value = cloneDoc(doc.value)
    through.value = STAGE_ORDER.length
    saveUi()
    flashDiff(next === 'auto' ? '切换自动接力' : '切换手动生成', before, scene.value)
  }

  function undo(): void {
    const entry = past.value[past.value.length - 1]
    if (!entry) return
    const before = scene.value
    const current = snapshot(entry.label)
    past.value = past.value.slice(0, -1)
    future.value = [...future.value, current].slice(-100)
    applyEntry(entry)
    flashDiff(`撤销：${entry.label}`, before, scene.value)
  }

  function redo(): void {
    const entry = future.value[future.value.length - 1]
    if (!entry) return
    const before = scene.value
    const current = snapshot(entry.label)
    future.value = future.value.slice(0, -1)
    past.value = [...past.value, current].slice(-100)
    applyEntry(entry)
    flashDiff(`重做：${entry.label}`, before, scene.value)
  }

  function reset(): void {
    const next = createDefaultDoc()
    const before = scene.value
    pushHistory('重置')
    doc.value = next
    generatedDoc.value = cloneDoc(next)
    through.value = mode.value === 'auto' ? STAGE_ORDER.length : 1
    save(next)
    saveUi()
    flashDiff('重置', before, scene.value)
  }

  function importDoc(raw: unknown): boolean {
    try {
      const parsed =
        raw && typeof raw === 'object' && 'doc' in raw ? (raw as { doc: unknown }).doc : raw
      if (!parsed || typeof parsed !== 'object') return false
      const candidate = parsed as Partial<LayoutDoc>
      if (!Array.isArray(candidate.room?.outline)) return false
      const normalized = normalizeDoc(candidate as LayoutDoc)
      const before = scene.value
      pushHistory('导入')
      doc.value = normalized
      generatedDoc.value = cloneDoc(normalized)
      through.value = STAGE_ORDER.length
      save(normalized)
      saveUi()
      flashDiff('导入', before, scene.value)
      return true
    } catch {
      return false
    }
  }

  function exportDoc(): LayoutDoc {
    return cloneDoc(doc.value)
  }

  onScopeDispose(() => {
    if (changeTimer) clearTimeout(changeTimer)
  })

  return {
    doc,
    scene,
    mode,
    through,
    noCabinets,
    setNoCabinets,
    skipTrayRows,
    toggleSkipTrayRow,
    trayMultiLayer,
    setTrayMultiLayer,
    dirty,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    historyVersion,
    checkConfig,
    setCheckConfig,
    changedIds,
    lastChange,
    commit,
    update,
    nudge,
    undo,
    redo,
    reset,
    generateTo,
    generateAll,
    setActiveLevel,
    setMode,
    importDoc,
    exportDoc,
  }
}
