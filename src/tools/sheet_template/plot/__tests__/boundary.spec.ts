/**
 * 内核边界守卫：随内核一起走，下沉到 `shared/sheet/` 时不需要重写。
 *
 * 三条规则（对应 plan §6.1；第 2 条「外部只能经入口」在 b4 加到工具侧）：
 * 1. `plot/**` 只允许内核内部相对路径与 `@tarikjabiri/dxf`；
 * 2. 入口 `index.ts` 的导出面是固定清单，新增导出必须改守卫。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const PLOT = path.join(process.cwd(), 'src', 'tools', 'sheet_template', 'plot')
const ENTRY = path.join(PLOT, 'index.ts')

/** 内核允许的裸模块（第三方），其余一律禁止 */
const ALLOWED_BARE = new Set(['@tarikjabiri/dxf'])

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === '__tests__' || entry === '__snapshots__') continue
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|vue)$/.test(entry)) out.push(full)
  }
  return out
}

function rel(file: string): string {
  return path.relative(PLOT, file).split(path.sep).join('/')
}

function specifiers(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  const pattern = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g
  return [...source.matchAll(pattern)].map((match) => match[1]!)
}

const PRODUCTION = walk(PLOT)

describe('内核边界 · 依赖', () => {
  it('只允许内核内部相对路径与 @tarikjabiri/dxf', () => {
    const violations: string[] = []
    for (const file of PRODUCTION) {
      for (const spec of specifiers(file)) {
        if (spec.startsWith('.')) {
          const target = path.resolve(path.dirname(file), spec)
          if (target !== PLOT && !target.startsWith(`${PLOT}${path.sep}`)) {
            violations.push(`${rel(file)} -> ${spec}`)
          }
          continue
        }
        if (!ALLOWED_BARE.has(spec)) violations.push(`${rel(file)} -> ${spec}`)
      }
    }
    expect(violations).toEqual([])
  })

  it('不得 import vue（内核必须可脱离组件单测）', () => {
    const hits = PRODUCTION.flatMap((file) =>
      specifiers(file)
        .filter((spec) => spec === 'vue' || spec.startsWith('vue/'))
        .map((spec) => `${rel(file)} -> ${spec}`),
    )
    expect(hits).toEqual([])
  })
})

/** 入口导出面：9 组 / 43 个名字；改这里等于改对外契约 */
const PINNED_EXPORTS = [
  'DxfRenderOptions',
  'GridCell',
  'GridTrack',
  'LayoutCell',
  'LayoutLine',
  'LayoutRect',
  'LayoutShape',
  'LayoutText',
  'Margins',
  'Orientation',
  'PaperSize',
  'SHEET_PAGE_VERSION',
  'SheetDocument',
  'SheetLayout',
  'SheetPage',
  'SheetTemplate',
  'TextAlign',
  'TextVAlign',
  'TitleBlockCell',
  'TitleBlockGrid',
  'ValidationIssue',
  'ViewState',
  'aciColor',
  'buildSheetLayout',
  'contentAreaOf',
  'defaultMargins',
  'dxfTextHeight',
  'formatPaper',
  'frameLayerFor',
  'gridToAbsoluteCells',
  'isGroupVisible',
  'isLandscapeOnlyPaper',
  'measureTextWidth',
  'normalizePaperOrientation',
  'paperDimensions',
  'recommendedFontSizes',
  'resolveCellTypography',
  'resolveTitleBlockCells',
  'sheetToDxf',
  'sheetToDxfMulti',
  'snapToSeries',
  'textStylesFor',
  'toSheetPage',
]

/** 解析 `export { a, b as c } from` 与 `export const/function/class x` */
function exportedNames(source: string): string[] {
  const names: string[] = []
  for (const match of source.matchAll(/export\s+(?:type\s+)?\{([^}]+)\}/g)) {
    for (const raw of match[1]!.split(',')) {
      const name = raw
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)
        .pop()
        ?.trim()
      if (name) names.push(name)
    }
  }
  for (const match of source.matchAll(/export\s+(?:async\s+)?(?:const|function|class)\s+(\w+)/g)) {
    names.push(match[1]!)
  }
  return names.sort()
}

describe('内核出口 · 固定导出面', () => {
  it('index.ts 的导出与清单逐字一致', () => {
    expect(exportedNames(readFileSync(ENTRY, 'utf8'))).toEqual([...PINNED_EXPORTS].sort())
  })

  it('根目录只有 index.ts 一个入口，不允许第二个公开 barrel', () => {
    const rootBarrels = PRODUCTION.filter(
      (file) => path.dirname(file) === PLOT && path.basename(file) === 'index.ts',
    ).map(rel)
    expect(rootBarrels).toEqual(['index.ts'])
  })
})
