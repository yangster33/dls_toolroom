/**
 * 第 4 步 P1：机柜属性与行带排深的读时默认值。
 *
 * 口径：
 * - 文档只存用户真的改过的字段，缺的读时补默认（不写回文档）；
 * - 行带排深可逐行带覆盖全局柜深，槽位与自动机柜必须同深；
 * - 机柜专属属性只出现在 `kind === 'cabinet'` 上，越界值夹回合法区间。
 */
import { describe, expect, it } from 'vitest'
import { compute } from '../engine/compute'
import { createDefaultDoc, normalizeDoc } from '../model/doc'
import {
  CABINET_DEFAULT_U,
  CABINET_FACING_ANGLE,
  cabinetSpecOf,
  rowDepthOf,
} from '../model/cabinetSpec'
import type { EquipmentItem, LayoutDoc, RowItem } from '../model/types'

function docWithRow(
  patch: Partial<RowItem> = {},
  goals: Partial<LayoutDoc['goals']> = {},
): { doc: LayoutDoc; rowId: string } {
  const doc = createDefaultDoc()
  const row: RowItem = {
    id: 'man-row-depth',
    kind: 'row',
    axis: 'x',
    x: 3000,
    y: 3000,
    length: 2400,
    label: 'R',
    locked: true,
    ...patch,
  }
  doc.items.push(row)
  Object.assign(doc.goals, goals)
  return { doc, rowId: row.id }
}

function cabinetItem(patch: Partial<EquipmentItem> = {}): EquipmentItem {
  return {
    id: 'man-cab-depth',
    kind: 'cabinet',
    rect: { x: 1000, y: 1000, w: 600, h: 1200 },
    label: 'C1',
    locked: true,
    ...patch,
  }
}

describe('行带排深', () => {
  it('不填排深时回落全局柜深，槽位同深', () => {
    const { doc, rowId } = docWithRow()
    const scene = compute(doc)
    const row = scene.rows.find((item) => item.id === rowId)!
    expect(row.depth).toBe(doc.rules.cabinetD)
    expect(row.slots).toHaveLength(4)
    expect(row.slots.every((slot) => slot.rect.h === doc.rules.cabinetD)).toBe(true)
  })

  it('逐行带覆盖排深：槽位跟着变，柜宽与槽位数不变', () => {
    const { doc, rowId } = docWithRow({ depth: 1500 })
    const scene = compute(doc)
    const row = scene.rows.find((item) => item.id === rowId)!
    expect(row.depth).toBe(1500)
    expect(row.slots).toHaveLength(4)
    expect(row.slots.every((slot) => slot.rect.h === 1500)).toBe(true)
    expect(row.slots.every((slot) => slot.rect.w === doc.rules.cabinetW)).toBe(true)
  })

  it('自动机柜填满行带排深，不是全局柜深', () => {
    const { doc, rowId } = docWithRow({ depth: 1500 }, { cabinetCount: 8, reservedRatio: 0 })
    const scene = compute(doc)
    const cabinets = scene.equipment.filter(
      (item) => item.kind === 'cabinet' && item.rowId === rowId,
    )
    expect(cabinets.length).toBeGreaterThan(0)
    expect(cabinets.every((item) => item.rect.h === 1500)).toBe(true)
    expect(cabinets.every((item) => item.rect.w === doc.rules.cabinetW)).toBe(true)
  })

  it('归一化丢弃非法排深（<100 或非数字），合法值取整保留', () => {
    const doc = createDefaultDoc()
    doc.items.push(
      { ...(docWithRow().doc.items[0] as RowItem), id: 'row-bad', depth: 0 },
      { ...(docWithRow().doc.items[0] as RowItem), id: 'row-bad2', depth: Number.NaN },
      { ...(docWithRow().doc.items[0] as RowItem), id: 'row-good', depth: 1600 },
    )
    const normalized = normalizeDoc(doc)
    const bad = normalized.items.find((item) => item.id === 'row-bad') as RowItem
    const bad2 = normalized.items.find((item) => item.id === 'row-bad2') as RowItem
    const good = normalized.items.find((item) => item.id === 'row-good') as RowItem
    expect(bad).not.toHaveProperty('depth')
    expect(bad2).not.toHaveProperty('depth')
    expect(good.depth).toBe(1600)
  })
})

