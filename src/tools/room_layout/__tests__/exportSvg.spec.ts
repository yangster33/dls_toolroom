/**
 * 导出回归：批次 5 会把「画布渲染」与「SVG 导出」的样式/指标收敛成一份，
 * 这里先锁住三件事：
 * - 导出图层顺序与标题区稳定（结构快照）；
 * - 每种设备都从画布同源的调色板取色，不再落灰色兜底；
 * - `compute` 与 `mergeScenes` 的指标口径一致（手动/自动两种组装方式）。
 */
import { describe, expect, it } from 'vitest'
import { createDefaultDoc } from '../model/doc'
import { compute } from '../engine/compute'
import { mergeScenes } from '../engine/view'
import { STAGE_ORDER } from '../model/stage'
import { sceneToSvg } from '../export'
import { equipmentFill } from '../ui/equipmentColors'
import type { EquipmentItem, LayoutDoc } from '../model/types'
import type { EquipmentKind } from '../types'

const FALLBACK_FILL = '#e5e7eb'

function manual(
  kind: EquipmentItem['kind'],
  index: number,
  extra: Partial<EquipmentItem> = {},
): EquipmentItem {
  return {
    id: `man-${kind}-${index}`,
    kind,
    rect: { x: 500 + index * 1200, y: 500, w: 800, h: 600 },
    label: `${kind}-${index}`,
    rotation: 0,
    locked: true,
    ...(kind === 'cabinet' ? {} : { props: { mount: 'floor' } }),
    ...extra,
  }
}

function docWithEquipment(): LayoutDoc {
  const doc = createDefaultDoc()
  const kinds: Array<EquipmentItem['kind']> = [
    'cabinet',
    'power',
    'battery',
    'ac',
    'ac-outdoor',
    'generator',
    'ground-bar',
  ]
  doc.items = kinds.map((kind, index) => manual(kind, index))
  return doc
}

describe('SVG 导出 · 结构', () => {
  it('图层顺序固定，且同一文档两次导出逐字节一致', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const svg = sceneToSvg(scene, doc)

    const layers = [...svg.matchAll(/<g id="layer-([^"]+)"/g)].map((match) => match[1])
    expect(layers).toMatchSnapshot('exported layer order')
    expect(sceneToSvg(scene, doc)).toBe(svg)
  })

  it('标题区带项目名、规模数字与免责声明', () => {
    const doc = createDefaultDoc()
    doc.name = '大龙山 1F 机房'
    const svg = sceneToSvg(compute(doc), doc)
    expect(svg).toContain('大龙山 1F 机房')
    expect(svg).toContain('方案示意，需工程师复核')
  })
})

describe('SVG 导出 · 设备填色', () => {
  it('每种设备的画布填色都不落兜底灰，且彼此可区分', () => {
    const kinds: EquipmentKind[] = [
      'cabinet',
      'power',
      'battery',
      'ac',
      'ac-outdoor',
      'generator',
      'ground-bar',
    ]
    const fills = kinds.map((kind) => equipmentFill(kind))
    expect(fills).not.toContain(FALLBACK_FILL)
    expect(new Set(fills).size).toBe(kinds.length)
  })

  it('导出使用画布同源填色：新补的室外机/油机/接地排不再是灰块', () => {
    const doc = docWithEquipment()
    const svg = sceneToSvg(compute(doc), doc)

    for (const kind of ['ac-outdoor', 'generator', 'ground-bar'] as const) {
      expect(svg).toContain(`fill="${equipmentFill(kind)}"`)
    }
    // 电源按家族细分：整流柜与配电柜在导出里也应能分开
    expect(svg).toContain(`fill="${equipmentFill('power', 'rectifier')}"`)
    expect(svg).toContain(`fill="${equipmentFill('power', 'distribution')}"`)
  })
})

describe('场景指标 · 两种组装方式同口径', () => {
  it('compute 与 mergeScenes 的 metrics 深相等', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const merged = mergeScenes(doc, scene, scene, STAGE_ORDER.length)
    expect(merged.metrics).toEqual(scene.metrics)
  })

  it('有手工配套与地板时仍一致', () => {
    const doc = docWithEquipment()
    doc.levels[0]!.floor = {
      ...doc.levels[0]!.floor!,
      kind: 'raised',
      height: 350,
    }
    const scene = compute(doc)
    const merged = mergeScenes(doc, scene, scene, STAGE_ORDER.length)
    expect(merged.metrics).toEqual(scene.metrics)
  })
})
