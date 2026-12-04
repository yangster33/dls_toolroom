/**
 * 可见性过滤：出图内核只需要「某个分组是否可见」，不关心编辑器里的分组树。
 *
 * 分组树、默认值、全显/全隐仍在 `sheetView.ts`；图标/提示等 UI 字段只做透传，
 * 这样 DXF 与图框渲染可以完全脱离 UI 视图配置。
 */

export interface ViewState {
  showGrid: boolean
  showTooltips: boolean
  groups: Record<string, boolean>
}

export function isGroupVisible(
  state: ViewState | undefined,
  group: string | undefined,
): boolean {
  if (!state) return true
  if (!group) return true
  return state.groups[group] !== false
}
