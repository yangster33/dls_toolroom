/**
 * 站点级常量与免责声明文案。
 *
 * 文案只在这里定义一次：工具页图签的附注与关于页的「免责声明」一节共用，
 * 避免两处措辞漂移。
 *
 * 日期必须是静态常量：页面会被 scripts/prerender.mjs 预渲染，若用 new Date()，
 * 构建日期会被烘进静态 HTML，客户端水合时文本对不上（Vue 不会改写服务端文本），
 * 页面就会永远显示构建那天。
 */

/** 站点最近更新时间（静态常量，改版时手工更新） */
export const SITE_UPDATED = '2026-11'

/** 图签附注用的短句；与下方长条目同源 */
export const SITE_DISCLAIMER_SHORT =
  '本站生成的所有数据，仅可用于学习、研究、交流使用，禁止用于商业用途。结果须人工复核。'

/** 关于页锚点 */
export const SITE_DISCLAIMER_HREF = '/about#disclaimer'

/** 图签附注里的链接文字 */
export const SITE_DISCLAIMER_LINK_TEXT = '查看完整免责声明'

export interface DisclaimerItem {
  label: string
  text: string
}

/** 关于页的完整条目 */
export const SITE_DISCLAIMER_ITEMS: DisclaimerItem[] = [
  {
    label: '使用范围',
    text: '仅限学习、研究、交流；禁止商业用途、禁止转售、禁止去除署名后二次分发、禁止直接作为工程交付成果。',
  },
  {
    label: '数据与结果',
    text: '坐标、距离与面积、负荷与工程量、图表等结果受输入数据、算法取舍与第三方接口影响，可能存在偏差；对外交付前须人工复核，并与规范原文、现场实测核对。',
  },
  {
    label: '第三方数据',
    text: '高程、气象、地震、海啸等信息来自公开接口，版权与准确性归数据提供方，本站不作保证。',
  },
  {
    label: '责任限制',
    text: '因使用本站结果造成的任何直接或间接损失，本站与作者不承担责任。',
  },
  {
    label: '开源与授权',
    text: '源码以 MIT 许可开放；代码许可不等于数据与结果可用于商业用途。',
  },
]
