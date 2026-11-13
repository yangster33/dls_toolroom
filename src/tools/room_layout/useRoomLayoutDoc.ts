/**
 * 文档状态 + 全量重算 + 撤销/重做 + 本地持久化。
 *
 * 所有修改都走 update/commit；自动项永远由 compute(doc) 派生。
 */
import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import { STORAGE_KEY, cloneDoc, createDefaultDoc, normalizeDoc } from './model/doc'
import { diffScene } from './model/diff'
import { compute } from './engine/compute'
import type { LayoutDoc, LayoutScene, SceneDiff } from './model/types'

export interface ChangeSummary extends SceneDiff {
  label: string
  at: number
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
  const doc = ref<LayoutDoc>(loadDoc())
  const past = shallowRef<LayoutDoc[]>([])
  const future = shallowRef<LayoutDoc[]>([])
  const changedIds = ref<string[]>([])
  const lastChange = ref<ChangeSummary | null>(null)
  const scene = computed(() => safeScene(doc.value))
  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)

  let changeTimer: ReturnType<typeof setTimeout> | null = null

  function save(next: LayoutDoc): void {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // 浏览器禁用 localStorage 时静默降级为仅内存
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
    commit(createDefaultDoc(), '重置')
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
      commit(normalizeDoc(candidate as LayoutDoc), '导入')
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
    canUndo,
    canRedo,
    changedIds,
    lastChange,
    commit,
    update,
    undo,
    redo,
    reset,
    importDoc,
    exportDoc,
  }
}
