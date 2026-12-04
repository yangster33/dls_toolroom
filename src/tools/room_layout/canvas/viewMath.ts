/**
 * 视图基准：把"内容包围盒"变成 SVG viewBox 的基准矩形。
 *
 * 两条约束（对应 plan §2）：
 * 1. 基准只在显式时机重算（首次挂载 / 切楼层 / 点"适应" / 换文档），
 *    改墙厚、拖顶点、加图元都不动视图，否则画布会随几何变更整体重排；
 * 2. 容器宽高比变化时只调整覆盖范围，**保持内容中心不动**，不重置缩放与平移，
 *    避免侧栏折叠、窗口 resize 造成"预览窗自己跳"。
 *
 * 纯函数，便于单测。
 */
import type { BBox } from '../model/types'

export interface ViewBoxRect {
  x: number
  y: number
  w: number
  h: number
}

export interface ContentBoxOptions {
  /** 内容外扩比例（默认 8%） */
  marginRatio?: number
  /** 外扩下限（世界单位，默认 600） */
  minMargin?: number
  /** 内容下限尺寸（世界单位，默认 2000） */
  minSize?: number
}

const DEFAULT_MARGIN_RATIO = 0.12
const DEFAULT_MIN_MARGIN = 800
const DEFAULT_MIN_SIZE = 2000

/** 内容包围盒 → 带边距的基准矩形（不做宽高比校正）。 */
export function contentBoxOf(bbox: BBox, options: ContentBoxOptions = {}): ViewBoxRect {
  const marginRatio = options.marginRatio ?? DEFAULT_MARGIN_RATIO
  const minMargin = options.minMargin ?? DEFAULT_MIN_MARGIN
  const minSize = options.minSize ?? DEFAULT_MIN_SIZE

  const width = Math.max(minSize, Number.isFinite(bbox.width) ? bbox.width : 0)
  const height = Math.max(minSize, Number.isFinite(bbox.height) ? bbox.height : 0)
  const margin = Math.max(minMargin, Math.min(width, height) * marginRatio)
  const centerX = (Number.isFinite(bbox.width) && bbox.width > 0 ? bbox.minX : 0) + width / 2
  const centerY = (Number.isFinite(bbox.height) && bbox.height > 0 ? bbox.minY : 0) + height / 2

  return {
    x: centerX - width / 2 - margin,
    y: centerY - height / 2 - margin,
    w: width + margin * 2,
    h: height + margin * 2,
  }
}

/** 按容器宽高比扩展基准矩形（只扩不缩，中心不动）。`aspect` 无效时原样返回。 */
export function withAspect(content: ViewBoxRect, aspect: number | null | undefined): ViewBoxRect {
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0) return { ...content }
  const width = Math.max(1, content.w)
  const height = Math.max(1, content.h)
  const centerX = content.x + width / 2
  const centerY = content.y + height / 2
  let nextW = width
  let nextH = height
  if (width / height < aspect) nextW = height * aspect
  else nextH = width / aspect
  return {
    x: centerX - nextW / 2,
    y: centerY - nextH / 2,
    w: nextW,
    h: nextH,
  }
}

/** 内容是否越出当前视图（用于状态栏"适应"提示）。 */
export function contentOverflows(bbox: BBox, view: ViewBoxRect, tolerance = 1): boolean {
  if (!Number.isFinite(bbox.minX) || !Number.isFinite(bbox.maxX)) return false
  return (
    bbox.minX < view.x - tolerance ||
    bbox.maxX > view.x + view.w + tolerance ||
    bbox.minY < view.y - tolerance ||
    bbox.maxY > view.y + view.h + tolerance
  )
}
