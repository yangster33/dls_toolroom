import { describe, expect, it } from 'vitest'
import {
  createScreenSpace,
  dashScreen,
  FALLBACK_SCREEN_SCALE,
  MIN_SCREEN_SCALE,
  screenScaleOf,
} from '../canvas/screenScale'

describe('屏幕尺度层', () => {
  it('dash() 与缩放无关：任意 scale 下输出同一屏幕常量', () => {
    const zooms = [0.05, 0.4, 1, 3, 40]
    const patterns = zooms.map((scale) => createScreenSpace(scale).dash(8, 5))
    expect(new Set(patterns).size).toBe(1)
    expect(patterns[0]).toBe('8 5')
  })

  it('画布未测量时走兜底倍数，不会把虚线炸成整条实线', () => {
    const { scale, canvasMeasured } = screenScaleOf(24000, 0)
    expect(canvasMeasured).toBe(false)
    expect(scale).toBe(FALLBACK_SCREEN_SCALE)
    expect(createScreenSpace(scale).dash(8, 5)).toBe('8 5')
  })

  it('scale = 世界单位 / 屏幕像素，并夹到下限', () => {
    expect(screenScaleOf(12000, 600).scale).toBeCloseTo(20)
    expect(screenScaleOf(1, 100000).scale).toBe(MIN_SCREEN_SCALE)
  })

  it('px() 把屏幕像素换算成世界单位', () => {
    const space = createScreenSpace(20)
    expect(space.px(8)).toBe(160)
    expect(space.hit(12)).toBe(240)
  })

  it('非法输入不产生 NaN 或负虚线', () => {
    expect(dashScreen(Number.NaN, -3)).toBe('1 0')
    const space = createScreenSpace(Number.NaN)
    expect(Number.isFinite(space.scale)).toBe(true)
    expect(space.dash(8, 5)).toBe('8 5')
  })
})
