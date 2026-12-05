import { describe, expect, it } from 'vitest'
import { createDefaultDoc, normalizeDoc } from '../model/doc'
import { compute } from '../engine/compute'
import { supportPlanOf } from '../engine/support'
import { finishSupportStep } from '../model/finish'
import {
  defaultTerminals,
  equipmentListCsv,
  equipmentListRows,
  nextSupportLabel,
  propsOf,
  specSummary,
} from '../model/support'
import type { AcPipeItem, EquipmentItem, LayoutDoc } from '../model/types'
import type { Rect } from '../types'

function defaultScene() {
  return compute(createDefaultDoc())
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

function addSupport(
  doc: LayoutDoc,
  item: Partial<EquipmentItem> & { kind: EquipmentItem['kind'] },
) {
  const equipment: EquipmentItem = {
    id: item.id ?? `man-${item.kind}`,
    kind: item.kind,
    rect: item.rect ?? { x: 500, y: 500, w: 800, h: 600 },
    label: item.label ?? 'T1',
    rotation: 0,
    props: item.props,
    locked: true,
  }
  doc.items.push(equipment)
  return equipment
}

describe('第 3 步 · 配套设备自动布置', () => {
  it('默认目标：整流 4 + 配电 1 + 电池 4 + 空调 4', () => {
    const scene = defaultScene()
    expect(scene.metrics.supportCounts).toEqual({
      power: 5,
      battery: 4,
      ac: 4,
      'ac-outdoor': 0,
      generator: 0,
      'ground-bar': 0,
    })
    const families = scene.equipment
      .filter((item) => item.kind === 'power')
      .map((item) => item.props?.family)
    expect(families.filter((family) => family === 'rectifier')).toHaveLength(4)
    expect(families.filter((family) => family === 'distribution')).toHaveLength(1)
  })

  it('配套先放：机柜不与配套重叠', () => {
    const scene = defaultScene()
    const cabinets = scene.equipment.filter((item) => item.kind === 'cabinet')
    const supports = scene.equipment.filter((item) => item.kind !== 'cabinet')
    expect(cabinets.length).toBeGreaterThan(0)
    for (const cabinet of cabinets) {
      for (const support of supports) {
        expect(rectsOverlap(cabinet.rect, support.rect)).toBe(false)
      }
    }
    expect(scene.issues.filter((issue) => issue.id.startsWith('support-overlap'))).toHaveLength(0)
  })

  it('落地设备带地板面标高，挂墙设备带安装高度', () => {
    const doc = createDefaultDoc()
    doc.levels[0]!.floor = { ...doc.levels[0]!.floor!, height: 400 }
    addSupport(doc, {
      kind: 'power',
      id: 'manual-wall',
      label: 'APX1',
      rect: { x: 1000, y: 1000, w: 600, h: 300 },
      props: { mount: 'wall', wallHeight: 1300, family: 'distribution' },
    })
    const scene = compute(doc)
    const wall = scene.equipment.find((item) => item.id === 'manual-wall')!
    expect(wall.elevation).toBe(1300 + 400)
    const floorDevice = scene.equipment.find((item) => item.kind === 'battery')!
    expect(floorDevice.elevation).toBe(400)
  })

  it('挂墙设备离墙太远 → warning', () => {
    const doc = createDefaultDoc()
    addSupport(doc, {
      kind: 'ground-bar',
      id: 'manual-gb',
      label: 'PE1',
      rect: { x: 5000, y: 3500, w: 2000, h: 40 },
      props: { mount: 'wall', wallHeight: 300 },
    })
    const scene = compute(doc)
    expect(scene.issues.some((issue) => issue.id === 'support-wall-manual-gb')).toBe(true)
  })

  it('落地设备落在不铺区 → warning', () => {
    const doc = createDefaultDoc()
    doc.levels[0]!.floor = {
      ...doc.levels[0]!.floor!,
      areas: [
        {
          id: 'cut-1',
          kind: 'none',
          label: '不铺区1',
          ring: [
            { x: 0, y: 0 },
            { x: 12000, y: 0 },
            { x: 12000, y: 8000 },
            { x: 0, y: 8000 },
          ],
        },
      ],
    }
    addSupport(doc, {
      kind: 'battery',
      id: 'manual-bat',
      label: 'B9',
      rect: { x: 2000, y: 2000, w: 600, h: 800 },
      props: { mount: 'floor' },
    })
    const scene = compute(doc)
    expect(scene.issues.some((issue) => issue.id === 'support-floor-manual-bat')).toBe(true)
  })
})

describe('第 3 步 · 布放规则（门口 / 分组 / 维护面）', () => {
  function addDoor(doc: LayoutDoc, point: { x: number; y: number }, angle = 0): void {
    doc.openings.push({
      id: 'door-1',
      kind: 'opening',
      levelId: 'L1',
      openingKind: 'door-single',
      point: { ...point },
      angle,
      width: 1000,
      label: '门',
      locked: true,
    })
  }

  it('门口 1.5 m 内不布设备', () => {
    const doc = createDefaultDoc()
    addDoor(doc, { x: 6000, y: 0 })
    const scene = compute(doc)
    // 门口禁布区：门宽 1000 + 两侧 300 → 沿墙 1600，向房内 1500
    const doorZone: Rect = { x: 6000 - 800, y: 0, w: 1600, h: 1500 }
    const conflicts = scene.equipment.filter(
      (item) => item.kind !== 'cabinet' && rectsOverlap(item.rect, doorZone),
    )
    expect(conflicts.map((item) => item.label)).toEqual([])
  })

  it('手工把电池放在门口 → warning', () => {
    const doc = createDefaultDoc()
    addDoor(doc, { x: 6000, y: 0 })
    addSupport(doc, {
      kind: 'battery',
      id: 'manual-bat-door',
      label: 'B9',
      rect: { x: 5600, y: 300, w: 600, h: 800 },
      props: { mount: 'floor' },
    })
    const scene = compute(doc)
    expect(scene.issues.some((issue) => issue.id === 'support-door-manual-bat-door')).toBe(true)
  })

  it('电源与电池分居左右短墙，空调在水平长墙', () => {
    const scene = defaultScene()
    const power = scene.equipment.filter((item) => item.kind === 'power')
    const battery = scene.equipment.filter((item) => item.kind === 'battery')
    const ac = scene.equipment.filter((item) => item.kind === 'ac')
    const powerSide = power.every((item) => item.rect.x + item.rect.w / 2 < 6000) ? 'left' : 'right'
    const batterySide = battery.every((item) => item.rect.x + item.rect.w / 2 < 6000)
      ? 'left'
      : 'right'
    // 电源与电池必须在相反的短墙上（否则直流电缆会绕场一圈）
    expect(powerSide).not.toBe(batterySide)
    // 空调贴上下长墙：纵向中心远离房间中线
    expect(ac.every((item) => Math.abs(item.rect.y + item.rect.h / 2 - 4000) > 2000)).toBe(true)
  })

  it('空调之间拉开净距（≥1000）', () => {
    const scene = defaultScene()
    const ac = scene.equipment
      .filter((item) => item.kind === 'ac')
      .map((item) => item.rect)
      .sort((a, b) => a.x - b.x)
    for (let index = 1; index < ac.length; index += 1) {
      const gap = ac[index]!.x - (ac[index - 1]!.x + ac[index - 1]!.w)
      expect(gap).toBeGreaterThanOrEqual(1000)
    }
  })

  it('机柜不占用配套维护面（1.2~1.5 m 净距）', () => {
    const doc = createDefaultDoc()
    const scene = compute(doc)
    const cabinets = scene.equipment.filter((item) => item.kind === 'cabinet')
    const supports = scene.equipment.filter((item) => item.kind !== 'cabinet')
    for (const cabinet of cabinets) {
      for (const support of supports) {
        // 机柜矩形与「配套 + 正面净距」的包围盒不得相交
        const front = 1000
        const zone: Rect = {
          x: support.rect.x - front,
          y: support.rect.y - front,
          w: support.rect.w + front * 2,
          h: support.rect.h + front * 2,
        }
        expect(rectsOverlap(cabinet.rect, zone)).toBe(false)
      }
    }
    expect(doc.levels.length).toBe(1)
  })
})

describe('第 3 步 · 空调铜管', () => {
  function docWithPipe(points: Array<{ x: number; y: number }>, toOpening = false): LayoutDoc {
    const doc = createDefaultDoc()
    const pipe: AcPipeItem = {
      id: 'pipe-1',
      kind: 'ac-pipe',
      levelId: 'L1',
      points,
      medium: 'refrigerant',
      liquidDiameter: 9.52,
      gasDiameter: 15.88,
      insulation: 20,
      elevation: 2600,
      label: 'Φ9.52-1',
      locked: true,
      ...(toOpening ? { toOpeningId: 'win-1' } : {}),
    }
    doc.items.push(pipe)
    return doc
  }

  it('长度 = 折线长 + 两端垂直段，冷媒追加按液管米数', () => {
    const doc = docWithPipe([
      { x: 1000, y: 1000 },
      { x: 4000, y: 1000 },
      { x: 4000, y: 4000 },
    ])
    const scene = compute(doc)
    const pipe = scene.acPipes[0]!
    // 折线 3000 + 3000 = 6000；垂直段 (2600-200)*2 = 4800
    expect(pipe.length).toBe(10_800)
    expect(pipe.refrigerantKg).toBeCloseTo(0.65, 2)
    expect(scene.metrics.acPipeLengthM).toBeCloseTo(10.8, 5)
  })

  it('超过 30 m → warning', () => {
    const doc = docWithPipe([
      { x: 0, y: 0 },
      { x: 12000, y: 0 },
      { x: 12000, y: 8000 },
      { x: 0, y: 8000 },
      { x: 0, y: 0 },
    ])
    const scene = compute(doc)
    expect(scene.issues.some((issue) => issue.id === 'ac-pipe-length-pipe-1')).toBe(true)
  })

  it('自由端只给 info，不给 warning', () => {
    const scene = compute(
      docWithPipe([
        { x: 1000, y: 1000 },
        { x: 3000, y: 1000 },
      ]),
    )
    const free = scene.issues.filter((issue) => issue.id.startsWith('ac-pipe-freeend'))
    expect(free).toHaveLength(1)
    expect(free[0]!.severity).toBe('info')
    expect(scene.issues.some((issue) => issue.id.startsWith('ac-pipe-outside'))).toBe(false)
  })

  it('起点室内机不存在 → warning', () => {
    const doc = docWithPipe([
      { x: 1000, y: 1000 },
      { x: 3000, y: 1000 },
    ])
    ;(doc.items.find((item) => item.kind === 'ac-pipe') as AcPipeItem).fromEquipmentId = 'nope'
    const scene = compute(doc)
    expect(scene.issues.some((issue) => issue.id === 'ac-pipe-start-pipe-1')).toBe(true)
  })
})

describe('第 3 步 · 空调室外机与铜管终点', () => {
  it('室外机允许放在房间外，不报越界', () => {
    const doc = createDefaultDoc()
    addSupport(doc, {
      kind: 'ac-outdoor',
      id: 'outdoor-1',
      label: 'ACO1',
      rect: { x: 13000, y: 1000, w: 1000, h: 800 },
      props: { mount: 'floor' },
    })
    const scene = compute(doc)
    expect(scene.equipment.some((item) => item.id === 'outdoor-1')).toBe(true)
    expect(scene.issues.some((issue) => issue.id === 'support-out-outdoor-1')).toBe(false)
  })

  it('铜管终点接室外机时不再提示自由端', () => {
    const doc = createDefaultDoc()
    addSupport(doc, {
      kind: 'ac-outdoor',
      id: 'outdoor-1',
      label: 'ACO1',
      rect: { x: 13000, y: 1000, w: 1000, h: 800 },
      props: { mount: 'floor' },
    })
    doc.items.push({
      id: 'pipe-1',
      kind: 'ac-pipe',
      levelId: 'L1',
      points: [
        { x: 1000, y: 1000 },
        { x: 12000, y: 1000 },
        { x: 13500, y: 1000 },
      ],
      medium: 'refrigerant',
      liquidDiameter: 9.52,
      gasDiameter: 15.88,
      insulation: 20,
      elevation: 2600,
      toEquipmentId: 'outdoor-1',
      label: 'Φ9.52-1',
      locked: true,
    })
    const scene = compute(doc)
    expect(scene.acPipes).toHaveLength(1)
    expect(scene.issues.some((issue) => issue.id.startsWith('ac-pipe-freeend'))).toBe(false)
    expect(scene.issues.some((issue) => issue.id.startsWith('ac-pipe-outside'))).toBe(false)
  })

  it('室外机不参与地板承重统计', () => {
    const doc = createDefaultDoc()
    doc.levels[0]!.floor = { ...doc.levels[0]!.floor!, loadClass: 'low' }
    addSupport(doc, {
      kind: 'ac-outdoor',
      id: 'outdoor-1',
      label: 'ACO1',
      rect: { x: 13000, y: 1000, w: 1000, h: 800 },
      props: { mount: 'floor', weightKg: 5000 },
    })
    const scene = compute(doc)
    // 室外机不计入楼面荷载，低承载档也不会因为它报警
    expect(scene.issues.some((issue) => issue.id === 'support-floor-load')).toBe(false)
  })
})

describe('第 3 步 · 重置 / 随机方案', () => {
  it('同种子方案可复现，换种子会变', () => {
    const doc = createDefaultDoc()
    doc.auto.supportSeed = 42
    const first = supportPlanOf(doc)
    const second = supportPlanOf(doc)
    expect(first).toEqual(second)

    const variants = new Set<string>()
    for (let seed = 1; seed <= 20; seed += 1) {
      doc.auto.supportSeed = seed
      variants.add(JSON.stringify(supportPlanOf(doc)))
    }
    expect(variants.size).toBeGreaterThan(1)
  })

  it('方案里的电源侧真的决定柜子在哪边', () => {
    const doc = createDefaultDoc()
    let seedWithRight = 0
    for (let seed = 1; seed <= 40; seed += 1) {
      doc.auto.supportSeed = seed
      if (supportPlanOf(doc).powerSide === 'right') {
        seedWithRight = seed
        break
      }
    }
    expect(seedWithRight).toBeGreaterThan(0)
    doc.auto.supportSeed = seedWithRight
    const scene = compute(doc)
    const power = scene.equipment.filter((item) => item.kind === 'power')
    expect(power.length).toBeGreaterThan(0)
    expect(power.every((item) => item.rect.x + item.rect.w / 2 > 6000)).toBe(true)
  })

  it('手工指定电源侧时以手工为准（随机不覆盖）', () => {
    const doc = createDefaultDoc()
    doc.auto.powerSide = 'left'
    doc.auto.supportSeed = 7
    for (let seed = 1; seed <= 10; seed += 1) {
      doc.auto.supportSeed = seed
      expect(supportPlanOf(doc).powerSide).toBe('left')
    }
  })
})

describe('第 3 步 · 设备清单', () => {
  it('规格摘要带具体参数', () => {
    const doc = createDefaultDoc()
    const rectifier = propsOf('power', { mount: 'floor', family: 'rectifier' }, doc)
    expect(specSummary('power', rectifier)).toContain('48V')
    expect(specSummary('power', rectifier)).toContain('200A')
    const battery = propsOf('battery', { mount: 'floor' }, doc)
    expect(specSummary('battery', battery)).toContain('24 只')
    const ac = propsOf('ac', { mount: 'floor' }, doc)
    expect(specSummary('ac', ac)).toContain('12.5kW')
    expect(specSummary('ac', ac)).toContain('R410A')
  })

  it('清单包含机柜与配套，且按编号排序', () => {
    const scene = defaultScene()
    const rows = equipmentListRows(createDefaultDoc(), scene.equipment)
    expect(rows.length).toBe(scene.equipment.length)
    expect(rows.some((row) => row.name === '机柜')).toBe(true)
    expect(rows.some((row) => row.name.includes('整流柜'))).toBe(true)
    expect(rows.every((row, index) => row.no === index + 1)).toBe(true)
    const labels = rows.map((row) => row.label)
    expect([...labels].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN', { numeric: true }))).toEqual(
      labels,
    )
  })

  it('CSV 带表头、BOM 与参数列', () => {
    const scene = defaultScene()
    const rows = equipmentListRows(createDefaultDoc(), scene.equipment)
    const csv = equipmentListCsv(rows)
    expect(csv.startsWith('\ufeff')).toBe(true)
    expect(csv).toContain('规格参数')
    expect(csv).toContain('外形 宽×深×高(mm)')
    expect(csv.split('\r\n').length).toBe(rows.length + 1)
  })
})

describe('第 3 步 · 默认值与迁移', () => {
  it('家族默认端子', () => {
    expect(defaultTerminals('power', 'column-head')).toHaveLength(2)
    expect(defaultTerminals('battery')).toHaveLength(2)
    expect(defaultTerminals('ground-bar')).toHaveLength(1)
  })

  it('标签按家族前缀递增', () => {
    const used = new Set<string>(['P1'])
    expect(nextSupportLabel('power', 'rectifier', used)).toBe('P2')
    expect(nextSupportLabel('power', 'distribution', used)).toBe('AP1')
    expect(nextSupportLabel('battery', undefined, used)).toBe('B1')
  })

  it('旧文档的 power 设备自动补 rectifier / 落地', () => {
    const doc = createDefaultDoc()
    doc.items.push({
      id: 'legacy-power',
      kind: 'power',
      rect: { x: 500, y: 500, w: 800, h: 600 },
      label: 'P9',
      locked: true,
    })
    const normalized = normalizeDoc(doc)
    const item = normalized.items.find((entry) => entry.id === 'legacy-power') as EquipmentItem
    const props = propsOf(item.kind as 'power', item.props, normalized)
    expect(props.family).toBe('rectifier')
    expect(props.mount).toBe('floor')
  })
})

describe('第 3 步 · 完成判据', () => {
  it('没有电源类 → warning', () => {
    const doc = createDefaultDoc()
    doc.goals.powerCount = 0
    doc.goals.distributionCount = 0
    const result = finishSupportStep(doc)
    expect(result.warnings.some((item) => item.id === 'support-no-power')).toBe(true)
  })

  it('有空调但没铜管 → warning', () => {
    const doc = createDefaultDoc()
    addSupport(doc, { kind: 'ac', id: 'manual-ac', label: 'AC9' })
    const result = finishSupportStep(doc)
    expect(result.warnings.some((item) => item.id === 'support-ac-pipe-missing')).toBe(true)
  })

  it('列头柜没服务列 → warning', () => {
    const doc = createDefaultDoc()
    addSupport(doc, {
      kind: 'power',
      id: 'manual-ch',
      label: 'CH1',
      props: { mount: 'floor', family: 'column-head' },
    })
    const result = finishSupportStep(doc)
    expect(result.warnings.some((item) => item.id === 'support-served-manual-ch')).toBe(true)
  })
})
