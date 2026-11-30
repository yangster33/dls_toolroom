/**
 * 阶段顺序守卫（2026-11-23 · 第 4 步 P0）。
 *
 * 背景：第 3 步把「配套」提到机柜之前后，`compute()` 的构建顺序变了，但 `STAGE_ORDER` 仍是旧序，
 * 导致「生成本步」的下一步标签与 `through` 合并语义错位。这里用源码扫描把两边钉在一起：
 * 只改一边就红，不靠人肉 review。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import {
  LEGACY_STAGE_ORDER_V2,
  STAGE_ORDER,
  generatedThrough,
  migrateThroughFromV2,
  stageAtThrough,
  stageIndex,
} from '../model/stage'
import { NEXT_STAGE } from '../page/labels'
import { useRoomLayoutDoc } from '../useRoomLayoutDoc'
import type { StageKey } from '../model/types'

const ROOT = path.join(process.cwd(), 'src', 'tools', 'room_layout')

function guardOrder(): StageKey[] {
  const source = readFileSync(path.join(ROOT, 'engine', 'compute.ts'), 'utf8')
  const pattern = /guard(?:<[^>]*>)?\(\s*'([a-z-]+)'/g
  const seen: StageKey[] = []
  for (const match of source.matchAll(pattern)) {
    const key = match[1] as StageKey
    if (!STAGE_ORDER.includes(key) || seen.includes(key)) continue
    seen.push(key)
  }
  return seen
}

describe('阶段顺序 · 与 compute() 同源', () => {
  it('STAGE_ORDER 等于 compute() 里 guard(...) 的首次出现顺序', () => {
    expect(guardOrder()).toEqual(STAGE_ORDER)
  })

  it('配套在机柜之前（第 3 步的倒置必须反映在顺序里）', () => {
    expect(stageIndex('support')).toBeLessThan(stageIndex('rows'))
    expect(stageIndex('rows')).toBeLessThan(stageIndex('cabinets'))
  })

  it('through 与阶段换算互逆，越界取端点', () => {
    for (const stage of STAGE_ORDER) {
      expect(stageAtThrough(generatedThrough(stage))).toBe(stage)
    }
    expect(stageAtThrough(0)).toBeNull()
    expect(stageAtThrough(-3)).toBeNull()
    expect(stageAtThrough(99)).toBe(STAGE_ORDER[STAGE_ORDER.length - 1])
  })
})

describe('阶段顺序 · 下一步', () => {
  it('除最后一个阶段外，下一步都是存在的、且严格前进', () => {
    for (const stage of STAGE_ORDER.slice(0, -1)) {
      const next = NEXT_STAGE[stage]
      expect(next).toBeDefined()
      expect(stageIndex(next!.stage)).toBeGreaterThan(stageIndex(stage))
    }
  })

  it('最后一个阶段指向自己（重新校核）', () => {
    const last = STAGE_ORDER[STAGE_ORDER.length - 1]!
    expect(NEXT_STAGE[last]?.stage).toBe(last)
  })

  it('下一步文案不出现「机柜列」这类步骤轨上不存在的阶段名', () => {
    for (const [stage, next] of Object.entries(NEXT_STAGE)) {
      expect(`${stage} ${next?.label}`).not.toContain('机柜列')
    }
  })

  it('第 3 步（配套）之后是机柜，不是走线架', () => {
    expect(NEXT_STAGE.support?.stage).toBe('cabinets')
    expect(NEXT_STAGE.support?.label).toBe('生成机柜')
  })
})

describe('ui.v2 → ui.v3 迁移', () => {
  it('旧 through 数字按「不丢已生成内容」重算', () => {
    expect(migrateThroughFromV2(1)).toBe(1)
    expect(migrateThroughFromV2(2)).toBe(3)
    expect(migrateThroughFromV2(3)).toBe(4)
    expect(migrateThroughFromV2(4)).toBe(4)
    expect(migrateThroughFromV2(5)).toBe(5)
    expect(migrateThroughFromV2(6)).toBe(6)
  })

  it('越界与脏值一律回落 1', () => {
    expect(migrateThroughFromV2(0)).toBe(1)
    expect(migrateThroughFromV2(-5)).toBe(1)
    expect(migrateThroughFromV2(99)).toBe(6)
    expect(migrateThroughFromV2(Number.NaN)).toBe(1)
    expect(migrateThroughFromV2('3')).toBe(1)
    expect(migrateThroughFromV2(undefined)).toBe(1)
    expect(migrateThroughFromV2(null)).toBe(1)
  })

  it('旧序数组只用于迁移，且与新序是同一组阶段', () => {
    expect([...LEGACY_STAGE_ORDER_V2].sort()).toEqual([...STAGE_ORDER].sort())
  })
})

const UI_V3 = 'dls.room_layout.ui.v3'
const UI_V2 = 'dls.room_layout.ui.v2'

function installStorage(seed: Array<[string, string]> = []): Map<string, string> {
  const store = new Map<string, string>(seed)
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
  return store
}

function withDoc(): { through: number; generateTo: (stage: StageKey) => void; stop: () => void } {
  const scope = effectScope()
  const api = scope.run(() => useRoomLayoutDoc())!
  return {
    get through() {
      return api.through.value
    },
    generateTo: (stage) => api.generateTo(stage),
    stop: () => scope.stop(),
  }
}

describe('UI 状态持久化', () => {
  let store: Map<string, string>
  beforeEach(() => {
    store = installStorage()
  })

  it('v3 存阶段名，改顺序不改含义', () => {
    store.set(UI_V3, JSON.stringify({ mode: 'manual', throughStage: 'cabinets' }))
    const doc = withDoc()
    expect(doc.through).toBe(generatedThrough('cabinets'))
    doc.generateTo('trays')
    expect(JSON.parse(store.get(UI_V3)!)).toEqual({
      mode: 'manual',
      throughStage: 'trays',
      noCabinets: false,
      skipTrayRows: [],
      trayMultiLayer: false,
    })
    doc.stop()
  })

  it('v3 里的未知阶段回落「只生成房间」，不抛错', () => {
    store.set(UI_V3, JSON.stringify({ mode: 'manual', throughStage: 'nope' }))
    const doc = withDoc()
    expect(doc.through).toBe(1)
    doc.stop()
  })

  it('读到 v2 数字会迁移并立刻改存 v3', () => {
    store.set(UI_V2, JSON.stringify({ mode: 'manual', through: 4 }))
    const doc = withDoc()
    expect(doc.through).toBe(4)
    expect(JSON.parse(store.get(UI_V3)!)).toEqual({
      mode: 'manual',
      throughStage: 'cabinets',
      noCabinets: false,
      skipTrayRows: [],
      trayMultiLayer: false,
    })
    doc.stop()
  })

  it('v2 的旧值 2（房间+行带）迁移后不丢行带', () => {
    store.set(UI_V2, JSON.stringify({ mode: 'manual', through: 2 }))
    const doc = withDoc()
    expect(doc.through).toBe(3)
    expect(stageAtThrough(doc.through)).toBe('rows')
    doc.stop()
  })

  it('坏 JSON 回落默认值，且不写坏 v3', () => {
    store.set(UI_V2, '{not json')
    const doc = withDoc()
    expect(doc.through).toBe(1)
    doc.stop()
  })

  it('v3 优先于 v2（迁移过一次后不再回看旧键）', () => {
    store.set(UI_V2, JSON.stringify({ mode: 'manual', through: 6 }))
    store.set(UI_V3, JSON.stringify({ mode: 'manual', throughStage: 'support' }))
    const doc = withDoc()
    expect(doc.through).toBe(2)
    doc.stop()
  })
})
