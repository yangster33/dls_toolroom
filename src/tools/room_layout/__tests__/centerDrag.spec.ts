import { describe, expect, it } from 'vitest'
import { rectCenteredAt, visualCenter } from '../model/centerDrag'

const CABINET = { x: 1000, y: 2000, w: 600, h: 1200 }
const ROW = { x: 1000, y: 2000, w: 3600, h: 600 }

describe('centerDrag · 拖拽锚点 = 图元视觉中心', () => {
  it('不旋转时中心就是矩形中心', () => {
    expect(visualCenter(CABINET)).toEqual({ x: 1300, y: 2600 })
  })

  it('绕自身中心旋转（设备）：中心不变', () => {
    const center = { x: 1300, y: 2600 }
    const rotated = visualCenter(CABINET, 90, center)
    expect(rotated.x).toBeCloseTo(1300, 6)
    expect(rotated.y).toBeCloseTo(2600, 6)
  })

  it('绕左上角旋转（行带 90°）：中心跟着转', () => {
    // 局部中心 (2800, 2300) 绕 (1000, 2000) 转 90° → x = 1000 - 300 = 700，y = 2000 + 1800 = 3800
    const center = visualCenter(ROW, 90, { x: ROW.x, y: ROW.y })
    expect(center.x).toBeCloseTo(700, 6)
    expect(center.y).toBeCloseTo(3800, 6)
  })

  it('rectCenteredAt 把中心落到目标点，尺寸不变', () => {
    const next = rectCenteredAt(CABINET, { x: 5000, y: 3000 })
    expect(next).toEqual({ x: 4700, y: 2400, w: 600, h: 1200 })
    expect(visualCenter(next)).toEqual({ x: 5000, y: 3000 })
  })

  it('rectCenteredAt 平移后，旋转行带的视觉中心同样落在目标点', () => {
    const start = visualCenter(ROW, 90, { x: ROW.x, y: ROW.y })
    const next = rectCenteredAt(ROW, { x: 1000, y: 1000 }, start)
    // 行带绕自己的左上角转，左上角随矩形一起平移
    const center = visualCenter(next, 90, { x: next.x, y: next.y })
    expect(center.x).toBeCloseTo(1000, 6)
    expect(center.y).toBeCloseTo(1000, 6)
  })
})
