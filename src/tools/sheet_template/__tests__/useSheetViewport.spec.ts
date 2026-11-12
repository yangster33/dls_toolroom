import { describe, expect, it } from 'vitest'
import { availableWorkbenchHeight } from '../useSheetViewport'

describe('availableWorkbenchHeight', () => {
  it('fills from the document top to the viewport bottom with a gap', () => {
    expect(availableWorkbenchHeight(259, 900, 16, 380)).toBe(625)
    expect(availableWorkbenchHeight(259, 720, 16, 380)).toBe(445)
  })

  it('keeps a minimum height on short viewports', () => {
    expect(availableWorkbenchHeight(500, 600, 16, 380)).toBe(380)
  })

  it('ignores negative or non-finite input', () => {
    expect(availableWorkbenchHeight(Number.NaN, 900)).toBe(380)
    expect(availableWorkbenchHeight(100, Number.NaN)).toBe(380)
  })

  it('rounds fractional sizes', () => {
    expect(availableWorkbenchHeight(100.4, 800.6, 16, 200)).toBe(684)
  })
})
