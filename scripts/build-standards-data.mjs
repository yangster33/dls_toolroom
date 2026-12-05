#!/usr/bin/env node
/**
 * 标准库静态数据构建器。
 *
 * 输入：pipeline 的 bundle 目录（manifest.json + standards.enriched.jsonl + taxonomy.json）
 * 输出：public/data/standards/{meta.json, core.<hash>.json, taxonomy.<hash>.json, details/<hash>/0..f.json}
 *
 * 设计约束：
 * - 构建前校验 manifest（schema / assertions / sha256 / 记录数），任何一项不符拒绝发布；
 * - 输出按内容 hash 命名，方便 CDN 长缓存；
 * - meta.json 最后写，避免前端读到半成品；
 * - 产物有 gzip 体积预算，超限直接失败；
 * - --check 只校验已有产物，不重建。
 *
 * 用法：
 *   node scripts/build-standards-data.mjs --source "F:/.../20261113-140000-80efd2"
 *   node scripts/build-standards-data.mjs --check
 */

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_OUT = path.join(ROOT, 'public', 'data', 'standards')

const SHARD_COUNT = 16
const BUDGETS = {
  coreGzip: 1.8 * 1024 * 1024,
  shardGzip: 400 * 1024,
  taxonomyGzip: 100 * 1024,
  totalGzip: 3.6 * 1024 * 1024,
}

const STATUS_VALUES = new Set(['现行', '作废', '被代替', '未生效', '废止', '未知'])
const LEVEL_VALUES = new Set([
  '国家标准',
  '行业标准',
  '团体标准',
  '地方标准',
  '企业标准',
  '国际标准',
  '其他',
])
const NATURE_VALUES = new Set(['强制性', '推荐性', '指导性', '未知'])
const KIND_VALUES = new Set(['标准', '修改单'])
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function parseArgs(argv) {
  const args = { source: '', out: DEFAULT_OUT, check: false, prune: false }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--source') args.source = argv[++i] ?? ''
    else if (token === '--out') args.out = path.resolve(ROOT, argv[++i] ?? '')
    else if (token === '--check') args.check = true
    else if (token === '--prune') args.prune = true
    else if (token === '--help' || token === '-h') {
      console.log(
        '用法: node scripts/build-standards-data.mjs --source <bundle 目录> [--out <输出目录>] [--prune]',
      )
      console.log('      node scripts/build-standards-data.mjs --check [--out <输出目录>]')
      process.exit(0)
    } else {
      throw new Error(`未知参数: ${token}`)
    }
  }
  if (!args.check && !args.source) {
    args.source = process.env.STANDARDS_BUNDLE ?? ''
  }
  return args
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex')
}

/** 与 pipeline 的 taxonomy_hash 对齐：键排序、无空白、数组保序。 */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

function canonicalSha256(value) {
  return sha256(canonicalJson(value))
}

function gzipBytes(text) {
  return zlib.gzipSync(Buffer.from(text, 'utf8')).length
}

function asString(value) {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
}

function asStringArray(value) {
  if (!Array.isArray(value)) return []
  return value.map((item) => asString(item)).filter((item) => item.length > 0)
}

function asNumberOrNull(value) {
  const number = typeof value === 'number' ? value : Number.parseInt(asString(value), 10)
  return Number.isFinite(number) ? number : null
}

function asDateOrNull(value) {
  const text = asString(value)
  return DATE_RE.test(text) ? text : null
}

function uniq(items) {
  return [...new Set(items)]
}

