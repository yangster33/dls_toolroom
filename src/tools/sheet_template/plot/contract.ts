/**
 * 图纸页契约：出图内核唯一对外的数据形状。
 *
 * 单向：产出方（图框设计器 / 将来的 GIS 出图）生成 SheetPage，消费方只读。
 * 坐标系恒定：纸面 mm、原点纸张左上、y 向下；世界坐标与比例是**可选**字段，
 * 缺省即「纸面直出（1:1）」，因此补齐它们不属于破坏性变更。
 *
 * 设计约束见 `plan/2026-11-23-sheet-page-contract-plan.md` §5。
 */
import { buildSheetLayout } from './layout'
import type { LayoutCell, LayoutLine, LayoutRect, LayoutShape, LayoutText } from './types/layout'
import type { SheetTemplate } from './types/model'

export const SHEET_PAGE_VERSION = 1

/** 图签贴边判定容差，mm */
const TOUCH = 0.01

/** 只拷贝有值的键：保证产物可以直接 `JSON.stringify` 与深比较 */
function compact<T extends object>(value: T): T {
  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) out[key] = entry
  }
  return out as T
}

export interface SheetPage {
  format: 'dls.sheet-page'
  version: 1
  /** 纸面单位恒定 mm */
  unit: 'mm'
  /** 纸面坐标恒定 y 向下 */
  axes: 'y-down'

  paper: LayoutRect
  frame: LayoutRect
  titleBlock: LayoutRect
  /** 保守内容区：与图签不相交，宁可少放也不让内容钻到图签底下 */
  contentArea: LayoutRect
  /** 图框全内区（= frame），供分幅或将来做 L 形内容区时使用 */
  contentBounds: LayoutRect

  entities: {
    lines: LayoutLine[]
    texts: LayoutText[]
    rects: LayoutShape[]
    cells: LayoutCell[]
  }

  provenance: {
    tool: string
    templateId: string
    templateVersion: number
    bakedAt: string
  }

  /** 可选：来源世界坐标。缺省 = 纸面坐标直接出图 */
  world?: {
    unit: 'mm' | 'm'
    axes: 'y-down' | 'y-up'
    crs?: { epsg: number; centralMeridian?: number }
    northAngle?: number
  }

  /** 可选：比例分母（50 表示 1:50），缺省 1 */
  scale?: number
}

/**
 * 保守内容区：只处理「图签贴下边 / 贴上边」两种带状情形。
 *
 * 图签贴左/右边但上下都不贴（占角）时不做缩减——此时内容区仍是整框，
 * 由消费方按图签矩形自行避让；宁可少算也不切出错误的小矩形。
 */
export function contentAreaOf(frame: LayoutRect, titleBlock: LayoutRect): LayoutRect {
  const fallback: LayoutRect = { x: frame.x, y: frame.y, w: frame.w, h: frame.h }
  const frameBottom = frame.y + frame.h
  const titleBottom = titleBlock.y + titleBlock.h

  let area = fallback
  if (titleBottom >= frameBottom - TOUCH && titleBlock.y > frame.y + TOUCH) {
    // 贴下边（GB 默认右下角图签）：扣掉整条底带
    area = { x: frame.x, y: frame.y, w: frame.w, h: titleBlock.y - frame.y }
  } else if (titleBlock.y <= frame.y + TOUCH && titleBottom < frameBottom - TOUCH) {
    // 贴上边：扣掉整条顶带
    area = {
      x: frame.x,
      y: titleBlock.y + titleBlock.h,
      w: frame.w,
      h: frameBottom - (titleBlock.y + titleBlock.h),
    }
  }

  if (!(area.w > 0) || !(area.h > 0)) return fallback
  return area
}

/**
 * 把模板烘焙成一张可直接消费的图纸页。
 *
 * 纯函数：不修改入参，返回普通对象（可 `JSON.stringify`）。
 * `bakedAt` 可注入，便于测试与「同一模板重复烘焙结果稳定」的断言。
 */
export function toSheetPage(
  template: SheetTemplate,
  options?: {
    world?: SheetPage['world']
    scale?: number
    bakedAt?: string
    tool?: string
  },
): SheetPage {
  const layout = buildSheetLayout(template)
  const page: SheetPage = {
    format: 'dls.sheet-page',
    version: SHEET_PAGE_VERSION,
    unit: 'mm',
    axes: 'y-down',
    paper: { ...layout.paper },
    frame: { ...layout.frame },
    titleBlock: { ...layout.titleBlock },
    contentArea: contentAreaOf(layout.frame, layout.titleBlock),
    contentBounds: { ...layout.frame },
    entities: {
      lines: layout.lines.map((line) => compact({ ...line })),
      texts: layout.texts.map((text) => compact({ ...text })),
      rects: layout.shapes.map((shape) => compact({ ...shape })),
      cells: layout.cells.map((cell) => compact({ ...cell })),
    },
    provenance: {
      tool: options?.tool ?? 'sheet_template',
      templateId: template.id,
      templateVersion: template.schemaVersion,
      bakedAt: options?.bakedAt ?? new Date().toISOString(),
    },
  }
  if (options?.world) page.world = { ...options.world }
  if (options?.scale !== undefined) page.scale = options.scale
  return page
}
