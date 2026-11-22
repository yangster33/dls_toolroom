/**
 * 500 行护栏：`src/tools/sheet_template` 每个生产文件的有效代码行不超过 500。
 *
 * 棘轮用法：
 * - ALLOW 记录当前超限文件的**基线值**；拆完一项就把该条目删掉或下调；
 * - 不在 ALLOW 里的文件直接按 500 判定；
 * - ALLOW 里的文件不允许增长（`lines > baseline` 即失败）。
 *
 * 口径见 plan/2026-11-21-tool-27-under-500-lines-refactor-plan.md §2.1。
 */
import path from 'node:path'
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { effectiveLines, walkFiles } from './helpers/effectiveLines'

const ROOT = path.join(process.cwd(), 'src', 'tools', 'sheet_template')
const LIMIT = 500

/**
 * 2026-11-22 基线；每完成一个批次只能删条目或下调数值。
 * B4 例外：检查器输入改成命令后，页面模板多了一层事件绑定（1113→1195），
 * B8 拆组件会把页面压到 ≤150，届时直接下调；除 B4 外不允许再增长。
 */
const ALLOW = new Map<string, number>([
  ['SheetTemplatePage.vue', 1206],
  ['TitleBlockGridEditor.vue', 831],
  ['SheetTemplatePage.css', 809],
  ['useSheetEditor.ts', 264],
])

function rel(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join('/')
}

const PRODUCTION = walkFiles(ROOT)
  .filter((file) => /\.(ts|vue|css)$/.test(file))
  .map((file) => ({ file, rel: rel(file), lines: effectiveLines(file) }))

describe('架构守卫 · 单文件 500 行', () => {
  it('不在 allowlist 的生产文件必须 ≤ 500 有效行', () => {
    const offenders = PRODUCTION.filter(
      ({ rel: name, lines }) => !ALLOW.has(name) && lines > LIMIT,
    ).map(({ rel: name, lines }) => `${name}: ${lines}`)
    expect(offenders).toEqual([])
  })

  it('allowlist 里的文件不允许继续增长', () => {
    const grown = [...ALLOW.entries()]
      .map(([name, baseline]) => ({ name, baseline, lines: effectiveLines(path.join(ROOT, name)) }))
      .filter(({ baseline, lines }) => lines > baseline)
      .map(({ name, baseline, lines }) => `${name}: ${baseline} → ${lines}`)
    expect(grown).toEqual([])
  })

  it('allowlist 条目必须真实存在（防止改名后留下幽灵豁免）', () => {
    const missing = [...ALLOW.keys()].filter((name) => !existsSync(path.join(ROOT, name)))
    expect(missing).toEqual([])
  })
})
