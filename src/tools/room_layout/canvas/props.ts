import type { LayoutDoc, LayoutScene, StageKey, ToolMode } from '../model/types'
import type { PlacementSize } from '../ui/usePlacementPrefs'
import { DEFAULT_SNAP_GRID } from '../model/grid'

export interface RoomCanvasProps {
    doc: LayoutDoc
    scene: LayoutScene
    stage: StageKey
    tool: ToolMode
    selection: string | null
    /** 多选集合（含主选中）；缺省按 `selection` 单值处理 */
    selectionIds?: string[]
    changedIds: string[]
    showGrid: boolean
    showLabels: boolean
    showRows: boolean
    showEquipment: boolean
    /** 机柜是否显示（配套步骤只看配套） */
    showCabinets?: boolean
    /** 图例点击后的高亮请求（nonce 变化即重播动画） */
    flash?: { key: string; nonce: number } | null
    showTrays: boolean
    showCables: boolean
    showDimensions: boolean
    /** 静电地板图层开关（默认开） */
    showFloor?: boolean
    stale: boolean
    /** 当前编辑楼层 */
    levelId?: string
    /** 当前工具的放置参数（尺寸/角度/洞宽） */
    placement?: PlacementSize | null
    /** 吸附开关 */
    snap?: boolean
    /** 角度标注开关 */
    showAngles?: boolean
    /** 辅助线图层开关 */
    showGuides?: boolean
    /** 正交绘制（默认关，按住 Shift 临时自由） */
    ortho?: boolean
    /** 吸附网格步长（mm），与缩放解耦；缺省 100 */
    snapGrid?: number
  }

export const ROOM_CANVAS_DEFAULTS = {
    showRows: true,
    showEquipment: true,
    showCabinets: true,
    flash: null,
    showFloor: true,
    snap: true,
    showAngles: false,
    showGuides: true,
    ortho: false,
    snapGrid: DEFAULT_SNAP_GRID,
    selectionIds: () => [],
}
