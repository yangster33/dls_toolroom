/**
 * 画布工具单一注册表。
 *
 * 工具栏按钮、操作卡按钮、画布底部提示、状态栏文案都从这里取，
 * 避免同一工具在两处各写一份文案导致漂移。
 */
import type { ToolMode } from '../model/types'

export type ToolGroup = 'view' | 'room' | 'structure' | 'equipment' | 'opening' | 'plan' | 'floor'

export interface ToolSpec {
  key: ToolMode
  /** 工具栏按钮文案 */
  label: string
  /** 操作卡按钮文案；不填表示操作卡不出现该工具 */
  actionLabel?: string
  /** 画布底部提示 */
  hint: string
  group: ToolGroup
}

export const TOOL_SPECS: Record<ToolMode, ToolSpec> = {
  select: {
    key: 'select',
    label: '选择',
    hint: '单击选中；Ctrl/⌘ 加选、Shift 并入；空白拖框框选；拖动图元时中心跟手（光标 = 图元中心），多选时整组平移；滚轮缩放',
    group: 'view',
  },
  'format-brush': {
    key: 'format-brush',
    label: '格式刷',
    hint: '先点一个图元拾取规格，再点同类图元逐个套用；Esc 或再按 S 退出',
    group: 'view',
  },
  'draw-room': {
    key: 'draw-room',
    label: '画墙',
    actionLabel: '画墙',
    hint: '单击加点；「正交」开关控制水平/垂直，按住 Shift 临时自由角度；点回起点 / 双击 / Enter 闭合；Backspace 退一点',
    group: 'room',
  },
  'draw-room-merge': {
    key: 'draw-room-merge',
    label: '合并面',
    actionLabel: '合并面',
    hint: '画一个与房间相交/相接的面，闭合后与房间并集；结果必须连通',
    group: 'room',
  },
  'draw-room-cut': {
    key: 'draw-room-cut',
    label: '挖洞',
    actionLabel: '挖洞',
    hint: '在房间内画一个完全在内部的闭合面，闭合后从房间挖掉',
    group: 'room',
  },
  'draw-guide': {
    key: 'draw-guide',
    label: '辅助线',
    actionLabel: '辅助线',
    hint: '单击起点、再单击终点画两点辅助线；作吸附目标，可删除',
    group: 'room',
  },
  'draw-floor-cut': {
    key: 'draw-floor-cut',
    label: '不铺区',
    actionLabel: '画不铺区',
    hint: '在房间内画一个闭合面，画完即从铺装里扣掉（可画到墙外，只算墙内那部分；多个面自动合并）；点回起点或 Enter 闭合',
    group: 'floor',
  },
  'draw-floor-area': {
    key: 'draw-floor-area',
    label: '铺板区',
    actionLabel: '画铺板区',
    hint: '画一个闭合面作为铺装范围（可跨墙，只算墙内部分；多个面自动合并），画完自动切到「手工铺板区」',
    group: 'floor',
  },
  'place-column': {
    key: 'place-column',
    label: '柱',
    actionLabel: '加柱',
    hint: '单击按预置尺寸放柱；按住拖动画出尺寸',
    group: 'structure',
  },
  'place-keepout': {
    key: 'place-keepout',
    label: '禁布',
    actionLabel: '加禁布',
    hint: '单击按预置尺寸放禁布；按住拖动画出尺寸',
    group: 'structure',
  },
  'place-stair': {
    key: 'place-stair',
    label: '楼梯',
    actionLabel: '楼梯',
    hint: '单击按预置尺寸放楼梯；按住拖动画出尺寸；可在右侧改起止楼层',
    group: 'structure',
  },
  'place-door': {
    key: 'place-door',
    label: '门',
    actionLabel: '门',
    hint: '在墙上单击放门；离墙 600 mm 内才有效；按住沿墙拖动可定宽',
    group: 'opening',
  },
  'place-window': {
    key: 'place-window',
    label: '窗',
    actionLabel: '窗',
    hint: '在墙上单击放窗；离墙 600 mm 内才有效；按住沿墙拖动可定宽',
    group: 'opening',
  },
  'place-feeder-window': {
    key: 'place-feeder-window',
    label: '外墙洞',
    actionLabel: '外墙洞',
    hint: '在墙上单击放外墙洞；离墙 600 mm 内才有效；按住沿墙拖动可定宽',
    group: 'opening',
  },
  'place-row': {
    key: 'place-row',
    label: '行带',
    actionLabel: '加一行',
    hint: '单击手工放置一条机柜行带',
    group: 'plan',
  },
  'place-cabinet': {
    key: 'place-cabinet',
    label: '机柜',
    actionLabel: '放机柜',
    hint: '在行带槽位单击放置并锁定机柜',
    group: 'plan',
  },
  'place-power': {
    key: 'place-power',
    label: '电源',
    actionLabel: '加电源',
    hint: '单击按预置尺寸放电源；按住拖动画出尺寸',
    group: 'equipment',
  },
  'place-battery': {
    key: 'place-battery',
    label: '电池',
    actionLabel: '加电池',
    hint: '单击按预置尺寸放电池；按住拖动画出尺寸',
    group: 'equipment',
  },
  'place-ac': {
    key: 'place-ac',
    label: '空调',
    actionLabel: '加空调',
    hint: '单击按预置尺寸放空调；按住拖动画出尺寸',
    group: 'equipment',
  },
  'place-ac-outdoor': {
    key: 'place-ac-outdoor',
    label: '室外机',
    actionLabel: '加室外机',
    hint: '单击放置空调室外机；允许放在房间外（露台/屋面），铜管末端会自动接到它',
    group: 'equipment',
  },
  'place-generator': {
    key: 'place-generator',
    label: '油机',
    actionLabel: '加油机',
    hint: '单击放置发电机组占位（只标位置与字段，不做油机间/排烟/储油）',
    group: 'equipment',
  },
  'place-ground-bar': {
    key: 'place-ground-bar',
    label: '接地排',
    actionLabel: '加接地排',
    hint: '单击放置接地排/接地母线（挂墙，默认距地板 300 mm）',
    group: 'equipment',
  },
  'draw-ac-pipe': {
    key: 'draw-ac-pipe',
    label: '空调铜管',
    actionLabel: '画铜管',
    hint: '单击画冷媒铜管折线，双击 / Enter 结束；长度与冷媒追加量自动算；末端可自由（至室外机）',
    group: 'equipment',
  },
  'draw-tray': {
    key: 'draw-tray',
    label: '走线',
    actionLabel: '画主干',
    hint: '单击画主干，双击 / Enter 结束，Esc 取消',
    group: 'plan',
  },
  pan: {
    key: 'pan',
    label: '手型',
    hint: '按住拖动画布；空格可临时切换，中键也能拖',
    group: 'view',
  },
  measure: {
    key: 'measure',
    label: '尺子',
    hint: '单击两点量距离：显示长度与方位角；再点开始新一轮，Esc 清除',
    group: 'view',
  },
  'measure-angle': {
    key: 'measure-angle',
    label: '量角器',
    hint: '依次单击 边 A、顶点、边 C 量夹角；再点开始新一轮，Esc 清除',
    group: 'view',
  },
}

