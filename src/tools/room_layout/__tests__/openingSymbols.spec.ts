import { describe, expect, it } from 'vitest'
import { hasSwingSymbol, openingSymbol } from '../model/openingSymbols'
import type { OpeningKind } from '../model/types'

const spec = (kind: OpeningKind, over: Partial<Parameters<typeof openingSymbol>[0]> = {}) => ({
  kind,
  width: 1000,
  thickness: 240,
  ...over,
})

describe('门窗符号几何', () => {
  it('单开门：左开时合页在洞口左端，弧从洞口另一端扫到内侧门扇', () => {
    const sym = openingSymbol(spec('door-single', { swing: 'left', side: 'in' }))
    expect(sym.panel).toEqual({ x: -500, y: 0, w: 1000, h: 240 })
    expect(sym.arcs).toHaveLength(1)
    const arc = sym.arcs[0]!.points
    // 起点在合页右侧（洞口另一端）：(-500 + 1000, 0)
    expect(arc[0]!.x).toBeCloseTo(500)
    expect(arc[0]!.y).toBeCloseTo(0)
    // 终点在内侧（y<0，半径 1000）
    expect(arc[arc.length - 1]!.x).toBeCloseTo(-500)
    expect(arc[arc.length - 1]!.y).toBeCloseTo(-1000)
    // 门扇线垂直于墙，朝内
    expect(sym.lines[0]).toEqual({ x1: -500, y1: 0, x2: -500, y2: -1000 })
  })

  it('单开门：右开镜像，外开时弧朝外（y>0）', () => {
    const leftIn = openingSymbol(spec('door-single', { swing: 'left', side: 'in' }))
    const rightOut = openingSymbol(spec('door-single', { swing: 'right', side: 'out' }))
    const rightArc = rightOut.arcs[0]!.points
    expect(rightArc[0]!.x).toBeCloseTo(-500)
    expect(rightArc[rightArc.length - 1]!.y).toBeCloseTo(1000)
    expect(rightOut.lines[0]!.x1).toBeCloseTo(500)
    expect(leftIn.arcs[0]!.points[0]!.x).toBeGreaterThan(0)
  })

  it('双开门：两条弧、两扇各半宽，合页在洞口两端', () => {
    const sym = openingSymbol(spec('door-double'))
    expect(sym.arcs).toHaveLength(2)
    expect(sym.lines).toHaveLength(2)
    const leftArc = sym.arcs[0]!.points
    const rightArc = sym.arcs[1]!.points
    // 左扇半径 500：终点 y = -500
    expect(leftArc[leftArc.length - 1]!.y).toBeCloseTo(-500)
    expect(rightArc[rightArc.length - 1]!.y).toBeCloseTo(-500)
    expect(leftArc[leftArc.length - 1]!.x).toBeCloseTo(-500)
    expect(rightArc[rightArc.length - 1]!.x).toBeCloseTo(500)
  })

  it('平开窗只画弧、不画门扇线', () => {
    const sym = openingSymbol(spec('window-casement'))
    expect(sym.arcs).toHaveLength(1)
    expect(sym.lines).toHaveLength(0)
  })

  it('卷帘门画斜线、无弧；滑动门有滑轨与方向箭头', () => {
    const rolling = openingSymbol(spec('door-rolling'))
    expect(rolling.arcs).toHaveLength(0)
    expect(rolling.lines.length).toBeGreaterThanOrEqual(3)

    const sliding = openingSymbol(spec('door-sliding', { swing: 'right' }))
    expect(sliding.arcs).toHaveLength(0)
    expect(sliding.lines).toHaveLength(2)
    expect(sliding.arrows).toHaveLength(1)
    // 箭头指向开启侧（right → +x）
    const arrow = sliding.arrows[0]!.points
    expect(arrow[0]!.x).toBeCloseTo(500)
  })

  it('推拉窗与固定窗：无弧，固定窗只有一条分隔线', () => {
    const sliding = openingSymbol(spec('window-sliding'))
    expect(sliding.arcs).toHaveLength(0)
    expect(sliding.lines).toHaveLength(2)

    const fixed = openingSymbol(spec('window-fixed'))
    expect(fixed.lines).toHaveLength(1)
    expect(fixed.lines[0]).toEqual({ x1: 0, y1: 0, x2: 0, y2: 240 })
  })

  it('外墙洞只有面板', () => {
    const sym = openingSymbol(spec('feeder-window', { width: 600 }))
    expect(sym.panel).toEqual({ x: -300, y: 0, w: 600, h: 240 })
    expect(sym.lines).toHaveLength(0)
    expect(sym.arcs).toHaveLength(0)
  })

  it('极小洞宽/墙厚有下限，不产生零尺寸', () => {
    const sym = openingSymbol({ kind: 'door-single', width: 10, thickness: 10 })
    expect(sym.panel.w).toBe(100)
    expect(sym.panel.h).toBe(60)
  })

  it('hasSwingSymbol 只对三类开启型为真', () => {
    expect(hasSwingSymbol('door-single')).toBe(true)
    expect(hasSwingSymbol('door-double')).toBe(true)
    expect(hasSwingSymbol('window-casement')).toBe(true)
    expect(hasSwingSymbol('door-rolling')).toBe(false)
    expect(hasSwingSymbol('window-sliding')).toBe(false)
    expect(hasSwingSymbol('feeder-window')).toBe(false)
  })
})
