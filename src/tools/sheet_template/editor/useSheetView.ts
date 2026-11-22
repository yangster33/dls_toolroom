/**
 * 元素级显示开关。
 *
 * 单一真值：`viewState.groups`。`showGrid` / `showTooltips` 由 groups 派生，
 * 不再各存一份，避免「工具条取消网格 → 全显又把它打开」这类双源问题。
 */
import { computed, type Ref } from 'vue'
import {
  groupState,
  isGroupVisible,
  setGroupState,
  viewGroupsFor,
  type ViewGroup,
  type ViewState,
} from '../sheetView'

export interface SheetViewOptions {
  viewState: Ref<ViewState>
  centerTab: Ref<'grid' | 'preview'>
}

export function useSheetView(options: SheetViewOptions) {
  const { viewState, centerTab } = options

  const showGrid = computed(() => viewState.value.groups.grid !== false)
  const showTooltips = computed(() => viewState.value.groups.tooltip !== false)
  const viewTree = computed(() =>
    viewGroupsFor(centerTab.value === 'preview' ? 'frame' : 'titleBlock'),
  )

  function isViewVisible(id: string): boolean {
    return isGroupVisible(viewState.value, id)
  }

  function toggleView(id: string, visible: boolean): void {
    viewState.value.groups[id] = visible
  }

  function onViewCheck(id: string, event: Event): void {
    toggleView(id, (event.target as HTMLInputElement).checked)
  }

  function onGridToggle(event: Event): void {
    toggleView('grid', (event.target as HTMLInputElement).checked)
  }

  function toggleParent(group: ViewGroup, visible: boolean): void {
    setGroupState(viewState.value, group, visible)
  }

  function setAllView(visible: boolean): void {
    for (const group of viewTree.value) setGroupState(viewState.value, group, visible)
  }

  function viewGroupState(group: ViewGroup): 'all' | 'some' | 'none' {
    return groupState(viewState.value, group)
  }

  function viewGroupStateLabel(group: ViewGroup): string {
    const state = viewGroupState(group)
    return state === 'all' ? '全显' : state === 'none' ? '全隐' : '部分'
  }

  return {
    viewTree,
    showGrid,
    showTooltips,
    isViewVisible,
    toggleView,
    onViewCheck,
    onGridToggle,
    toggleParent,
    setAllView,
    viewGroupState,
    viewGroupStateLabel,
  }
}
