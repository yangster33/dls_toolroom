/**
 * 「施工中」标记的唯一真源。
 *
 * 为什么要这个：未完成验收的组件如果压在长期分支上，主干会漂移、回填成本越滚越大。
 * 折中办法是让它先上主干，但界面上必须一眼看出「还没验收」——徽标挂在四处
 * （工具索引 / 首页常用 / 侧栏搜索 / 页面顶部横幅），条目只在这里改一次。
 *
 * 摘牌判据：**个人验收通过**，不是「代码写完」。验收完就从这个文件里删掉对应条目，
 * 全站标记随之消失，不留残影。
 */

export interface WipEntry {
  /** 功能名，用于徽标 tooltip 与横幅标题 */
  label: string
  /** 还没做完的部分（一句话）。写清楚是为了让使用者别把「没做」当 bug 提 */
  scope: string
  /** 计划摘牌窗口 */
  eta: string
}

/** 施工中的工具，key = toolData 里的工具 id */
export const wipTools: Record<string, WipEntry> = {
  room_layout: {
    label: '机房平面图生成',
    scope:
      '第 6/7 步（设备与线缆、出图校核）未完成：画布交互、属性面板、导出格式仍会变动，暂不建议用于正式出图',
    eta: '待个人验收后摘牌',
  },
}

/** 施工中的页面，key = 路由 name */
export const wipPages: Record<string, WipEntry> = {
  Standards: {
    label: '标准库',
    scope:
      '数据包与本地查询已上屏，检索排序、引用格式与导出模板仍在核对，条目字段可能调整',
    eta: '待个人验收后摘牌',
  },
  StandardDetail: {
    label: '标准详情',
    scope: '字段口径与引用格式随标准库整体调整，可能变动',
    eta: '待个人验收后摘牌',
  },
}

/** 徽标文案，模板与测试共用 */
export const WIP_BADGE_TEXT = '施工中'

export const getWipTool = (id?: string | null): WipEntry | undefined =>
  id ? wipTools[id] : undefined

export const isWipTool = (id?: string | null): boolean => Boolean(getWipTool(id))

export const getWipPage = (routeName?: string | null): WipEntry | undefined =>
  routeName ? wipPages[routeName] : undefined

/** 全部施工中条目，摘牌检查与全站统计用 */
export const listWipEntries = (): WipEntry[] => [
  ...Object.values(wipTools),
  ...Object.values(wipPages),
]
