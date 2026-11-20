import { describe, expect, it } from 'vitest'
import { crosshairRays } from '../model/crosshairRays'
import type { BBox } from '../model/types'

const room: BBox = { minX: 0, minY: 0, maxX: 10000, maxY: 8000, width: 10000, height: 8000 }
const roomRing = (ring: BBox) => [
  { x: ring.minX, y: ring.minY },
  { x: ring.maxX, y: ring.minY },
  { x: ring.maxX, y: ring.maxY },
  { x: ring.minX, y: ring.maxY },
]

function box(minX: number, minY: number, maxX: number, maxY: number): BBox {
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

describe('十字光标射线 · 无遮挡', () => {
  it('没有墙也没有实体时，四条射线延伸到视口边缘', () => {
    const rays = crosshairRays({ x: 500, y: 500 }, room)
    expect(rays).toHaveLength(4)
    expect(rays.every((ray) => !ray.blocked)).toBe(true)
    const right = rays.find((ray) => ray.dir === 'right')!
    expect(right.to).toEqual({ x: 10000, y: 500 })
  })
})

describe('十字光标射线 · 被墙挡住', () => {
  it('停在房间内表面上，不穿墙', () => {
    const rays = crosshairRays({ x: 500, y: 500 }, room, { walls: [roomRing(room)] })
    const right = rays.find((ray) => ray.dir === 'right')!
    const up = rays.find((ray) => ray.dir === 'up')!
    expect(right.to).toEqual({ x: 10000, y: 500 })
    expect(right.blocked).toBe(true)
    expect(up.to).toEqual({ x: 500, y: 0 })
  })
})

describe('十字光标射线 · 自身预览框', () => {
  it('射线从预览框边界出发，不从框内部穿过去', () => {
    const rays = crosshairRays({ x: 1000, y: 1000 }, room, {}, box(900, 900, 1100, 1100))
    const right = rays.find((ray) => ray.dir === 'right')!
    expect(right.from).toEqual({ x: 1100, y: 1000 })
    expect(right.to).toEqual({ x: 10000, y: 1000 })
    expect(rays.find((ray) => ray.dir === 'up')!.from).toEqual({ x: 1000, y: 900 })
  })

  it('预览框顶到遮挡物时该方向不出射线', () => {
    const rays = crosshairRays(
      { x: 1000, y: 1000 },
      room,
      { boxes: [box(1050, 800, 1400, 1200)] },
      box(900, 900, 1100, 1100),
    )
    expect(rays.some((ray) => ray.dir === 'right')).toBe(false)
  })
})

describe('十字光标射线 · 墙体双轮廓', () => {
  it('从室外看停在外墙面，不穿过墙带', () => {
    const outer = box(-240, -240, 10240, 8240)
    const rays = crosshairRays({ x: -1000, y: 4000 }, room, {
      walls: [roomRing(outer), roomRing(room)],
    })
    const right = rays.find((ray) => ray.dir === 'right')!
    expect(right.to).toEqual({ x: -240, y: 4000 })
  })
})

describe('十字光标射线 · 被实体挡住', () => {
  it('右侧有设备时停在设备左边，其它方向仍到墙', () => {
    const rays = crosshairRays({ x: 1000, y: 1000 }, room, {
      walls: [roomRing(room)],
      boxes: [box(1400, 800, 2000, 1200)],
    })
    const right = rays.find((ray) => ray.dir === 'right')!
    expect(right.to).toEqual({ x: 1400, y: 1000 })
    expect(right.blocked).toBe(true)
    expect(rays.find((ray) => ray.dir === 'left')!.to).toEqual({ x: 0, y: 1000 })
  })

  it('不在射线高度上的实体不挡', () => {
    const rays = crosshairRays({ x: 1000, y: 1000 }, room, { boxes: [box(1400, 2000, 2000, 2400)] })
    expect(rays.find((ray) => ray.dir === 'right')!.to).toEqual({ x: 10000, y: 1000 })
  })

  it('取最近的遮挡物', () => {
    const rays = crosshairRays({ x: 1000, y: 1000 }, room, {
      boxes: [box(1800, 900, 2400, 1100), box(1400, 900, 1600, 1100)],
    })
    expect(rays.find((ray) => ray.dir === 'right')!.to).toEqual({ x: 1400, y: 1000 })
  })

  it('起点落在实体里时该方向不画（被包住）', () => {
    const rays = crosshairRays({ x: 1000, y: 1000 }, room, {
      walls: [roomRing(room)],
      boxes: [box(900, 900, 1100, 1100)],
    })
    expect(rays).toEqual([])
  })
})
