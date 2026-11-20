/**
 * 源码级守卫：兑现"屏幕恒定虚线只能用屏幕常量"这条不变量。
 *
 * 背景见 plan §1：`non-scaling-stroke` 只锁线宽，`stroke-dasharray` 在带 nss 的
 * 元素上按屏幕像素解释。因此每个虚线图元必须且只能属于一类：
 *
 * - 带 `vector-effect="non-scaling-stroke"` → dasharray 是屏幕常量；
 * - 不带 nss → dasharray 用世界单位并乘 `px()` 补偿。
 *
 * 曾经两者叠加（nss + dash × scale），导致缩小视图时虚线变长直到整条边成为实线。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const CANVAS_DIR = path.join(ROOT, 'src', 'tools', 'room_layout', 'canvas')

/** 所有画布层 SFC：虚线不变量对每个文件都成立（拆图层后自动纳入新文件）。 */
function canvasFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...canvasFiles(full))
    else if (entry.endsWith('.vue')) files.push(full)
  }
  return files
}

const CANVAS_FILES = canvasFiles(CANVAS_DIR)

function readCanvasSource(file: string): string {
  return readFileSync(file, 'utf8')
}

/** 模板里的起始标签（属性可跨行） */
function templateTags(source: string): string[] {
  const start = source.indexOf('<template>')
  const end = source.lastIndexOf('</template>')
  const template = start >= 0 && end > start ? source.slice(start, end) : ''
  return template.match(/<[a-zA-Z][^>]*>/g) ?? []
}

const GRAPHICS = new Set(['line', 'rect', 'circle', 'polygon', 'polyline', 'path', 'g'])

function tagName(tag: string): string {
  return (tag.match(/^<([a-zA-Z]+)/)?.[1] ?? '').toLowerCase()
}

/** 标签上真正绑定的类名：静态 class + :class 表达式里的字符串字面量 */
function classTokens(tag: string): Set<string> {
  const tokens = new Set<string>()
  const staticClass = tag.match(/\bclass="([^"]*)"/)
  if (staticClass) {
    for (const token of staticClass[1]!.split(/\s+/)) if (token) tokens.add(token)
  }
  const bound = tag.match(/:class="([\s\S]*?)"/)
  if (bound) {
    for (const match of bound[1]!.matchAll(/'([^']+)'|`([^`]+)`/g)) {
      const value = match[1] ?? match[2] ?? ''
      if (value && !value.includes('${')) tokens.add(value)
    }
  }
  return tokens
}

/** `<style>` 里所有出现 `stroke-dasharray` 的规则；逗号分隔的选择器拆开逐条比 */
function dashRules(source: string): Array<{ selector: string; classes: string[] }> {
  const start = source.indexOf('<style')
  const end = source.lastIndexOf('</style>')
  const style = start >= 0 && end > start ? source.slice(start, end) : ''
  const rules: Array<{ selector: string; classes: string[] }> = []
  for (const match of style.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const body = match[2]!
    if (!/stroke-dasharray/.test(body)) continue
    for (const selector of match[1]!.split(',')) {
      const classes = [...selector.matchAll(/\.([\w-]+)/g)].map((item) => item[1]!)
      if (classes.length) rules.push({ selector: selector.trim(), classes })
    }
  }
  return rules
}

describe('画布虚线不变量', () => {
  it('CSS 虚线规则的类名一旦出现在图形标签上，该标签必须带 non-scaling-stroke', () => {
    const violations: string[] = []
    for (const file of CANVAS_FILES) {
      const source = readCanvasSource(file)
      const graphics = templateTags(source).filter((tag) => GRAPHICS.has(tagName(tag)))
      for (const rule of dashRules(source)) {
        // 选择器里的类必须全部落在同一个标签上（`.op-panel.is-preview` 不命中 `.op-arrow.is-preview`）
        const hits = graphics.filter((tag) =>
          rule.classes.every((className) => classTokens(tag).has(className)),
        )
        for (const tag of hits) {
          if (!tag.includes('non-scaling-stroke')) {
            violations.push(
              `${path.basename(file)}: ${rule.selector} → <${tagName(tag)}> 缺 vector-effect`,
            )
          }
        }
      }
    }
    expect(violations).toEqual([])
  })

  it('内联 strokeDasharray 的标签必须带 non-scaling-stroke', () => {
    const violations: string[] = []
    for (const file of CANVAS_FILES) {
      const source = readCanvasSource(file)
      for (const tag of templateTags(source)) {
        if (!tag.includes('strokeDasharray')) continue
        if (tag.includes('non-scaling-stroke')) continue
        violations.push(`${path.basename(file)}: ${tag.replace(/\s+/g, ' ').slice(0, 80)}`)
      }
    }
    expect(violations).toEqual([])
  })

  it('禁止把 dasharray 再乘 scale（反向补偿回归）', () => {
    const violations = CANVAS_FILES.filter((file) => {
      const source = readCanvasSource(file)
      return (
        /strokeDasharray:\s*[^"'}]*[*]\s*(scale|factor)/.test(source) ||
        /\$\{[^}]*[*]\s*(scale|factor)[^}]*\}[^"']*[}]/.test(source)
      )
    }).map((file) => path.basename(file))
    expect(violations).toEqual([])
  })

  it('画布仍大量使用 non-scaling-stroke（防止整体被删后守卫失效）', () => {
    const count = CANVAS_FILES.reduce((sum, file) => {
      const source = readCanvasSource(file)
      return sum + (source.match(/non-scaling-stroke/g) ?? []).length
    }, 0)
    expect(count).toBeGreaterThan(25)
  })
})
