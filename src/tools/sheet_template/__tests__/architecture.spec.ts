/**
 * 架构守卫（棘轮）：只拦「新增」的结构问题，不要求现在就有分层目录。
 *
 * 规则与 plan §4.2 一致：
 * 1. 本目录只能被路由 glob 加载，不得被其他工具/features 直接 import；
 * 2. `model/**` 是纯模型层：不 import vue，也不向上依赖任何 UI/状态层；
 * 3. `export/**`、`dxf/**` 不得反向依赖 editor/page/grid/canvas；
 * 4. 生产文件不得 import 测试代码；
 * 5. 路由入口必须仍是模块根部的 `SheetTemplatePage.vue`（ToolDetailView 的 glob 契约）。
 *
 * 「零引用导出」检查在 B3 收尾启用：model 拆完后，运行时导出的常量/函数都应有跨文件消费者；
 * 只被测试引用的导出也算消费者（测试本身就是契约的一部分）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const MODULE_ROOT = path.join(process.cwd(), 'src', 'tools', 'sheet_template')

function walk(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

function rel(file: string): string {
  return path.relative(MODULE_ROOT, file).split(path.sep).join('/')
}

const PRODUCTION = walk(MODULE_ROOT)
  .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
  .filter((file) => /\.(ts|vue)$/.test(file))

/** 取所有 import / 动态 import / require 的模块说明符。 */
function specifiers(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  const pattern = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g
  return [...source.matchAll(pattern)].map((match) => match[1]!)
}

/** 从某个根目录扫外部引用，跳过本模块自身。 */
function externalSpecifiers(root: string): Array<{ file: string; spec: string }> {
  const moduleRel = path.relative(root, MODULE_ROOT)
  return walk(root)
    .filter((file) => /\.(ts|vue|mjs|js)$/.test(file))
    .filter((file) => !path.relative(root, file).startsWith(`${moduleRel}${path.sep}`))
    .flatMap((file) =>
      specifiers(file).map((spec) => ({ file: path.relative(process.cwd(), file), spec })),
    )
}

function isSheetTemplateImport(spec: string): boolean {
  return spec.includes('sheet_template/') || /(^|[/\\])sheet_template$/.test(spec)
}

describe('架构守卫 · 边界', () => {
  it('外部模块不得直接 import 本目录（路由只靠 import.meta.glob）', () => {
    const roots = ['src', 'e2e', 'scripts']
      .map((name) => path.join(process.cwd(), name))
      .filter((dir) => existsSync(dir))

    const violations = roots
      .flatMap((root) => externalSpecifiers(root))
      .filter(({ spec }) => isSheetTemplateImport(spec))
      .map(({ file, spec }) => `${file} -> ${spec}`)

    expect(violations).toEqual([])
  })

  it('路由入口仍是模块根部的 SheetTemplatePage.vue', () => {
    expect(existsSync(path.join(MODULE_ROOT, 'SheetTemplatePage.vue'))).toBe(true)
  })

  it('生产文件不得 import 测试代码', () => {
    const hits = PRODUCTION.filter((file) =>
      specifiers(file).some((spec) => spec.includes('__tests__')),
    ).map(rel)
    expect(hits).toEqual([])
  })
})

