/**
 * 第 4 步 P4：列头柜归属推导（三级优先）与批量回填。
 */
import { describe, expect, it } from 'vitest'
import {
  bindCabinetsToColumnHeads,
  columnHeadsOf,
  resolveColumnHeadId,
} from '../model/cabinetBinding'
import { createDefaultDoc } from '../model/doc'
import type { ColumnHeadLike } from '../model/cabinetBinding'
import type { CabinetLike } from '../model/cabinetBinding'

function head(id: string, x: number, y = 0, servedRowIds?: string[]): ColumnHeadLike {
  return {
    id,
    label: id.toUpperCase(),
    rect: { x, y, w: 600, h: 1200 },
    props: { mount: 'floor', family: 'column-head', ...(servedRowIds ? { servedRowIds } : {}) },
  }
}

function cabinet(patch: Partial<CabinetLike> = {}): CabinetLike {
  return { id: 'cab-1', rect: { x: 1000, y: 0, w: 600, h: 1200 }, ...patch }
}

describe('列头柜归属推导', () => {
  it('没有列头柜 → 不归属', () => {
    expect(resolveColumnHeadId(cabinet(), [])).toBeUndefined()
  })

  it('手工归属优先，即使 servedRowIds 指向别的列头柜', () => {
    const heads = [head('ch-a', 0, 0, ['row-1']), head('ch-b', 9000)]
    const item = cabinet({ rowId: 'row-1', cabinetProps: { servedByColumnHeadId: 'ch-b' } })
    expect(resolveColumnHeadId(item, heads)).toBe('ch-b')
  })

  it('手工指向已删除的列头柜 → 回落到 servedRowIds', () => {
    const heads = [head('ch-a', 0, 0, ['row-1'])]
    const item = cabinet({ rowId: 'row-1', cabinetProps: { servedByColumnHeadId: 'ch-gone' } })
    expect(resolveColumnHeadId(item, heads)).toBe('ch-a')
  })

  it('servedRowIds 命中机柜所在行带 → 该列头柜（哪怕几何上更远）', () => {
    const heads = [head('ch-near', 0), head('ch-far', 9000, 0, ['row-1'])]
    const item = cabinet({ rowId: 'row-1' })
    expect(resolveColumnHeadId(item, heads)).toBe('ch-far')
  })

  it('前两级都没有 → 几何最近兜底', () => {
    const heads = [head('ch-near', 0), head('ch-far', 9000)]
    expect(resolveColumnHeadId(cabinet({ rowId: 'row-x' }), heads)).toBe('ch-near')
  })

  it('columnHeadsOf 只挑第 3 步的列头柜家族', () => {
    const doc = createDefaultDoc()
    doc.items.push(
      {
        id: 'ch-1',
        kind: 'power',
        rect: { x: 0, y: 0, w: 600, h: 1200 },
        label: 'CH-1',
        locked: true,
        props: { mount: 'floor', family: 'column-head' },
      },
      {
        id: 'rect-1',
        kind: 'power',
        rect: { x: 1000, y: 0, w: 800, h: 600 },
        label: 'P1',
        locked: true,
        props: { mount: 'floor', family: 'rectifier' },
      },
    )
    expect(
      columnHeadsOf(doc.items.filter((item) => 'rect' in item)).map((item) => item.id),
    ).toEqual(['ch-1'])
  })
})

describe('批量回填', () => {
  it('只补没填的机柜，已填的不动，返回改动数量', () => {
    const doc = createDefaultDoc()
    doc.items.push(
      {
        id: 'ch-1',
        kind: 'power',
        rect: { x: 0, y: 0, w: 600, h: 1200 },
        label: 'CH-1',
        locked: true,
        props: { mount: 'floor', family: 'column-head' },
      },
      {
        id: 'cab-new',
        kind: 'cabinet',
        rect: { x: 3000, y: 3000, w: 600, h: 1200 },
        label: 'A-01',
        locked: true,
      },
      {
        id: 'cab-kept',
        kind: 'cabinet',
        rect: { x: 4000, y: 3000, w: 600, h: 1200 },
        label: 'A-02',
        locked: true,
        cabinetProps: { servedByColumnHeadId: 'ch-manual' },
      },
    )
    const changed = bindCabinetsToColumnHeads(doc)
    expect(changed).toBe(1)
    const bound = doc.items.find((item) => item.id === 'cab-new') as {
      cabinetProps?: { servedByColumnHeadId?: string }
    }
    expect(bound.cabinetProps?.servedByColumnHeadId).toBe('ch-1')
    const kept = doc.items.find((item) => item.id === 'cab-kept') as {
      cabinetProps?: { servedByColumnHeadId?: string }
    }
    expect(kept.cabinetProps?.servedByColumnHeadId).toBe('ch-manual')
  })

  it('没有列头柜时不动任何机柜', () => {
    const doc = createDefaultDoc()
    doc.items.push({
      id: 'cab-1',
      kind: 'cabinet',
      rect: { x: 3000, y: 3000, w: 600, h: 1200 },
      label: 'A-01',
      locked: true,
    })
    expect(bindCabinetsToColumnHeads(doc)).toBe(0)
    const item = doc.items.find((entry) => entry.id === 'cab-1') as { cabinetProps?: unknown }
    expect(item.cabinetProps).toBeUndefined()
  })
})
