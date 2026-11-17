import { describe, expect, it } from 'vitest'
import {
  decodeSelection,
  encodeEdge,
  encodeVertex,
  isPartSelection,
  isPartSelectionInRange,
} from '../model/selection'

describe('构件选择编码', () => {
  it('边/顶点往返一致', () => {
    expect(decodeSelection(encodeEdge(2))).toEqual({ kind: 'edge', index: 2 })
    expect(decodeSelection(encodeVertex(0))).toEqual({ kind: 'vertex', index: 0 })
  })

  it('普通元素 id 不被误判', () => {
    expect(decodeSelection('cab-12')).toBeNull()
    expect(decodeSelection('guide-3')).toBeNull()
    expect(decodeSelection(null)).toBeNull()
    expect(isPartSelection('row-1')).toBe(false)
    expect(isPartSelection(encodeEdge(1))).toBe(true)
  })

  it('非法序号返回 null', () => {
    expect(decodeSelection('#edge:abc')).toBeNull()
    expect(decodeSelection('#vertex:-3')).toBeNull()
    expect(decodeSelection('#edge:')).toBeNull()
  })

  it('负数与小数被规范化', () => {
    expect(encodeEdge(-2)).toBe('#edge:0')
    expect(encodeVertex(1.8)).toBe('#vertex:1')
  })

  it('范围校验：顶点数不足或序号越界时失效', () => {
    expect(isPartSelectionInRange(encodeEdge(2), 4)).toBe(true)
    expect(isPartSelectionInRange(encodeEdge(4), 4)).toBe(false)
    expect(isPartSelectionInRange(encodeVertex(1), 2)).toBe(false)
    expect(isPartSelectionInRange('cab-1', 4)).toBe(false)
  })
})
