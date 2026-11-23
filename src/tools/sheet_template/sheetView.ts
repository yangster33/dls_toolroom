/**
 * 图框图签的视图状态：元素级显示开关 + 网格/提示开关。
 * 与 SheetDocument 分离，切换显示不会进入撤销历史或导出 JSON。
 *
 * 可见性判定（`ViewState` / `isGroupVisible`）已下沉到 `plot/visibility.ts`：
 * 内核渲染与 DXF 写出只认「分组是否可见」，不依赖这里的视图树。
 */
import { isGroupVisible, type ViewState } from './plot/visibility'

export { isGroupVisible }
export type { ViewState }

export type ViewScope = 'frame' | 'titleBlock' | 'both'

export interface ViewGroup {
  id: string
  label: string
  scope?: ViewScope
  children?: ViewGroup[]
  defaultVisible?: boolean
  description?: string
}

export const VIEW_TREE: ViewGroup[] = [
  {
    id: 'frame',
    label: '图框',
    scope: 'frame',
    children: [
      { id: 'paper', label: '纸张边界', defaultVisible: true },
      { id: 'frame.line', label: '图框线', defaultVisible: true },
      {
        id: 'frame.binding',
        label: '装订边参考区',
        defaultVisible: false,
        description: '视图辅助，不是国标图线',
      },
      { id: 'symbol.centering', label: '对中符号', defaultVisible: true },
      { id: 'zone.mark', label: '分区标记', defaultVisible: true },
      { id: 'zone.number', label: '分区编号', defaultVisible: true },
    ],
  },
  {
    id: 'titleBlock',
    label: '图签',
    scope: 'titleBlock',
    children: [
      { id: 'titleBlock.border', label: '图签外框', defaultVisible: true },
      { id: 'titleBlock.cellBorder', label: '单元格边框', defaultVisible: true },
      { id: 'titleBlock.label', label: '标签文字', defaultVisible: true },
      { id: 'titleBlock.value', label: '用户文字', defaultVisible: true },
    ],
  },
  {
    id: 'aux',
    label: '辅助',
    scope: 'both',
    children: [
      { id: 'grid', label: '编辑网格', defaultVisible: true },
      { id: 'tooltip', label: '鼠标提示', defaultVisible: true },
    ],
  },
]

const LEAF_GROUPS: ViewGroup[] = VIEW_TREE.flatMap((group) => group.children ?? [group])

/**
 * 按双状态取显示树：图框预览只给图框 + 辅助，图签编辑只给图签 + 辅助。
 */
export function viewGroupsFor(scope: 'frame' | 'titleBlock'): ViewGroup[] {
  return VIEW_TREE.filter((group) => group.scope === scope || group.scope === 'both')
}

export function createDefaultViewState(): ViewState {
  const groups: Record<string, boolean> = {}
  for (const group of LEAF_GROUPS) {
    groups[group.id] = group.defaultVisible !== false
  }
  return {
    showGrid: true,
    showTooltips: true,
    groups,
  }
}

export function groupState(state: ViewState, group: ViewGroup): 'all' | 'some' | 'none' {
  if (!group.children?.length) {
    return isGroupVisible(state, group.id) ? 'all' : 'none'
  }
  const states = group.children.map((child) => groupState(state, child))
  if (states.every((item) => item === 'all')) return 'all'
  if (states.every((item) => item === 'none')) return 'none'
  return 'some'
}

export function setGroupState(state: ViewState, group: ViewGroup, visible: boolean): void {
  if (group.children?.length) {
    for (const child of group.children) setGroupState(state, child, visible)
  } else {
    state.groups[group.id] = visible
  }
}
