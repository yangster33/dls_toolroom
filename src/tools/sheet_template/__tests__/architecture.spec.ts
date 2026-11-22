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
 * 「零引用导出」检查推迟到 B3（model 拆分）启用：现在还有 PAPER_SIZES /
 * FONT_SIZE_TABLE / TEXT_HEIGHT_SERIES / BATCH_PAPER_ORDER 只在定义文件内部使用，
 * 以及 gridFromAbsolute / gridToAbsoluteCells / frameLayerFor 只被测试引用。
 * 等 B3 把常量搬进 model/paper.ts、工具函数搬进 grid/dxf 模块后，这些导出自然有跨文件消费者，
 * 那时启用检查可以让 allowlist 从空开始，而不是先挂 7 条豁免。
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
  const MODEL_LAYER = /(^|\/)(editor|page|grid|canvas|export|dxf)\//
  const UPPER_OF_EXPORT = /(^|\/)(editor|page|grid|canvas)\//

  it('model/** 不依赖 vue 与任何上层（目录出现后自动生效）', () => {
    const violations = PRODUCTION.filter((file) => rel(file).startsWith('model/')).flatMap(
      (file) =>
        specifiers(file)
          .filter((spec) => spec === 'vue' || spec.startsWith('vue/') || MODEL_LAYER.test(spec))
          .map((spec) => `${rel(file)} -> ${spec}`),
    )
    expect(violations).toEqual([])
  })

  it('export/** 与 dxf/** 不反向依赖 editor/page/grid/canvas', () => {
    const violations = PRODUCTION.filter(
      (file) => rel(file).startsWith('export/') || rel(file).startsWith('dxf/'),
    ).flatMap((file) =>
      specifiers(file)
        .filter((spec) => UPPER_OF_EXPORT.test(spec))
        .map((spec) => `${rel(file)} -> ${spec}`),
    )
    expect(violations).toEqual([])
  })
})
