/**
 * 有效行统计（与 `room_layout/__tests__/maxLines.spec.ts` 同口径）：
 * 非空、非 `//` / `/* *\/` / `*` / `<!-- -->` 注释行；template/script/style 全部计入。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

/** 递归收集文件；默认跳过测试与快照目录。 */
export function walkFiles(dir: string, skip = new Set(['__tests__', '__snapshots__'])): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    if (skip.has(entry)) continue
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...walkFiles(full, skip))
    else files.push(full)
  }
  return files
}

export function effectiveLines(file: string): number {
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