describe('机柜属性', () => {
  it('cabinetSpecOf 补默认、按朝向推导角度、角度可覆盖', () => {
    expect(cabinetSpecOf({})).toEqual({
      cabinetType: 'server',
      uHeight: CABINET_DEFAULT_U,
      facing: 's',
      facingAngle: CABINET_FACING_ANGLE.s,
    })
    expect(cabinetSpecOf({ cabinetProps: { facing: 'e' } }).facingAngle).toBe(90)
    expect(cabinetSpecOf({ cabinetProps: { facing: 'n', facingAngle: 350 } }).facingAngle).toBe(350)
    expect(cabinetSpecOf({ cabinetProps: { facingAngle: -10 } }).facingAngle).toBe(350)
    expect(cabinetSpecOf({ cabinetProps: { uHeight: 999 } }).uHeight).toBe(60)
    expect(
      cabinetSpecOf({ cabinetProps: { cabinetType: 'odf', servedByColumnHeadId: 'p-1' } })
        .servedByColumnHeadId,
    ).toBe('p-1')
  })

  it('归一化只写用户填过的字段，越界夹取，非机柜上的机柜属性被丢弃', () => {
    const doc = createDefaultDoc()
    doc.items.push(
      cabinetItem({ cabinetProps: { uHeight: 999, facing: 'x' as never } }),
      cabinetItem({ id: 'man-pow', kind: 'power', cabinetProps: { uHeight: 20 } }),
    )
    const normalized = normalizeDoc(doc)
    const cabinet = normalized.items.find((item) => item.id === 'man-cab-depth') as EquipmentItem
    const power = normalized.items.find((item) => item.id === 'man-pow') as EquipmentItem
    expect(cabinet.cabinetProps).toEqual({ uHeight: 60, facing: 's' })
    expect(power).not.toHaveProperty('cabinetProps')
  })

  it('没填机柜属性时不写进文档，也不影响 scene', () => {
    const doc = createDefaultDoc()
    doc.items.push(cabinetItem())
    const normalized = normalizeDoc(doc)
    const cabinet = normalized.items.find((item) => item.id === 'man-cab-depth') as EquipmentItem
    expect(cabinet).not.toHaveProperty('cabinetProps')
    const scene = compute(normalized)
    const sceneCabinet = scene.equipment.find((item) => item.id === 'man-cab-depth')!
    expect(sceneCabinet.cabinetProps).toBeUndefined()
  })

  it('机柜属性会带进 scene，供第 4 步属性面板与校核读取', () => {
    const doc = createDefaultDoc()
    doc.items.push(
      cabinetItem({
        cabinetProps: {
          cabinetType: 'network',
          uHeight: 47,
          facing: 'n',
          servedByColumnHeadId: 'p-1',
        },
      }),
    )
    const scene = compute(normalizeDoc(doc))
    const sceneCabinet = scene.equipment.find((item) => item.id === 'man-cab-depth')!
    expect(sceneCabinet.cabinetProps).toEqual({
      cabinetType: 'network',
      uHeight: 47,
      facing: 'n',
      servedByColumnHeadId: 'p-1',
    })
  })
})

describe('rowDepthOf', () => {
  it('缺省、合法、过小三种输入', () => {
    expect(rowDepthOf({}, 1200)).toBe(1200)
    expect(rowDepthOf({ depth: 1500 }, 1200)).toBe(1500)
    expect(rowDepthOf({ depth: 50 }, 1200)).toBe(1200)
    expect(rowDepthOf({ depth: 1500.6 }, 1200)).toBe(1501)
  })
})
