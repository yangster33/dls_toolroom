import { describe, expect, it } from 'vitest'
import { createDefaultDoc } from '../model/doc'
import { compute } from '../engine/compute'
import {
  CHECK_RULE_KEYS,
  DEFAULT_CHECK_CONFIG,
  clauseLabel,
  mergeCheckConfig,
} from '../model/checkConfig'
import { buildCheckCsv, buildCheckReport, summarizeChecks } from '../checksReport'
import type { EquipmentItem, LayoutDoc } from '../model/types'
import type { Rect } from '../types'

function cabinet(id: string, rect: Rect, powerKw = 0): EquipmentItem {
  return {
    id,
    kind: 'cabinet',
    rect,
    label: id,
    rotation: 0,
    locked: true,
    props: powerKw ? ({ mount: 'floor', powerKw } as EquipmentItem['props']) : undefined,
  }
}

function docWith(items: EquipmentItem[]): LayoutDoc {
  const doc = createDefaultDoc()
  doc.items = items
  return doc
}

describe('校核配置 · mergeCheckConfig', () => {
  it('缺省与非法输入回落到默认值', () => {
    expect(mergeCheckConfig(null)).toEqual(DEFAULT_CHECK_CONFIG)
    expect(mergeCheckConfig('nope').thresholds.cabFront).toBe(900)
  })

  it('阈值夹到合法区间，未知键忽略', () => {
    const cfg = mergeCheckConfig({ thresholds: { cabFront: 50, doorMinWidth: 9999, nope: 1 } })
    expect(cfg.thresholds.cabFront).toBe(300)
    expect(cfg.thresholds.doorMinWidth).toBe(2000)
    expect(Object.keys(cfg.thresholds).sort()).toEqual(
      Object.keys(DEFAULT_CHECK_CONFIG.thresholds).sort(),
    )
  })

  it('关闭列表只保留已知规则 key', () => {
    const cfg = mergeCheckConfig({ disabled: ['overlap', 'nope', 'overlap'] })
    expect(cfg.disabled).toEqual(['overlap'])
    expect(CHECK_RULE_KEYS).toContain('overlap')
  })
})

describe('校核配置 · 生效', () => {
  it('放宽柜前净距后该问题消失', () => {
    const doc = docWith([
      cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 }),
      cabinet('A2', { x: 1000, y: 2500, w: 600, h: 1200 }),
    ])
    const strict = compute(doc).checks.find((c) => c.key === 'cab-front')
    expect(strict!.pass).toBe(false)
    const loose = compute(doc, {
      checks: mergeCheckConfig({ thresholds: { cabFront: 200 } }),
    }).checks.find((c) => c.key === 'cab-front')
    expect(loose!.pass).toBe(true)
  })

  it('关闭规则后该校核项不再出现', () => {
    const doc = docWith([cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 })])
    const keys = compute(doc, {
      checks: mergeCheckConfig({ disabled: ['clear-height'] }),
    }).checks.map((c) => c.key)
    expect(keys).not.toContain('clear-height')
    expect(keys).toContain('cab-front')
  })
})

describe('条文出处', () => {
  it('净距类问题带标准号与主题', () => {
    const doc = docWith([
      cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 }),
      cabinet('A2', { x: 1000, y: 2500, w: 600, h: 1200 }),
    ])
    const check = compute(doc).checks.find((c) => c.key === 'cab-front')!
    expect(clauseLabel(check.clause)).toContain('GB 50174-2017')
    expect(clauseLabel(check.issues![0]!.clause)).toContain('设备布置')
  })

  it('报告与 CSV 都带依据列', () => {
    const doc = docWith([
      cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 }),
      cabinet('A2', { x: 1000, y: 2500, w: 600, h: 1200 }),
    ])
    const checks = compute(doc).checks
    const md = buildCheckReport(doc, checks)
    expect(md).toContain('| 依据 |')
    expect(md).toContain('GB 50174-2017')
    const csv = buildCheckCsv(doc, checks)
    expect(csv).toContain('依据')
    expect(csv).toContain('GB 50174-2017')
  })

  it('概览统计与逐条问题一致', () => {
    const doc = docWith([cabinet('A1', { x: 1000, y: 1000, w: 600, h: 1200 })])
    const checks = compute(doc).checks
    const summary = summarizeChecks(checks)
    expect(summary.total).toBe(checks.length)
    expect(summary.passed + checks.filter((c) => !c.pass).length).toBe(checks.length)
    expect(summary.items.length).toBe(
      checks.reduce((sum, check) => sum + (check.issues?.length ?? 0), 0),
    )
  })
})
