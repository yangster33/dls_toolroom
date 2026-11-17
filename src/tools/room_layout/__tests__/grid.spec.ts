import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SNAP_GRID,
  normalizeSnapGrid,
  pickRenderFactor,
  renderGridStep,
  SNAP_GRID_PRESETS,
  TARGET_GRID_PX,
} from '../model/grid'

describe('渲染网格倍数', () => {
  it('默认 100 mm 在 0.02 世界单位/像素（约 25 px 间距）下用 5 倍', () => {
    // 12000 mm 的房间显示在 600 px 画布上 → scale = 20 mm/px
    expect(pickRenderFactor(100, 20)).toBe(5)
    expect(renderGridStep(100, 20)).toBe(500)
  })

  it('600 地板砖在同样的缩放下用 1 倍，屏幕间距 30 px', () => {
    expect(pickRenderFactor(600, 20)).toBe(1)
    const step = renderGridStep(600, 20)
    expect(step).toBe(600)
    expect(step / 20).toBeCloseTo(30)
  })

  it('吸附步长不随缩放改变，只有渲染倍数变', () => {
    const zooms = [1, 5, 20, 80]
    const steps = zooms.map((scale) => renderGridStep(100, scale))
    expect(new Set(steps).size).toBeGreaterThan(1)
    // 每个渲染步长始终是吸附步长的整数倍，吸附语义不变
    for (const step of steps) expect(step % 100).toBe(0)
  })

  it('极小/极大缩放下仍然返回候选倍数之一', () => {
    for (const scale of [0.01, 0.5, 1, 10, 100, 1000]) {
      expect([1, 2, 5, 10]).toContain(pickRenderFactor(DEFAULT_SNAP_GRID, scale))
    }
  })

  it('目标屏幕间距不因网格档位改变而失控', () => {
    for (const grid of SNAP_GRID_PRESETS) {
      const step = renderGridStep(grid, 20)
      const screen = step / 20
      // 下限：步长再细也不能细于 snapGrid 本身；上限：粗档位最多到 ~2 个目标间距
      const coarsest = grid / 20
      expect(screen).toBeGreaterThanOrEqual(Math.min(TARGET_GRID_PX * 0.4, coarsest))
      expect(screen).toBeLessThanOrEqual(Math.max(TARGET_GRID_PX * 2.5, coarsest))
    }
  })

  it('非法输入回落到默认步长', () => {
    expect(renderGridStep(Number.NaN, 20)).toBe(renderGridStep(DEFAULT_SNAP_GRID, 20))
    expect(pickRenderFactor(100, Number.NaN)).toBeGreaterThan(0)
  })
})

describe('吸附步长归一化', () => {
  it('夹到 10–5000 mm 并取整', () => {
    expect(normalizeSnapGrid(0)).toBe(10)
    expect(normalizeSnapGrid(999999)).toBe(5000)
    expect(normalizeSnapGrid(123.6)).toBe(124)
  })

  it('非法值回到默认 100', () => {
    expect(normalizeSnapGrid(undefined)).toBe(DEFAULT_SNAP_GRID)
    expect(normalizeSnapGrid('abc')).toBe(DEFAULT_SNAP_GRID)
  })
})
