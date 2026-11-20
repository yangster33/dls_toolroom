/**
 * 拖拽锚点：图元"看得见的中心"。
 *
 * 为什么不是"按下那一刻的指针偏移"：放置新物品的口径是 `centeredRect`（光标 = 中心），
 * 拖动老物品如果保留抓取偏移，同一套吸附参考线就对不上了——光标吸到别人的中线，
 * 图元的边却没对齐；十字光标上的净距读数也从"随手抓的那个点"起算。
 *
 * 改成中心跟手后，两种动作共用一套口径：**光标位置就是图元中心**，
 * 吸附命中的中线是真中心线，十字光标的小十字就是抓取点。
 *
 * 旋转要带 origin：设备绕自身中心转（中心不变），行带绕左上角转（中心要跟着转）。
 */
import type { Point, Rect } from '../types'
import { rotatePoint } from './geom'

/** 图元的视觉中心：绕 `origin` 旋转后，矩形中心落到哪里。 */
export function visualCenter(rect: Rect, angleDeg = 0, origin?: Point): Point {
  const center = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
  if (!origin || Math.abs(angleDeg) < 1e-6) return center
  return rotatePoint(center, origin, angleDeg)
}

/**
 * 尺寸不变，把图元平移到"视觉中心落在 `target`"。
 *
 * `center` 传拖动开始时的锚点，避免每帧重算（旋转图元重算也等价，这里只是省一次三角函数）。
 * 平移不取整：吸附精度由 `target` 决定，再取整会把刚吸到的非整百对齐线推走。
 */
export function rectCenteredAt(rect: Rect, target: Point, center?: Point): Rect {
  const from = center ?? visualCenter(rect)
  return {
    x: rect.x + target.x - from.x,
    y: rect.y + target.y - from.y,
    w: rect.w,
    h: rect.h,
  }
}
