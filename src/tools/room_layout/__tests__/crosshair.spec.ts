import { describe, expect, it } from 'vitest'
import { rulerArrow, rulersAt } from '../model/crosshair'

describe('十字光标 · 四向测距', () => {
  it('每个方向取最近的一条参考线', () => {
    const marks = rulersAt(
      { x: 1000, y: 1000 },
      {
        x: [{ value: 400 }, { value: 900 }, { value: 1200 }],
        y: [{ value: 500 }, { value: 1500 }],
      },
    )
    expect(marks.map((mark) => [mark.dir, mark.gap])).toEqual([
      ['left', 100],
      ['right', 200],
      ['up', 500],
      ['down', 500],
    ])
    expect(marks[0]!.from).toEqual({ x: 900, y: 1000 })
    expect(marks[2]!.from).toEqual({ x: 1000, y: 500 })
  })

  it('与光标重合的线不算方向距离', () => {
    const marks = rulersAt({ x: 1000, y: 1000 }, { x: [{ value: 1000 }], y: [] })
    expect(marks).toEqual([])
  })

  it('没有参考线时返回空（不画测距）', () => {
    expect(rulersAt({ x: 0, y: 0 }, { x: [], y: [] })).toEqual([])
  })

  it('方向箭头与方向一致', () => {
    expect(rulerArrow('left')).toBe('←')
    expect(rulerArrow('right')).toBe('→')
    expect(rulerArrow('up')).toBe('↑')
    expect(rulerArrow('down')).toBe('↓')
  })
})
