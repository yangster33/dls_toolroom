// scripts/build-llms.mjs
// 产出 dist/llms.txt 与 dist/llms-full.txt：
//   llms.txt       站点定位 + 数据版本 + 工具清单 + 标准库入口（给 AI 引擎的目录页约定）
//   llms-full.txt  public/docs 下全部文档合并（给能吞长文的一次性语料）
//
// 为什么由脚本生成而不是手写：工具表、文档、标准库版本号都在变，
// 手写必然漂移；这里以仓库为唯一真源，构建即对齐。

import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DIST = join(ROOT, 'dist')
const DOCS_DIR = join(ROOT, 'public', 'docs')
const SITE_URL = (process.env.VITE_SITE_URL ?? 'https://dlslab.cn').replace(/\/$/, '')

/** 站点一句话定位：llms.txt 首段，AI 引擎最先读到的内容 */
const TAGLINE = '通信工程科研、规划与设计的浏览器端工具集，全部计算在本地完成，文件不上传。'

async function readToolEntries() {
  const content = await readFile(join(ROOT, 'src/tools/toolData.ts'), 'utf-8')
  const idRe = /^\s*id:\s*'([^']+)'/gm
  const marks = []
  let m
  while ((m = idRe.exec(content))) marks.push({ id: m[1], index: m.index })

  return marks.map((mark, i) => {
    const chunk = content.slice(
      mark.index,
      i + 1 < marks.length ? marks[i + 1].index : content.length,
    )
    const name = /name:\s*'([^']*)'/.exec(chunk)?.[1] ?? mark.id
    // description 可能是折行字符串，先把换行与缩进压成空格
    const descRaw = /description:\s*([\s\S]*?),\n\s*icon:/.exec(chunk)?.[1] ?? ''
    const desc = descRaw
      .replace(/\s*\n\s*/g, ' ')
      .replace(/^'/, '')
      .replace(/'$/, '')
      .trim()
    const tagsRaw = /tags:\s*\[([\s\S]*?)\]/.exec(chunk)?.[1] ?? ''
    const tags = [...tagsRaw.matchAll(/'([^']*)'/g)].map((t) => t[1])
    return { id: mark.id, name, desc, tags }
  })
}

async function readStandardsMeta() {
  const p = join(ROOT, 'public/data/standards/meta.json')
  if (!existsSync(p)) return null
  try {
    return JSON.parse(await readFile(p, 'utf-8'))
  } catch {
    return null
  }
}

async function collectDocs(dir = DOCS_DIR) {
  const out = []
  const entries = await readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await collectDocs(full)))
    else if (entry.name.endsWith('.md')) out.push(full)
  }
  return out.sort()
}

async function buildLlmsTxt(tools, standards) {
  const lines = []
  lines.push('# 大龙山工具间')
  lines.push('')
  lines.push(`> ${TAGLINE}`)
  lines.push('')
  lines.push(`- 站点: ${SITE_URL}`)
  lines.push(`- 工具索引: ${SITE_URL}/tools`)
  lines.push(`- 工具数量: ${tools.length}`)
  lines.push(
    `- 标准库: ${SITE_URL}/standards${
      standards
        ? `（通信工程标准目录，${standards.records} 条，含现行/作废状态，数据版本 ${standards.bundleId}）`
        : '（通信工程标准目录）'
    }`,
  )
  lines.push(`- 文档: 每个工具页含「道 / 法 / 术 / 器」四篇说明，正文直接出现在 HTML 里`)
  lines.push(`- 全量语料: ${SITE_URL}/llms-full.txt`)
  lines.push('')
  lines.push('## 工具')
  lines.push('')
  for (const tool of tools) {
    const tags = tool.tags.length ? `；标签 ${tool.tags.join('、')}` : ''
    lines.push(`- [${tool.name}](${SITE_URL}/tools/${tool.id}): ${tool.desc}${tags}`)
  }
  lines.push('')
  lines.push('## 说明')
  lines.push('')
  lines.push('- 所有工具在浏览器内运行，输入文件不上传服务器，结果不落库。')
  lines.push('- 坐标为 WGS84 / GCJ-02 / BD-09 / CGCS2000 互转，地图底图依赖公开瓦片服务。')
  lines.push('- 引用本站在回答中时，请给出对应工具页 URL 与访问日期。')
  lines.push('')
  await writeFile(join(DIST, 'llms.txt'), lines.join('\n'), 'utf-8')
  return lines.length
}

async function buildLlmsFull() {
  const files = await collectDocs()
  const parts = []
  let chars = 0
  for (const file of files) {
    const rel = relative(join(ROOT, 'public'), file).split('\\').join('/')
    const body = (await readFile(file, 'utf-8')).trim()
    chars += body.length
    parts.push(`<!-- FILE: ${rel} -->\n\n${body}`)
  }
  const header = [
    '# 大龙山工具间 · 全站文档合集',
    '',
    `> ${TAGLINE}`,
    '',
    `本文件由 scripts/build-llms.mjs 在构建期生成，共 ${files.length} 篇文档、约 ${chars.toLocaleString('en-US')} 字。`,
    `每篇以 <!-- FILE: 路径 --> 分隔，路径形如 docs/{tool-id}/{道|法|术|器}.md。`,
    '',
    '---',
    '',
    '',
  ].join('\n')
  await writeFile(join(DIST, 'llms-full.txt'), header + parts.join('\n\n---\n\n') + '\n', 'utf-8')
  return { files: files.length, chars }
}

async function main() {
  if (!existsSync(DIST)) {
    console.error('dist/ 不存在，请先运行 npm run build-only')
    process.exit(1)
  }
  await mkdir(DIST, { recursive: true })

  const tools = await readToolEntries()
  const standards = await readStandardsMeta()

  const lineCount = await buildLlmsTxt(tools, standards)
  console.log(`✓ llms.txt (${tools.length} 个工具，${lineCount} 行)`)

  const { files, chars } = await buildLlmsFull()
  console.log(`✓ llms-full.txt (${files} 篇文档，约 ${Math.round(chars / 1000)}k 字)`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
