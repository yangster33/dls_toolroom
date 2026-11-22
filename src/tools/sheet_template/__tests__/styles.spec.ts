/**
 * 样式守卫：页面 CSS 必须是「全局 + .sheet-page 前缀」且按域拆分。
 *
 * 背景：拆出的卡片组件拿不到页面 scoped 属性，`:deep()` 只是补丁；
 * 统一改成 `.sheet-page` 祖先前缀后，任何新样式漏加前缀都会跨工具污染。
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const stylesDir = path.join(process.cwd(), 'src', 'tools', 'sheet_template', 'styles')
const files = readdirSync(stylesDir).filter((name) => name.endsWith('.css'))

function lines(file: string): string[] {
  return readFileSync(path.join(stylesDir, file), 'utf8').split(/\r?\n/)
}

describe('架构守卫 · 页面样式', () => {
  it('按域拆成 4 个文件，每个 ≤400 行', () => {
    expect(files.sort()).toEqual([
      'sheet-canvas.css',
      'sheet-controls.css',
      'sheet-inspector.css',
      'sheet-page.css',
    ])
    const tooLong = files.filter((file) => lines(file).length > 400)
    expect(tooLong).toEqual([])
  })

  it('所有选择器以 .sheet-page 为祖先', () => {
    const offenders: string[] = []
    for (const file of files) {
      for (const line of lines(file)) {
        const trimmed = line.trim()
        if (!trimmed.endsWith('{')) continue
        if (trimmed.startsWith('@')) continue
        if (!trimmed.startsWith('.sheet-page')) offenders.push(`${file}: ${trimmed}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('不再使用 :deep() 或 !important', () => {
    const offenders = files.filter((file) => {
      const text = readFileSync(path.join(stylesDir, file), 'utf8')
      return text.includes(':deep(') || text.includes('!important')
    })
    expect(offenders).toEqual([])
  })

  it('.mini-btn 基样式只有一份（工具条复用页面样式）', () => {
    const base = files.flatMap((file) =>
      lines(file).filter((line) => line.trim() === '.sheet-page .mini-btn {'),
    )
    expect(base.length).toBe(1)
  })
})
