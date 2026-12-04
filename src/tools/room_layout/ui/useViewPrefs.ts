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
  /** 画布图例是否收起 */
  legendCollapsed: boolean
}

function loadPrefs(): ViewPrefs {
  const fallback: ViewPrefs = { snapGrid: DEFAULT_SNAP_GRID, legendCollapsed: false }
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<ViewPrefs>
    return {
      snapGrid: normalizeSnapGrid(parsed.snapGrid),
      legendCollapsed: parsed.legendCollapsed === true,
    }
  } catch {
    return fallback
  }
}

export function useViewPrefs() {
  const stored = loadPrefs()
  const snapGrid = ref(stored.snapGrid)
  const legendCollapsed = ref(stored.legendCollapsed)

  watch(
    [snapGrid, legendCollapsed],
    ([grid, collapsed]) => {
      try {
        if (typeof localStorage === 'undefined') return
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ snapGrid: grid, legendCollapsed: collapsed }),
        )
      } catch {
        // 存储不可用时只保留内存
      }
    },
    { deep: true },
  )

  function setSnapGrid(value: number): void {
    snapGrid.value = normalizeSnapGrid(value)
  }

  function toggleLegend(): void {
    legendCollapsed.value = !legendCollapsed.value
  }

  return { snapGrid, setSnapGrid, legendCollapsed, toggleLegend }
}
