import type { OpeningKind, ToolMode } from '../model/types'
import type { OpeningPlacement, WallEdge } from '../model/levels'
import type { Point, Rect } from '../types'

export type DragState =
  | { type: 'pan'; startClient: Point; startView: { x: number; y: number } }
  | {
      type: 'item'
      id: string
      /** 按下点（世界坐标）：只用来判断"点选"还是"真拖"，不作为位移基准 */
      pressWorld: Point
      /** 拖拽锚点 = 图元的视觉中心，跟手的是它 */
      anchor: Point
      original: Rect
      current: Rect
      /** 越过起步阈值后才开始按中心跟手，避免单击选中时图元闪一下 */
      armed: boolean
    }
  | { type: 'group'; ids: string[]; startWorld: Point; delta: { x: number; y: number } }
  | { type: 'box'; start: Point; current: Point }
  | { type: 'vertex'; index: number; current: Point }
  | { type: 'edge'; index: number; distance: number }
  | { type: 'tray-point'; id: string; index: number; current: Point }
  | { type: 'opening'; id: string; current: Point; angle: number; wallEdgeIndex: number }
  | { type: 'draw-item'; tool: ToolMode; start: Point; current: Point }
  | {
      type: 'draw-opening'
      kind: OpeningKind
      edge: WallEdge
      startT: number
      currentT: number
      placement: OpeningPlacement
    }

export interface RoomCanvasEmits {
  select: [id: string | null]
  /** Ctrl 单击：在集合里切换去留 */
  'toggle-select': [id: string]
  /** Shift 单击：并入集合 */
  'add-select': [id: string]
  /** 框选：世界坐标矩形 */
  'select-box': [rect: Rect]
  /** 双击机柜：整排选中（父组件展开成同排的机柜集合） */
  'select-row': [id: string]
  /** 多选拖动松手：整组位移 */
  'commit-move-many': [ids: string[], dx: number, dy: number]
  /** 格式刷：点中的目标 */
  'brush-target': [id: string]
  'commit-outline': [points: Point[]]
  'commit-vertex': [index: number, point: Point]
  'commit-edge': [payload: { index: number; outline: Point[] }]
  'insert-vertex': [index: number, point: Point]
  'delete-vertex': [index: number]
  'commit-move': [id: string, rect: Rect]
  'commit-tray-point': [id: string, index: number, point: Point]
  'commit-tray': [points: Point[]]
  'commit-ac-pipe': [points: Point[]]
  'place-opening': [
    payload: {
      kind: OpeningKind
      point: Point
      angle: number
      wallEdgeIndex: number
      width: number
    },
  ]
  'commit-opening': [id: string, point: Point, angle: number, wallEdgeIndex: number]
  place: [tool: ToolMode, point: Point]
  'place-rect': [tool: ToolMode, rect: Rect]
  'place-rejected': [message: string]
  'commit-merge': [points: Point[]]
  'commit-cut': [points: Point[]]
  'commit-floor-cut': [points: Point[]]
  'commit-floor-area': [points: Point[]]
  'commit-guide': [points: Point[]]
  cursor: [point: Point]
  'delete-selection': []
  /** 内容越出当前视图（供状态栏提示"适应"） */
  overflow: [value: boolean]
  /** 点了指北针（父组件弹角度调节） */
  'pick-north': []
}