export const TOOL_ORDER: ToolMode[] = [
  'select',
  'format-brush',
  'draw-room',
  'draw-room-merge',
  'draw-room-cut',
  'draw-guide',
  'draw-floor-cut',
  'draw-floor-area',
  'place-column',
  'place-keepout',
  'place-stair',
  'place-door',
  'place-window',
  'place-feeder-window',
  'place-row',
  'place-cabinet',
  'place-power',
  'place-battery',
  'place-ac',
  'place-ac-outdoor',
  'place-generator',
  'place-ground-bar',
  'draw-ac-pipe',
  'draw-tray',
  'pan',
  'measure',
  'measure-angle',
]

export function toolSpecOf(tool: ToolMode): ToolSpec {
  return TOOL_SPECS[tool]
}

export function toolLabel(tool: ToolMode): string {
  return TOOL_SPECS[tool].label
}

/** 某一步骤下允许的工具（保持注册表顺序）。 */
export function toolsFor(keys: ToolMode[]): ToolSpec[] {
  const allowed = new Set(keys)
  return TOOL_ORDER.filter((key) => allowed.has(key)).map((key) => TOOL_SPECS[key])
}

/** 操作卡只展示带 actionLabel 的工具。 */
export function actionToolsFor(keys: ToolMode[]): ToolSpec[] {
  return toolsFor(keys).filter((spec) => spec.actionLabel !== undefined)
}
