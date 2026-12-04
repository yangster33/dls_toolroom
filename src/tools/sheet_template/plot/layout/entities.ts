/**
 * 布局实体的公共工厂：四边框线与单元格文字。
 *
 * 边框顺序固定为 top → right → bottom → left，语义 ID 由 `idPrefix` 派生，
 * 保证 SVG 渲染顺序、DXF 实体顺序与视图开关分组一致。
 */
import type { LayoutLine, LayoutRect } from '../types/layout'

export interface BorderSpec {
  width: number
  color: string
  name: string
  standard?: string
  group: string
  layer: string
  idPrefix: string
}

export function rectBorderLines(rect: LayoutRect, spec: BorderSpec): LayoutLine[] {
  const base = {
    width: spec.width,
    color: spec.color,
    name: spec.name,
    standard: spec.standard,
    group: spec.group,
    layer: spec.layer,
  }
  return [
    {
      ...base,
      x1: rect.x,
      y1: rect.y,
      x2: rect.x + rect.w,
      y2: rect.y,
      semanticId: `${spec.idPrefix}.top`,
    },
    {
      ...base,
      x1: rect.x + rect.w,
      y1: rect.y,
      x2: rect.x + rect.w,
      y2: rect.y + rect.h,
      semanticId: `${spec.idPrefix}.right`,
    },
    {
      ...base,
      x1: rect.x + rect.w,
      y1: rect.y + rect.h,
      x2: rect.x,
      y2: rect.y + rect.h,
      semanticId: `${spec.idPrefix}.bottom`,
    },
    {
      ...base,
      x1: rect.x,
      y1: rect.y + rect.h,
      x2: rect.x,
      y2: rect.y,
      semanticId: `${spec.idPrefix}.left`,
    },
  ]
}