describe('架构守卫 · 分层', () => {
  const MODEL_LAYER = /(^|\/)(editor|page|grid|canvas|export|dxf|plot)\//
  const UPPER_OF_EXPORT = /(^|\/)(editor|page|grid|canvas)\//
  const PLOT_ROOT = path.join(MODULE_ROOT, 'plot')
  const PLOT_ENTRY = path.join(PLOT_ROOT, 'index.ts')

  it('model/** 不依赖 vue 与任何上层（目录出现后自动生效）', () => {
    const violations = PRODUCTION.filter((file) => rel(file).startsWith('model/')).flatMap((file) =>
      specifiers(file)
        .filter((spec) => spec === 'vue' || spec.startsWith('vue/') || MODEL_LAYER.test(spec))
        .map((spec) => `${rel(file)} -> ${spec}`),
    )
    expect(violations).toEqual([])
  })

  it('export/**、dxf/**、plot/dxf/** 不反向依赖 editor/page/grid/canvas', () => {
    const violations = PRODUCTION.filter(
      (file) =>
        rel(file).startsWith('export/') ||
        rel(file).startsWith('dxf/') ||
        rel(file).startsWith('plot/dxf/'),
    ).flatMap((file) =>
      specifiers(file)
        .filter((spec) => UPPER_OF_EXPORT.test(spec))
        .map((spec) => `${rel(file)} -> ${spec}`),
    )
    expect(violations).toEqual([])
  })

  it('plot/ 之外只能经 ./plot 入口引用内核，禁止深路径（含测试）', () => {
    const all = walk(MODULE_ROOT).filter((file) => /\.(ts|vue)$/.test(file))
    const violations = all
      .filter((file) => !file.startsWith(`${PLOT_ROOT}${path.sep}`))
      .flatMap((file) =>
        specifiers(file)
          .filter((spec) => spec.startsWith('.'))
          .map((spec) => ({ spec, target: path.resolve(path.dirname(file), spec) }))
          .filter(
            ({ target }) =>
              target !== PLOT_ROOT &&
              target !== PLOT_ENTRY &&
              target.startsWith(`${PLOT_ROOT}${path.sep}`),
          )
          .map(({ spec }) => `${path.relative(MODULE_ROOT, file)} -> ${spec}`),
      )
    expect(violations).toEqual([])
  })

  it('schema 只有 schema/ 一份：旧的 TS 副本、根 JSON 与 docs 副本都不存在', () => {
    expect(existsSync(path.join(MODULE_ROOT, 'sheetTemplate.ts'))).toBe(false)
    expect(existsSync(path.join(MODULE_ROOT, 'sheetTemplateSchema.ts'))).toBe(false)
    expect(existsSync(path.join(MODULE_ROOT, 'sheetTemplate.schema.json'))).toBe(false)
    expect(existsSync(path.join(process.cwd(), 'docs/assets/sheet-template.schema.json'))).toBe(
      false,
    )
    const schema = JSON.parse(
      readFileSync(path.join(MODULE_ROOT, 'schema', 'sheetTemplate.schema.json'), 'utf8'),
    ) as { $id?: string; required?: string[] }
    expect(schema.$id).toBe('https://dlslab.cn/schemas/sheet-template.schema.json')
  })
})

/** 已知的零引用导出；删掉一个就从这里删一个，最终为空。 */
const KNOWN_UNREFERENCED_EXPORTS = new Set<string>([])

describe('架构守卫 · 死导出', () => {
  it('运行时导出必须有本文件之外的消费者（类型导出不计）', () => {
    const roots = ['src', 'e2e', 'scripts']
      .map((name) => path.join(process.cwd(), name))
      .filter((dir) => existsSync(dir))
    const everything = roots
      .flatMap((root) => walk(root))
      .filter((file) => /\.(ts|vue|mjs|js)$/.test(file))
      .filter((file) => !file.includes(`${path.sep}node_modules${path.sep}`))

    const sources = new Map<string, string>()
    for (const file of everything) sources.set(file, readFileSync(file, 'utf8'))

    const violations: string[] = []
    for (const file of PRODUCTION) {
      const source = sources.get(file) ?? ''
      const names = [
        ...source.matchAll(/export\s+(?:async\s+)?(?:const|let|function|class)\s+(\w+)/g),
      ]
        .map((match) => match[1]!)
        .filter((name) => !KNOWN_UNREFERENCED_EXPORTS.has(`${rel(file)}:${name}`))

      for (const name of names) {
        const pattern = new RegExp(`\\b${name}\\b`)
        const consumed = [...sources.entries()].some(
          ([other, text]) => other !== file && pattern.test(text),
        )
        if (!consumed) violations.push(`${rel(file)}:${name}`)
      }
    }

    expect(violations).toEqual([])
  })
})
