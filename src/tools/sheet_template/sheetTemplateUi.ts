/**
 * 图框图签页的静态选项与展示辅助。
 *
 * 这里只放不依赖组件状态的东西：选项常量与展示辅助。
 */

export const paperSizes = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A3+1', 'A3+1/2'] as const

export const fontPresets = [
  {
    label: '微软雅黑 / 苹方',
    value: "'Microsoft YaHei', 'Noto Sans SC', 'PingFang SC', sans-serif",
  },
  { label: '宋体', value: "SimSun, 'Songti SC', serif" },
  { label: '黑体', value: "SimHei, 'Heiti SC', sans-serif" },
  { label: 'Noto Sans SC', value: "'Noto Sans SC', sans-serif" },
  { label: '思源黑体', value: "'Source Han Sans SC', sans-serif" },
] as const

export const templateKinds = ['gb', 'simple', 'minimal'] as const

export const alignOptions = [
  { value: 'left', label: '左' },
  { value: 'center', label: '中' },
  { value: 'right', label: '右' },
] as const

export const valignOptions = [
  { value: 'top', label: '上' },
  { value: 'middle', label: '中' },
  { value: 'bottom', label: '下' },
] as const
