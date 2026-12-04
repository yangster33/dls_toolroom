/**
 * 架构守卫（棘轮）：只拦「新增的」结构问题，不要求现在就修完。
 *
 * 背景见 docs/2026-11-20-tool28-architecture-review.md §2.1–2.4：
 * - model 层不应反向依赖 engine；
 * - 同名模块（types / geometry / support / floor）会让 import 靠猜；
 * - 首版 generator / simulatedAnnealing / planSvg / StageRail 已是死链。
 *
 * 这里用源码扫描而不是运行时断言：结构问题在编不过之前就能被发现，
 * 且修完一项后把对应 allowlist 删掉即可，不需要改断言逻辑。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.join(process.cwd(), 'src', 'tools', 'room_layout')

function walk(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

const PRODUCTION = walk(ROOT)
  .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
  .filter((file) => /\.(ts|vue)$/.test(file))

function rel(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join('/')
}

function specifiers(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  return [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1]!)
}

/** 已知的 model → engine 反向依赖；改掉一个就从这里删一个。 */
const KNOWN_MODEL_ENGINE_DEPS = new Set(['model/clearance.ts -> ../engine/room'])

describe('架构守卫 · 分层', () => {
  it('model/** 不新增对 engine/** 的依赖', () => {
    const violations = PRODUCTION.filter((file) => rel(file).startsWith('model/')).flatMap((file) =>
      specifiers(file)
        .filter((spec) => spec.includes('/engine/'))
        .map((spec) => `${rel(file)} -> ${spec}`),
    )

    const unexpected = violations.filter((violation) => !KNOWN_MODEL_ENGINE_DEPS.has(violation))
    expect(unexpected).toEqual([])
  })

  it('不再 import 首版死链（generator / simulatedAnnealing / planSvg / StageRail）', () => {
    const dead = new Set(['generator', 'simulatedAnnealing', 'planSvg', 'StageRail'])
    // 死链自身还会互相引用，等批次 1 整体删除；这里只看活代码有没有拉它们。
    const deadFiles = new Set([
      'generator.ts',
      'simulatedAnnealing.ts',
      'planSvg.ts',
      'ui/StageRail.vue',
    ])
    const hits = PRODUCTION.filter((file) => !deadFiles.has(rel(file))).flatMap((file) =>
      specifiers(file)
        .map((spec) => path.basename(spec).replace(/\.(ts|vue)$/, ''))
        .filter((name) => dead.has(name))
        .map((name) => `${rel(file)} -> ${name}`),
    )
    expect(hits).toEqual([])
  })
})

/** 已知的同名模块；重命名/合并后可以只留空集合。 */
const KNOWN_DUPLICATE_BASENAMES = new Set(['types', 'support', 'floor'])

describe('架构守卫 · 命名空间', () => {
  it('不新增同名模块（按 basename 计）', () => {
    const byName = new Map<string, string[]>()
    for (const file of PRODUCTION) {
      const name = path.basename(file).replace(/\.(ts|vue)$/, '')
      byName.set(name, [...(byName.get(name) ?? []), rel(file)])
    }

    const duplicates = [...byName.entries()].filter(([, files]) => files.length > 1)
    const unexpected = duplicates
      .map(([name]) => name)
      .filter((name) => !KNOWN_DUPLICATE_BASENAMES.has(name))
    expect(unexpected).toEqual([])
  })
})