function shardOf(sourceId) {
  const first = sourceId.slice(0, 1).toLowerCase()
  if (/^[0-9a-f]$/.test(first)) return first
  const digest = crypto.createHash('sha1').update(sourceId).digest('hex')
  return digest.slice(0, 1)
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function verifyFile(file, expected) {
  if (!fs.existsSync(file)) throw new Error(`缺少文件: ${file}`)
  const buffer = fs.readFileSync(file)
  const digest = crypto.createHash('sha256').update(buffer).digest('hex')
  if (expected.sha256 && expected.sha256 !== digest) {
    throw new Error(
      `${path.basename(file)} sha256 不匹配（期望 ${expected.sha256.slice(0, 12)}…，实际 ${digest.slice(0, 12)}…）`,
    )
  }
  if (typeof expected.bytes === 'number' && expected.bytes !== buffer.byteLength) {
    throw new Error(
      `${path.basename(file)} 字节数不匹配（期望 ${expected.bytes}，实际 ${buffer.byteLength}）`,
    )
  }
  return buffer
}

function verifyBundle(sourceDir) {
  const manifestPath = path.join(sourceDir, 'manifest.json')
  if (!fs.existsSync(manifestPath)) throw new Error(`找不到 manifest.json: ${manifestPath}`)
  const manifest = readJson(manifestPath)

  if (manifest.bundle_schema !== '1.0') {
    throw new Error(`不支持的 bundle_schema: ${String(manifest.bundle_schema)}`)
  }
  if (!Array.isArray(manifest.assertions) || manifest.assertions.some((item) => !item.passed)) {
    throw new Error('bundle 存在未通过的断言，拒绝构建')
  }
  if (!manifest.files || !manifest.files['standards.enriched.jsonl']) {
    throw new Error('manifest.files 缺少 standards.enriched.jsonl')
  }

  for (const [name, info] of Object.entries(manifest.files)) {
    verifyFile(path.join(sourceDir, name), info)
  }

  const jsonlPath = path.join(sourceDir, 'standards.enriched.jsonl')
  const lines = fs
    .readFileSync(jsonlPath, 'utf8')
    .split('\n')
    .filter((line) => line.trim())
  const expectedRecords = manifest.files['standards.enriched.jsonl'].records
  if (typeof expectedRecords === 'number' && lines.length !== expectedRecords) {
    throw new Error(`记录数不匹配（manifest ${expectedRecords}，实际 ${lines.length}）`)
  }

  const reviewPath = path.join(sourceDir, 'review.csv')
  if (fs.existsSync(reviewPath)) {
    const reviewRows =
      fs
        .readFileSync(reviewPath, 'utf8')
        .split('\n')
        .filter((line) => line.trim()).length - 1
    if (manifest.counts?.review !== reviewRows) {
      throw new Error(
        `review.csv 行数不匹配（manifest ${manifest.counts?.review}，实际 ${reviewRows}）`,
      )
    }
  }

  return { manifest, lines }
}

function loadTaxonomy(sourceDir, manifest) {
  const taxonomyPath = path.join(sourceDir, 'taxonomy.json')
  const taxonomy = readJson(taxonomyPath)
  if (
    !Array.isArray(taxonomy.axes) ||
    !Array.isArray(taxonomy.specialties) ||
    !Array.isArray(taxonomy.tags)
  ) {
    throw new Error('taxonomy.json 结构不完整')
  }
  const tagKeys = new Set()
  for (const tag of taxonomy.tags) {
    const axis = asString(tag.axis)
    const slug = asString(tag.slug)
    if (!axis || !slug) throw new Error(`taxonomy 标签缺少 axis/slug: ${JSON.stringify(tag)}`)
    const key = `${axis}:${slug}`
    if (tagKeys.has(key)) throw new Error(`taxonomy 标签重复: ${key}`)
    tagKeys.add(key)
  }
  const specialtyPaths = new Set()
  for (const specialty of taxonomy.specialties) {
    const specialtyPath = asString(specialty.path)
    if (!specialtyPath) throw new Error('taxonomy 专业缺少 path')
    if (specialtyPaths.has(specialtyPath)) throw new Error(`taxonomy 专业重复: ${specialtyPath}`)
    specialtyPaths.add(specialtyPath)
  }
  return {
    taxonomy,
    tagKeys,
    specialtyPaths,
    taxonomyHash: canonicalSha256(taxonomy),
    manifestTaxonomyHash: manifest.taxonomy_hash,
  }
}

function buildRecords(lines, taxonomyInfo) {
  const { tagKeys, specialtyPaths } = taxonomyInfo
  const core = []
  const detailsByShard = new Map(
    Array.from({ length: SHARD_COUNT }, (_, i) => [i.toString(16), []]),
  )
  const seenIds = new Set()
  const seenCodes = new Set()
  const axisOrder = new Map(taxonomyInfo.taxonomy.axes.map((axis, index) => [axis.id, index]))

  for (const [lineNo, line] of lines.entries()) {
    let record
    try {
      record = JSON.parse(line)
    } catch (error) {
      throw new Error(`第 ${lineNo + 1} 行 JSON 解析失败: ${error.message}`)
    }

    const id = asString(record.source_id)
    if (!id) throw new Error(`第 ${lineNo + 1} 行缺少 source_id`)
    if (seenIds.has(id)) throw new Error(`source_id 重复: ${id}`)
    seenIds.add(id)

    const code = asString(record.code)
    const codeNorm = asString(record.code_norm) || code.replace(/[\s\-/.]/g, '').toUpperCase()
    const kind = KIND_VALUES.has(record.kind) ? record.kind : '标准'
    const codeKey = `${codeNorm}|${kind}`
    if (seenCodes.has(codeKey)) throw new Error(`code_norm + kind 重复: ${codeKey}（${code}）`)
    seenCodes.add(codeKey)

    const status = STATUS_VALUES.has(record.status) ? record.status : '未知'
    const level = LEVEL_VALUES.has(record.level) ? record.level : '其他'
    const nature = NATURE_VALUES.has(record.nature) ? record.nature : '未知'

    const specs = uniq(
      (Array.isArray(record.specialties) ? record.specialties : [])
        .map((item) => asString(item?.path))
        .filter((item) => item.length > 0),
    )
    for (const specialtyPath of specs) {
      if (!specialtyPaths.has(specialtyPath)) {
        throw new Error(`记录 ${id} 引用了不存在的专业: ${specialtyPath}`)
      }
    }
    const primary = (record.specialties ?? []).find((item) => item?.primary)
    const primarySpec = asString(primary?.path) || specs[0] || null

    const tags = uniq(
      (Array.isArray(record.tags) ? record.tags : [])
        .map((item) => `${asString(item?.axis)}:${asString(item?.slug)}`)
        .filter((key) => key !== ':'),
    )
    for (const key of tags) {
      if (!tagKeys.has(key)) throw new Error(`记录 ${id} 引用了不存在的标签: ${key}`)
    }
    tags.sort((a, b) => {
      const [axisA] = a.split(':')
      const [axisB] = b.split(':')
      return (axisOrder.get(axisA) ?? 99) - (axisOrder.get(axisB) ?? 99) || a.localeCompare(b)
    })

    const row = {
      id,
      code,
      codeNorm,
      title: asString(record.title_cn),
      titleEn: asString(record.title_en),
      status,
      level,
      nature,
      domain: asString(record.domain),
      typeCode: asString(record.type_code),
      typeName: asString(record.type_name),
      year: asNumberOrNull(record.year),
      issued: asDateOrNull(record.issued_date),
      effective: asDateOrNull(record.effective_date),
      abolished: asDateOrNull(record.abolished_date),
      ccs: asString(record.ccs_code),
      ccsName: asString(record.ccs_name),
      ics: asString(record.ics_code),
      icsName: asString(record.ics_name),
      owner: asString(record.owner),
      pages: asNumberOrNull(record.pages),
      scope: asString(record.scope),
      specs,
      primarySpec,
      tags,
      review: uniq(asStringArray(record.review_reasons)),
      flags: uniq(asStringArray(record.cleanup_flags)),
      kind,
      parentCode: asString(record.parent_code) || null,
      shard: shardOf(id),
      detailFetched: Boolean(record.detail_fetched),
    }
    core.push(row)

    const relations = record.relations ?? {}
    const detail = {
      id,
      ccsList: asStringArray(record.ccs_list),
      icsList: asStringArray(record.ics_list),
      ccsNames: asStringArray(record.ccs_name_list),
      icsNames: asStringArray(record.ics_name_list),
      draftingUnits: asStringArray(record.drafting_units),
      drafters: asStringArray(record.drafters),
      relations: {
        replaces: asStringArray(relations.replaces ?? record.replaces),
        replacedBy: asStringArray(relations.replaced_by ?? record.replaced_by),
        references: asStringArray(relations.references ?? record.references),
      },
      formats: (Array.isArray(record.formats) ? record.formats : []).map((format) => ({
        lang: asString(format?.lang),
        langId: asString(format?.lang_id),
        spec: asString(format?.spec),
        payload: asString(format?.payload),
      })),
      adopted: asStringArray(record.adopted),
      mergedFrom: asStringArray(record.merged_from),
      country: asString(record.country),
      detailState: asString(record.detail_state),
      firstSeenAt: asString(record.first_seen_at) || null,
      lastSeenAt: asString(record.last_seen_at) || null,
      fetchedAt: asString(record.fetched_at) || null,
    }
    detailsByShard.get(row.shard).push(detail)
  }

  core.sort((a, b) => {
    if (a.codeNorm !== b.codeNorm) return a.codeNorm < b.codeNorm ? -1 : 1
    if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
  for (const list of detailsByShard.values()) {
    list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  }

  return { core, detailsByShard }
}

function distribution(rows, key) {
  const result = {}
  for (const row of rows) {
    const value = row[key]
    if (value === '' || value == null) continue
    result[value] = (result[value] ?? 0) + 1
  }
  return result
}

function writeFileAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.tmp-${process.pid}`
  fs.writeFileSync(temp, text)
  fs.renameSync(temp, file)
}

function fileInfo(relativeName, text) {
  return {
    name: relativeName,
    sha256: sha256(text),
    bytes: Buffer.byteLength(text),
    gzipBytes: gzipBytes(text),
  }
}

function build(args) {
  const sourceDir = path.resolve(args.source)
  const outDir = args.out
  const { manifest, lines } = verifyBundle(sourceDir)
  const taxonomyInfo = loadTaxonomy(sourceDir, manifest)
  if (
    taxonomyInfo.manifestTaxonomyHash &&
    taxonomyInfo.manifestTaxonomyHash !== taxonomyInfo.taxonomyHash
  ) {
    throw new Error(
      `taxonomy_hash 不匹配（manifest ${taxonomyInfo.manifestTaxonomyHash.slice(0, 12)}…，实际 ${taxonomyInfo.taxonomyHash.slice(0, 12)}…）`,
    )
  }

  const { core, detailsByShard } = buildRecords(lines, taxonomyInfo)
  if (manifest.counts?.records && core.length !== manifest.counts.records) {
    throw new Error(`成品记录数不匹配（manifest ${manifest.counts.records}，实际 ${core.length}）`)
  }

  const hash8 = manifest.content_hash.slice(0, 8)
  const coreText = JSON.stringify(core)
  const taxonomyText = JSON.stringify(taxonomyInfo.taxonomy)

  const coreName = `core.${hash8}.json`
  const taxonomyName = `taxonomy.${hash8}.json`
  const detailDirName = path.posix.join('details', hash8)
  const coreInfo = fileInfo(coreName, coreText)
  const taxonomyInfoOut = fileInfo(taxonomyName, taxonomyText)

  if (coreInfo.gzipBytes > BUDGETS.coreGzip) {
    throw new Error(
      `core gzip ${(coreInfo.gzipBytes / 1024 / 1024).toFixed(2)}MB 超出预算 ${(BUDGETS.coreGzip / 1024 / 1024).toFixed(2)}MB`,
    )
  }
  if (taxonomyInfoOut.gzipBytes > BUDGETS.taxonomyGzip) {
    throw new Error(`taxonomy gzip 超出预算`)
  }

  const detailInfos = []
  for (const [shard, details] of detailsByShard) {
    const relativeName = path.posix.join(detailDirName, `${shard}.json`)
    const text = JSON.stringify(details)
    const info = fileInfo(relativeName, text)
    if (info.gzipBytes > BUDGETS.shardGzip) {
      throw new Error(`详情分片 ${shard} gzip ${(info.gzipBytes / 1024).toFixed(0)}KB 超出预算`)
    }
    detailInfos.push({ shard, count: details.length, ...info })
  }
  detailInfos.sort((a, b) => a.shard.localeCompare(b.shard))

  const totalGzip =
    coreInfo.gzipBytes +
    taxonomyInfoOut.gzipBytes +
    detailInfos.reduce((sum, item) => sum + item.gzipBytes, 0)
  if (totalGzip > BUDGETS.totalGzip) {
    throw new Error(
      `数据包 gzip 总量 ${(totalGzip / 1024 / 1024).toFixed(2)}MB 超出预算 ${(BUDGETS.totalGzip / 1024 / 1024).toFixed(2)}MB`,
    )
  }

  const meta = {
    schema: 1,
    bundleId: manifest.bundle_id,
    contentHash: manifest.content_hash,
    ruleset: manifest.ruleset,
    generatedAt: manifest.created_at,
    source: {
      file: manifest.source?.file ?? 'standards.jsonl',
      sha256: manifest.source?.sha256 ?? '',
      records: manifest.source?.records ?? null,
      gapsTotal: manifest.source?.gaps_total ?? null,
    },
    records: core.length,
    counts: {
      withTags: core.filter((row) => row.tags.length > 0).length,
      review: core.filter((row) => row.review.length > 0).length,
      noTags: core.filter((row) => row.tags.length === 0).length,
      statuses: distribution(core, 'status'),
      levels: distribution(core, 'level'),
      natures: distribution(core, 'nature'),
      domains: distribution(core, 'domain'),
    },
    files: {
      core: coreInfo,
      taxonomy: taxonomyInfoOut,
      details: detailInfos,
    },
  }

  fs.mkdirSync(outDir, { recursive: true })
  writeFileAtomic(path.join(outDir, coreName), coreText)
  writeFileAtomic(path.join(outDir, taxonomyName), taxonomyText)
  for (const [shard, details] of detailsByShard) {
    writeFileAtomic(path.join(outDir, detailDirName, `${shard}.json`), JSON.stringify(details))
  }
  const metaText = `${JSON.stringify(meta, null, 2)}\n`
  writeFileAtomic(path.join(outDir, 'meta.json'), metaText)

  if (args.prune) {
    prune(outDir, meta)
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        bundle: meta.bundleId,
        records: meta.records,
        core: `${coreName}（${(coreInfo.bytes / 1024 / 1024).toFixed(2)}MB / gzip ${(coreInfo.gzipBytes / 1024).toFixed(0)}KB）`,
        taxonomy: `${taxonomyName}（gzip ${(taxonomyInfoOut.gzipBytes / 1024).toFixed(0)}KB）`,
        details: `${detailInfos.length} shards（gzip ${(detailInfos.reduce((sum, item) => sum + item.gzipBytes, 0) / 1024).toFixed(0)}KB）`,
        totalGzip: `${(totalGzip / 1024 / 1024).toFixed(2)}MB`,
      },
      null,
      2,
    ),
  )
}

function prune(outDir, meta) {
  const keep = new Set([meta.files.core.name, meta.files.taxonomy.name])
  const keepDetailDirs = new Set()
  for (const item of meta.files.details) {
    keep.add(item.name)
    keepDetailDirs.add(path.posix.dirname(item.name))
  }
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (
      entry.isFile() &&
      /^(core|taxonomy)\.[0-9a-f]{8}\.json$/.test(entry.name) &&
      !keep.has(entry.name)
    ) {
      fs.rmSync(path.join(outDir, entry.name), { force: true })
    }
  }
  const detailRoot = path.join(outDir, 'details')
  if (fs.existsSync(detailRoot)) {
    for (const entry of fs.readdirSync(detailRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !keepDetailDirs.has(path.posix.join('details', entry.name))) {
        fs.rmSync(path.join(detailRoot, entry.name), { recursive: true, force: true })
      }
    }
  }
}

function check(args) {
  const outDir = args.out
  const metaPath = path.join(outDir, 'meta.json')
  if (!fs.existsSync(metaPath)) throw new Error(`找不到 ${metaPath}`)
  const meta = readJson(metaPath)
  if (meta.schema !== 1) throw new Error(`不支持的 meta.schema: ${String(meta.schema)}`)

  const verify = (info) => {
    const file = path.join(outDir, info.name)
    const buffer = fs.readFileSync(file)
    const digest = crypto.createHash('sha256').update(buffer).digest('hex')
    if (digest !== info.sha256) throw new Error(`${info.name} sha256 不匹配`)
    if (buffer.byteLength !== info.bytes) throw new Error(`${info.name} 字节数不匹配`)
    return JSON.parse(buffer.toString('utf8'))
  }

  const core = verify(meta.files.core)
  const taxonomy = verify(meta.files.taxonomy)
  if (!Array.isArray(core) || core.length !== meta.records) {
    throw new Error(`core 记录数不匹配（meta ${meta.records}，实际 ${core.length}）`)
  }
  if (!Array.isArray(taxonomy.tags) || !Array.isArray(taxonomy.specialties)) {
    throw new Error('taxonomy 结构不完整')
  }
  const ids = new Set()
  const codes = new Set()
  const tagKeys = new Set(taxonomy.tags.map((tag) => `${tag.axis}:${tag.slug}`))
  const specialtyPaths = new Set(taxonomy.specialties.map((item) => item.path))
  for (const row of core) {
    if (ids.has(row.id)) throw new Error(`core source_id 重复: ${row.id}`)
    ids.add(row.id)
    const codeKey = `${row.codeNorm}|${row.kind}`
    if (codes.has(codeKey)) throw new Error(`core code_norm + kind 重复: ${codeKey}`)
    codes.add(codeKey)
    for (const key of row.tags)
      if (!tagKeys.has(key)) throw new Error(`${row.id} 标签不存在: ${key}`)
    for (const specialtyPath of row.specs)
      if (!specialtyPaths.has(specialtyPath))
        throw new Error(`${row.id} 专业不存在: ${specialtyPath}`)
  }

  let detailCount = 0
  const detailIds = new Set()
  for (const item of meta.files.details) {
    const details = verify(item)
    if (!Array.isArray(details) || details.length !== item.count) {
      throw new Error(`${item.name} 记录数不匹配`)
    }
    for (const detail of details) {
      if (detailIds.has(detail.id)) throw new Error(`详情 id 重复: ${detail.id}`)
      detailIds.add(detail.id)
    }
    detailCount += details.length
  }
  if (detailCount !== core.length)
    throw new Error(`详情总数 ${detailCount} 与 core ${core.length} 不匹配`)
  if (meta.counts.review !== core.filter((row) => row.review.length > 0).length) {
    throw new Error('meta.counts.review 与 core 不一致')
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        bundle: meta.bundleId,
        records: core.length,
        tags: taxonomy.tags.length,
        specialties: taxonomy.specialties.length,
        detailShards: meta.files.details.length,
      },
      null,
      2,
    ),
  )
}

try {
  const args = parseArgs(process.argv.slice(2))
  if (args.check) check(args)
  else build(args)
} catch (error) {
  console.error(`\n[standards:build] ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}
