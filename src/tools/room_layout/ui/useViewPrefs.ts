/**
 * 视图偏好：与 LayoutDoc 无关的本地设置（吸附网格分辨率等）。
 *
 * 存在 localStorage，和 usePlacementPrefs 同一套路：改一次下次沿用。
 */
import { ref, watch } from 'vue'
import { DEFAULT_SNAP_GRID, normalizeSnapGrid } from '../model/grid'

const STORAGE_KEY = 'dls.room_layout.view.v1'

interface ViewPrefs {
  snapGrid: number
}

function loadSnapGrid(): number {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_SNAP_GRID
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SNAP_GRID
    const parsed = JSON.parse(raw) as Partial<ViewPrefs>
    return normalizeSnapGrid(parsed.snapGrid)
  } catch {
    return DEFAULT_SNAP_GRID
  }
}

export function useViewPrefs() {
  const snapGrid = ref(loadSnapGrid())

  watch(snapGrid, (value) => {
    try {
      if (typeof localStorage === 'undefined') return
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ snapGrid: value }))
    } catch {
      // 存储不可用时只保留内存
    }
  })

  function setSnapGrid(value: number): void {
    snapGrid.value = normalizeSnapGrid(value)
  }

  return { snapGrid, setSnapGrid }
}
