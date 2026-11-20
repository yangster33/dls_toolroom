/**
 * 500 行护栏：每个生产文件的有效代码行不超过 500。
 *
 * 有效行 = 非空、非 // / /* *\/ / <!-- --> 注释行；template/script/style 全算。
 * 超限文件先记在 ALLOW 里（棘轮），每拆完一个就删一行，且不允许再增长。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.join(process.cwd(), 'src', 'tools', 'room_layout')

function walk(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) {
      if (entry === '__tests__' || entry === '__snapshots__') continue
      files.push(...walk(full))
    } else if (/\.(ts|vue)$/.test(entry)) {
      files.push(full)
    }
  }
  return files
}

function rel(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join('/')
}

function effectiveLines(file: string): number {
  let inBlock = false
  let count = 0
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (inBlock) {
      if (line.includes('*/') || line.includes('-->')) inBlock = false
      continue
    }
    if (!line) continue
    if (
      line.startsWith('//') ||
      line.startsWith('/*') ||
      line.startsWith('*') ||
      line.startsWith('<!--')
    ) {
      if (line.startsWith('/*') && !line.includes('*/')) inBlock = true
      if (line.startsWith('<!--') && !line.includes('-->')) inBlock = true
      continue
    }
    count += 1
  }
  return count
}

/** 棘轮：当前超限文件与基线；拆分后只能从这里删除条目。 */
const ALLOW = new Map<string, number>([
  ['RoomLayoutPage.vue', 5859],
  ['canvas/RoomCanvas.vue', 3606],
  ['model/doc.ts', 767],
  ['engine/checks.ts', 605],
])

const LIMIT = 500

describe('架构守卫 · 单文件 500 行', () => {
  it('不在 allowlist 的生产文件必须 ≤ 500 有效行', () => {
    const offenders = walk(ROOT)
      .map((file) => ({ file: rel(file), lines: effectiveLines(file) }))
      .filter(({ file, lines }) => !ALLOW.has(file) && lines > LIMIT)
    expect(offenders).toEqual([])
  })

  it('allowlist 里的文件不允许继续增长', () => {
    const grown = [...ALLOW.entries()]
      .map(([file, baseline]) => ({
        file,
        baseline,
        lines: effectiveLines(path.join(ROOT, file)),
      }))
      .filter(({ baseline, lines }) => lines > baseline)
    expect(grown).toEqual([])
  })
})
