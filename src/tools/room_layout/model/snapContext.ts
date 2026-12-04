/**
 * 画布吸附上下文：把文档/场景里"可以当靶子"的东西收成一份 `SnapContext`。
 *
 * 为什么要单独一个纯函数：以前这段逻辑写在画布里，只遍历 `doc.items`，
 * 于是**自动生成的配套/机柜（只在 scene 里）根本吸不到**——用户看到的就是
 * "已经布放的配套不能对齐"。这里统一以 scene 为准，并补上手工具件（柱/禁布/楼梯）。
 */
import type { LayoutDoc, LayoutScene } from './types'
import type { Point, Rect } from '../types'
import type { SnapContext } from './snap'
import { rowAABB } from './geom'
import { openingsOnLevel, stairsVisibleOn } from './levels'

export interface SnapContextOptions {
  /**
   * 正在拖动的东西：从候选里剔掉。
   *
   * 拖动预览不会回写文档，所以被拖图元的几何在吸附上下文里始终停在**起点**；
   * 中心跟手时光标正好落在它自己的中线上，不剔除就会被自己吸住、拖不动。
   */
  exclude?: ReadonlySet<string>
}

export function buildSnapContext(
  doc: LayoutDoc,
  scene: LayoutScene,
  levelId?: string,
  options?: SnapContextOptions,
): SnapContext {
  const rects: Array<{ rect: Rect; rotation?: number }> = []
  const exclude = options?.exclude

  // 设备（机柜 + 配套）：scene 里既含手工项也含自动项，是主要对齐目标
  for (const item of scene.equipment) {
    if (exclude?.has(item.id)) continue
    rects.push({ rect: item.rect, rotation: item.rotation ?? 0 })
  }
  // 行带：按轴对齐外接矩形，机柜列整体对齐时用得上
  for (const row of scene.rows) {
    if (exclude?.has(row.id)) continue
    rects.push({ rect: rowAABB(row) })
  }
  // 柱/禁布只在文档里（不参与设备派生）
  for (const item of doc.items) {
    if (item.kind !== 'column' && item.kind !== 'keepout') continue
    if (levelId && (item.levelId ?? doc.levels[0]?.id) !== levelId) continue
    if (exclude?.has(item.id)) continue
    rects.push({ rect: item.rect })
  }
  // 楼梯：有楼层归属，按当前层过滤
  const stairs = levelId ? stairsVisibleOn(doc, levelId) : scene.stairs
  for (const stair of stairs) {
    if (exclude?.has(stair.id)) continue
    rects.push({ rect: stair.rect })
  }

  const points: Point[] = (levelId ? openingsOnLevel(doc, levelId) : scene.openings).map(
    (opening) => ({ ...opening.point }),
  )
  const guides = levelId
    ? (doc.guides ?? []).filter((guide) => guide.levelId === levelId)
    : (doc.guides ?? [])

  return {
    outline: scene.outline,
    holes: scene.holes,
    rects,
    points,
    guides,
  }
}
