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
import { STORAGE_KEY, cloneDoc, createDefaultDoc, normalizeDoc } from './model/doc'
import { diffScene } from './model/diff'
import { compute } from './engine/compute'
import { mergeScenes } from './engine/view'
import { STAGE_ORDER, generatedThrough } from './model/stage'
import type { LayoutDoc, LayoutScene, SceneDiff, StageKey } from './model/types'

export type GenerationMode = 'manual' | 'auto'

const UI_KEY = 'dls.room_layout.ui.v2'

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
}

function loadUi(): UiState {
  try {
    if (typeof localStorage === 'undefined') return { mode: 'manual', through: 1 }
    const raw = localStorage.getItem(UI_KEY)
    if (!raw) return { mode: 'manual', through: 1 }
    const parsed = JSON.parse(raw) as Partial<UiState>
    const mode: GenerationMode = parsed.mode === 'auto' ? 'auto' : 'manual'
    const storedThrough = Math.max(
      1,
      Math.min(STAGE_ORDER.length, Math.round(parsed.through ?? 1)),
    )
    return { mode, through: mode === 'auto' ? STAGE_ORDER.length : storedThrough }
  } catch {
    return { mode: 'manual', through: 1 }
  }
}

function loadDoc(): LayoutDoc {
  try {
    if (typeof localStorage === 'undefined') return createDefaultDoc()
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createDefaultDoc()
    const parsed = JSON.parse(raw) as Partial<LayoutDoc>
    if (parsed.schema !== 2) return createDefaultDoc()
    return normalizeDoc(parsed as LayoutDoc)
  } catch {
    return createDefaultDoc()
  }
}

function safeScene(doc: LayoutDoc): LayoutScene {
  try {
    return compute(doc)
  } catch {
    return {
      outline: doc.room.outline,
      area: 0,
      bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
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
        supportCounts: { power: 0, battery: 0, ac: 0, feeder: 0 },
      },
    }
  }
}

export function useRoomLayoutDoc() {
  const initialDoc = loadDoc()
  const initialUi = loadUi()
  const doc = ref<LayoutDoc>(initialDoc)
  const generatedDoc = ref<LayoutDoc>(cloneDoc(initialDoc))
  const mode = ref<GenerationMode>(initialUi.mode)
  const through = ref(initialUi.through)
  const past = shallowRef<LayoutDoc[]>([])
  const future = shallowRef<LayoutDoc[]>([])
  const changedIds = ref<string[]>([])
  const lastChange = ref<ChangeSummary | null>(null)
  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)

  const generatedScene = computed(() => safeScene(generatedDoc.value))
  const draftScene = computed(() => safeScene(doc.value))
  const scene = computed(() =>
    mode.value === 'auto'
      ? draftScene.value
      : mergeScenes(doc.value, generatedScene.value, draftScene.value, through.value),
  )
  const dirty = computed(() => contentKey(doc.value) !== contentKey(generatedDoc.value))

  let changeTimer: ReturnType<typeof setTimeout> | null = null

  function save(next: LayoutDoc): void {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // 浏览器禁用 localStorage 时静默降级为仅内存
    }
  }

  function saveUi(): void {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(UI_KEY, JSON.stringify({ mode: mode.value, through: through.value }))
    } catch {
      // 同上
    }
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

  function commit(next: LayoutDoc, label = '编辑'): void {
    const normalized = normalizeDoc(next)
    if (contentKey(normalized) === contentKey(doc.value)) return
    const before = scene.value
    past.value = [...past.value.slice(-99), cloneDoc(doc.value)]
    future.value = []
    doc.value = normalized
    save(normalized)
    flashDiff(label, before, scene.value)
  }

  function update(mutator: (draft: LayoutDoc) => void, label = '编辑'): void {
    const draft = cloneDoc(doc.value)
    mutator(draft)
    commit(draft, label)
  }

  function generateTo(stage: StageKey): void {
    const before = scene.value
    generatedDoc.value = cloneDoc(doc.value)
    through.value = generatedThrough(stage)
    saveUi()
    flashDiff(`生成${STAGE_LABELS[stage]}`, before, scene.value)
  }

  function generateAll(): void {
    const before = scene.value
    generatedDoc.value = cloneDoc(doc.value)
    through.value = STAGE_ORDER.length
    saveUi()
    flashDiff('生成全部', before, scene.value)
  }

  function setMode(next: GenerationMode): void {
    if (next === mode.value) return
    const before = scene.value
    mode.value = next
    if (next === 'manual') generatedDoc.value = cloneDoc(doc.value)
    through.value = STAGE_ORDER.length
    saveUi()
    flashDiff(next === 'auto' ? '切换自动接力' : '切换手动生成', before, scene.value)
  }

  function undo(): void {
    const previous = past.value[past.value.length - 1]
    if (!previous) return
    const before = scene.value
    past.value = past.value.slice(0, -1)
    future.value = [cloneDoc(doc.value), ...future.value].slice(0, 100)
    doc.value = previous
    save(previous)
    flashDiff('撤销', before, scene.value)
  }

  function redo(): void {
    const next = future.value[0]
    if (!next) return
    const before = scene.value
    future.value = future.value.slice(1)
    past.value = [...past.value, cloneDoc(doc.value)].slice(-100)
    doc.value = next
    save(next)
    flashDiff('重做', before, scene.value)
  }

  function reset(): void {
    const next = createDefaultDoc()
    const before = scene.value
    past.value = [...past.value.slice(-99), cloneDoc(doc.value)]
    future.value = []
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
        raw && typeof raw === 'object' && 'doc' in raw
          ? (raw as { doc: unknown }).doc
          : raw
      if (!parsed || typeof parsed !== 'object') return false
      const candidate = parsed as Partial<LayoutDoc>
      if (!Array.isArray(candidate.room?.outline)) return false
      const normalized = normalizeDoc(candidate as LayoutDoc)
      const before = scene.value
      past.value = [...past.value.slice(-99), cloneDoc(doc.value)]
      future.value = []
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
    dirty,
    canUndo,
    canRedo,
    changedIds,
    lastChange,
    commit,
    update,
    undo,
    redo,
    reset,
    generateTo,
    generateAll,
    setMode,
    importDoc,
    exportDoc,
  }
}
