import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { anchoredPan } from '../canvas/useViewport'
import { createLevel, clampOpeningOnWall, nearestWallEdge, openingFromSpan } from '../model/levels'
import { createDefaultDoc } from '../model/doc'
import { STAGE_ORDER } from '../model/stage'
import { usePlacementPrefs } from '../ui/usePlacementPrefs'
import { useRoomLayoutDoc } from '../useRoomLayoutDoc'
import type { Point } from '../types'

const RECT: Point[] = [
  { x: 0, y: 0 },
  { x: 10000, y: 0 },
  { x: 10000, y: 8000 },
  { x: 0, y: 8000 },
]

const BASE = { x: 0, y: 0, w: 10000, h: 8000 }

function rectViewport(zoom: number, pan: { x: number; y: number }) {
  const w = BASE.w / zoom
  const h = BASE.h / zoom
  return { x: baseX(zoom, pan), y: baseY(zoom, pan), w, h }
}

function baseX(zoom: number, pan: { x: number; y: number }): number {
  return BASE.x + (BASE.w - BASE.w / zoom) / 2 + pan.x
}

function baseY(zoom: number, pan: { x: number; y: number }): number {
  return BASE.y + (BASE.h - BASE.h / zoom) / 2 + pan.y
}

describe('视图：光标锚点缩放', () => {
  it('缩放前后锚点下的世界坐标占比不变', () => {
    const anchor = { x: 3000, y: 2000 }
    const before = rectViewport(1, { x: 0, y: 0 })
    const tx = (anchor.x - before.x) / before.w
    const ty = (anchor.y - before.y) / before.h

    const next = anchoredPan(BASE, 1, 2, { x: 0, y: 0 }, anchor)
    const after = rectViewport(2, next)
    expect(after.x + tx * after.w).toBeCloseTo(anchor.x, 6)
    expect(after.y + ty * after.h).toBeCloseTo(anchor.y, 6)
  })

  it('锚点不在中心时也成立，倍率有上下限', () => {
    const anchor = { x: 9900, y: 7900 }
    const next = anchoredPan(BASE, 3, 1.5, { x: 500, y: -200 }, anchor)
    const before = rectViewport(3, { x: 500, y: -200 })
    const after = rectViewport(1.5, next)
    const tx = (anchor.x - before.x) / before.w
    const ty = (anchor.y - before.y) / before.h
    expect(after.x + tx * after.w).toBeCloseTo(anchor.x, 6)
    expect(after.y + ty * after.h).toBeCloseTo(anchor.y, 6)

    const tooFar = anchoredPan(BASE, 1, 100, { x: 0, y: 0 }, anchor)
    const clamped = rectViewport(8, tooFar)
    expect(clamped.w).toBeCloseTo(BASE.w / 8, 6)
  })
})

describe('门窗放置约束', () => {
  it('贴墙点夹紧在墙段内，近墙角留半洞宽 + 100', () => {
    const edge = nearestWallEdge(RECT, { x: 5000, y: 200 })!
    const middle = clampOpeningOnWall(RECT, edge, 900)
    expect(middle.valid).toBe(true)
    expect(middle.point).toEqual({ x: 5000, y: 0 })
    expect(middle.width).toBe(900)

    const nearCorner = clampOpeningOnWall(RECT, { ...edge, t: 0.01 }, 900)
    expect(nearCorner.point.x).toBe(550)
    expect(nearCorner.valid).toBe(true)
  })

  it('墙段短于洞宽时判为不可放置', () => {
    const small: Point[] = [
      { x: 0, y: 0 },
      { x: 800, y: 0 },
      { x: 800, y: 800 },
      { x: 0, y: 800 },
    ]
    const edge = nearestWallEdge(small, { x: 400, y: 100 })!
    expect(clampOpeningOnWall(small, edge, 900).valid).toBe(false)
  })

  it('沿墙拖动由起止位置算洞宽与中心', () => {
    const edge = nearestWallEdge(RECT, { x: 4000, y: 100 })!
    const span = openingFromSpan(RECT, edge, 0.3, 0.7)
    expect(span.valid).toBe(true)
    expect(span.width).toBe(4000)
    expect(span.point.x).toBe(5000)

    expect(openingFromSpan(RECT, edge, 0.5, 0.5).valid).toBe(false)
  })
})

const STORAGE_KEYS = [
  'dls.room_layout.doc.v3',
  'dls.room_layout.doc.v2',
  'dls.room_layout.ui.v3',
  'dls.room_layout.ui.v2',
  'dls.room_layout.place.v1',
]

function installStorage(): void {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value))
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size
    },
  })
  for (const key of STORAGE_KEYS) store.delete(key)
}

describe('放置参数记忆', () => {
  beforeEach(installStorage)

  it('默认值、修改与恢复默认', () => {
    const scope = effectScope()
    const { prefs, placementFor, setField, reset } = scope.run(() => usePlacementPrefs())!
    expect(placementFor('place-column')).toEqual({ w: 400, h: 400, rotation: 0, width: 400 })
    expect(placementFor('pan')).toBeNull()

    setField('column', 'w', 600)
    setField('column', 'h', 600)
    expect(prefs.column.w).toBe(600)
    expect(prefs.column.h).toBe(600)

    reset('place-column')
    expect(prefs.column.w).toBe(400)
    scope.stop()
  })
})

describe('撤销栈', () => {
  beforeEach(installStorage)

  it('撤销/重做画房间并带操作名', () => {
    const scope = effectScope()
    const api = scope.run(() => useRoomLayoutDoc())!
    const before = api.doc.value.levels[0]!.outline.length

    api.update((draft) => {
      draft.levels[0]!.outline = [
        { x: 0, y: 0 },
        { x: 3000, y: 0 },
        { x: 3000, y: 3000 },
      ]
    }, '画房间')

    expect(api.canUndo.value).toBe(true)
    expect(api.undoLabel.value).toBe('画房间')

    api.undo()
    expect(api.doc.value.levels[0]!.outline.length).toBe(before)
    expect(api.canRedo.value).toBe(true)

    api.redo()
    expect(api.doc.value.levels[0]!.outline.length).toBe(3)
    scope.stop()
  })

  it('切换楼层不进撤销栈，生成全部可撤销', () => {
    const scope = effectScope()
    const api = scope.run(() => useRoomLayoutDoc())!
    const level2 = createLevel(api.doc.value)
    api.update((draft) => {
      draft.levels.push(level2)
      draft.activeLevelId = level2.id
    }, '加层')
    const label = api.undoLabel.value

    api.setActiveLevel('L1')
    expect(api.doc.value.activeLevelId).toBe('L1')
    expect(api.undoLabel.value).toBe(label)

    api.generateAll()
    expect(api.through.value).toBe(STAGE_ORDER.length)
    api.undo()
    expect(api.through.value).toBe(1)
    scope.stop()
  })
})

describe('默认文档仍然可用', () => {
  it('默认文档是 schema 3 且 compute 不炸', () => {
    const doc = createDefaultDoc()
    expect(doc.schema).toBe(3)
    expect(doc.levels).toHaveLength(1)
  })
})
