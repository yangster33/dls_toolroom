/**
 * 校核报告导出（Markdown / CSV）：把 `SceneCheck[]` 汇总成一份可交付的自查报告。
 *
 * 与面板的分工：面板负责"边改边看"，报告负责"交出去"——固定包含项目信息、结果概览、
 * 逐条问题明细（含定位坐标）与免责声明。内容固定中文（与工程量清单同一决策）。
 */
import type { ClauseRef, LayoutDoc, SceneCheck, SceneIssue } from './model/types'

/** 条文出处的一行文案（与面板同一口径）。 */
function clauseText(clause?: ClauseRef): string {
  if (!clause) return ''
  const title = clause.title ? `《${clause.title}》` : ''
  const note = clause.note ? ` · ${clause.note}` : ''
  return `${clause.code}${title}${note}`
}

export interface ReportMeta {
  /** 报告生成时间（默认当前时间） */
  at?: Date
  /** 工具名，出现在标题下 */
  tool?: string
}

const DISCLAIMER = [
  '阈值全部为经验参考值，不构成对规范条文的符合性结论；请按项目等级与现行规范复核。',
  '异形（L 形等）房间的墙距、面积按内空包围盒近似；通道间距由行带位置反推。',
]

export interface ReportSummary {
  error: number
  warning: number
  info: number
  passed: number
  total: number
  /** 有逐条明细的问题条目（含 info） */
  items: SceneIssue[]
  /** 只有汇总结论、没有逐条明细且未通过的检查项 */
  aggregateOnly: SceneCheck[]
}

export function summarizeChecks(checks: SceneCheck[]): ReportSummary {
  const items: SceneIssue[] = []
  const aggregateOnly: SceneCheck[] = []
  let error = 0
  let warning = 0
  let info = 0
  let passed = 0
  for (const check of checks) {
    const own = check.issues ?? []
    if (own.length) items.push(...own)
    else if (!check.pass && check.severity !== 'info') aggregateOnly.push(check)
    if (check.pass) passed += 1
    for (const item of own) {
      if (item.level === 'error') error += 1
      else if (item.level === 'warning') warning += 1
      else info += 1
    }
    if (!own.length && !check.pass) {
      if (check.severity === 'error') error += 1
      else if (check.severity === 'warning') warning += 1
    }
  }
  return { error, warning, info, passed, total: checks.length, items, aggregateOnly }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function stamp(at: Date): string {
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`
}

const LEVEL_CN: Record<SceneIssue['level'], string> = {
  error: '严重',
  warning: '警告',
  info: '提示',
}

/** Markdown 报告。 */
export function buildCheckReport(
  doc: LayoutDoc,
  checks: SceneCheck[],
  meta: ReportMeta = {},
): string {
  const summary = summarizeChecks(checks)
  const at = meta.at ?? new Date()
  const lines: string[] = []
  lines.push('# 机房平面图 · 设计自查报告')
  lines.push('')
  lines.push(`- 项目：${doc.name || '未命名'}`)
  if (meta.tool) lines.push(`- 工具：${meta.tool}`)
  lines.push(`- 生成时间：${stamp(at)}`)
  lines.push(`- 文档更新：${doc.updatedAt || '—'}`)
  lines.push('')
  lines.push('## 一、结果概览')
  lines.push('')
  lines.push('| 严重 | 警告 | 提示 | 通过项 |')
  lines.push('| ---: | ---: | ---: | ---: |')
  lines.push(
    `| ${summary.error} | ${summary.warning} | ${summary.info} | ${summary.passed}/${summary.total} |`,
  )
  lines.push('')
  lines.push('## 二、检查项')
  lines.push('')
  lines.push('| 分类 | 检查项 | 要求 | 实际 | 结论 | 依据 |')
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const check of checks) {
    const verdict = check.pass
      ? '通过'
      : check.severity === 'error'
        ? '不通过'
        : check.severity === 'warning'
          ? '注意'
          : '参考'
    lines.push(
      `| ${check.category ?? '—'} | ${check.label} | ${check.required} | ${check.actual} | ${verdict} | ${clauseText(check.clause) || '—'} |`,
    )
  }
  lines.push('')
  lines.push('## 三、问题明细')
  lines.push('')
  if (!summary.items.length && !summary.aggregateOnly.length) {
    lines.push('全部检查项通过，未发现问题。')
  } else {
    lines.push('| # | 级别 | 分类 | 说明 | 实测 | 建议 | 依据 | 定位(mm) |')
    lines.push('| ---: | --- | --- | --- | --- | --- | --- | --- |')
    summary.items.forEach((item, index) => {
      const where =
        item.x === undefined || item.y === undefined
          ? '—'
          : `(${Math.round(item.x)}, ${Math.round(item.y)})`
      lines.push(
        `| ${index + 1} | ${LEVEL_CN[item.level]} | ${item.category} | ${item.message} | ${item.actual} | ${item.expect} | ${clauseText(item.clause) || '—'} | ${where} |`,
      )
    })
    for (const check of summary.aggregateOnly) {
      lines.push(
        `| ${summary.items.length + 1} | ${LEVEL_CN[check.severity === 'error' ? 'error' : 'warning']} | ${check.category ?? '—'} | ${check.message} | ${check.actual} | ${check.required} | ${clauseText(check.clause) || '—'} | — |`,
      )
    }
  }
  lines.push('')
  lines.push('---')
  for (const note of DISCLAIMER) lines.push(`> ${note}`)
  lines.push('')
  return lines.join('\n')
}

function cell(value: string): string {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** CSV 报告（UTF-8 BOM 由下载端补，CRLF 换行）。 */
export function buildCheckCsv(doc: LayoutDoc, checks: SceneCheck[], meta: ReportMeta = {}): string {
  const summary = summarizeChecks(checks)
  const at = meta.at ?? new Date()
  const rows: string[][] = []
  rows.push(['机房平面图设计自查报告'])
  rows.push(['项目', doc.name || ''])
  rows.push(['生成时间', stamp(at)])
  rows.push([])
  rows.push(['结果概览'])
  rows.push(['严重', String(summary.error)])
  rows.push(['警告', String(summary.warning)])
  rows.push(['提示', String(summary.info)])
  rows.push(['通过项', `${summary.passed}/${summary.total}`])
  rows.push([])
  rows.push(['问题明细'])
  rows.push(['序号', '级别', '分类', '说明', '实测', '建议', '依据', '定位X(mm)', '定位Y(mm)'])
  summary.items.forEach((item, index) => {
    rows.push([
      String(index + 1),
      LEVEL_CN[item.level],
      item.category,
      item.message,
      item.actual,
      item.expect,
      clauseText(item.clause),
      item.x === undefined ? '' : String(Math.round(item.x)),
      item.y === undefined ? '' : String(Math.round(item.y)),
    ])
  })
  for (const note of DISCLAIMER) rows.push([note])
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
