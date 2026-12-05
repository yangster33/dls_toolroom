#!/usr/bin/env node
/**
 * 消费端参考实现：把 tool27 导出的「图纸页」（dls.sheet-page）渲染成一张 SVG。
 *
 * 这是给其他画布（机房平面图、GIS 出图）照抄的最小闭环，做三件事：
 *   1. 图框 / 图签 / 纸张实体按**纸面 mm、scale 1** 原样绘制；
 *   2. 外部内容按 **1/scale** 缩放后放进 `contentArea`，越界用 clipPath 裁掉；
 *   3. 打印覆盖能力校验（内容区 × 比例 = 可容纳的世界尺寸），放不下时给建议比例。
 *
 * 用法：
 *   node scripts/sheet-page-preview.mjs sheet-A3-landscape.page.json \
 *     [--scale 50] [--world 12000x8000] [--out page.svg]
 *
 * 退出码：0 适配；1 内容放不下；2 输入不合法。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
if (!args[0] || args[0].startsWith('--')) {
  console.error(
    '用法：node scripts/sheet-page-preview.mjs <page.json> [--scale 50] [--world 12000x8000] [--out file.svg]',
  )
  process.exit(2)
}

const input = args[0]
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

const scale = Number(option('scale', '50'))
const [worldW, worldH] = option('world', '12000x8000').split('x').map(Number)
const outFile = option('out', `${path.basename(input, '.json')}.preview.svg`)

let page
try {
  page = JSON.parse(readFileSync(input, 'utf8'))
} catch (error) {
  console.error(`读取失败：${error.message}`)
  process.exit(2)
}

const problems = []
if (page.format !== 'dls.sheet-page')
  problems.push(`format 应为 dls.sheet-page，实际 ${page.format}`)
if (page.version !== 1) problems.push(`version 只支持 1，实际 ${page.version}`)
if (page.unit !== 'mm') problems.push(`unit 应为 mm，实际 ${page.unit}`)
if (page.axes !== 'y-down') problems.push(`axes 应为 y-down，实际 ${page.axes}`)
for (const key of ['paper', 'frame', 'titleBlock', 'contentArea', 'entities']) {
  if (!page[key]) problems.push(`缺少字段 ${key}`)
}
if (!Number.isFinite(scale) || scale <= 0) problems.push(`scale 非法：${scale}`)
if (!Number.isFinite(worldW) || !Number.isFinite(worldH)) problems.push('world 需形如 12000x8000')
if (problems.length) {
  console.error(`图纸页不合法：\n- ${problems.join('\n- ')}`)
  process.exit(2)
}

const { paper, frame, titleBlock, contentArea, entities } = page
const round = (value) => Math.round(value * 100) / 100
const mmToM = (value) => (value / 1000).toFixed(2)
const escapeXml = (value) =>
  String(value).replace(
    /[<>&"']/g,
    (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char],
  )

/* 内容能否放进内容区 */
const capacity = { w: contentArea.w * scale, h: contentArea.h * scale }
const fits = worldW <= capacity.w && worldH <= capacity.h
const suggested = [50, 100, 200, 250, 500, 1000].find(
  (candidate) => worldW <= contentArea.w * candidate && worldH <= contentArea.h * candidate,
)

/* 世界坐标 → 纸面：paper = (world - origin) / scale + placement */
const place = {
  x: contentArea.x + (contentArea.w - worldW / scale) / 2,
  y: contentArea.y + (contentArea.h - worldH / scale) / 2,
}

const parts = []
parts.push(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${paper.w}mm" height="${paper.h}mm" viewBox="0 0 ${paper.w} ${paper.h}" font-family="'Microsoft YaHei','Noto Sans SC',sans-serif">`,
)
parts.push(`<rect x="0" y="0" width="${paper.w}" height="${paper.h}" fill="#ffffff"/>`)

/* 1. 图框实体（纸面 mm，scale 1） */
parts.push('<g id="sheet-paper">')
for (const rect of entities.rects ?? []) {
  parts.push(
    `<rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}" fill="${rect.fill}" opacity="${rect.opacity ?? 1}"/>`,
  )
}
parts.push('</g>')
parts.push('<g id="sheet-lines">')
for (const line of entities.lines ?? []) {
  const dash = line.dash ? ` stroke-dasharray="${line.dash}"` : ''
  parts.push(
    `<line x1="${line.x1}" y1="${line.y1}" x2="${line.x2}" y2="${line.y2}" stroke="${line.color}" stroke-width="${line.width}"${dash} stroke-linecap="square"/>`,
  )
}
parts.push('</g>')
parts.push('<g id="sheet-texts">')
for (const text of entities.texts ?? []) {
  const anchor = text.anchor === 'left' ? 'start' : text.anchor === 'right' ? 'end' : 'middle'
  const baseline =
    text.baseline === 'top'
      ? 'text-before-edge'
      : text.baseline === 'bottom'
        ? 'text-after-edge'
        : 'middle'
  parts.push(
    `<text x="${text.x}" y="${text.y}" font-size="${text.fontSize}" fill="${text.color}" text-anchor="${anchor}" dominant-baseline="${baseline}" font-weight="${text.bold ? 700 : 400}">${escapeXml(text.text)}</text>`,
  )
}
parts.push('</g>')

/* 2. 外部内容：按 1/scale 缩放后放进内容区，超出内容区的部分裁掉 */
parts.push(
  `<clipPath id="content-clip"><rect x="${contentArea.x}" y="${contentArea.y}" width="${contentArea.w}" height="${contentArea.h}"/></clipPath>`,
)
parts.push('<g id="drawing-content" clip-path="url(#content-clip)">')
parts.push(
  '<g transform="translate(' +
    round(place.x) +
    ' ' +
    round(place.y) +
    ') scale(' +
    1 / scale +
    ')">',
)
parts.push(
  `<rect x="0" y="0" width="${worldW}" height="${worldH}" fill="#f5f7fa" stroke="${fits ? '#94a3b8' : '#dc2626'}" stroke-width="${0.5 * scale}"/>`,
)
for (let x = 1000; x < worldW; x += 1000) {
  parts.push(
    `<line x1="${x}" y1="0" x2="${x}" y2="${worldH}" stroke="#dbe2ea" stroke-width="${0.2 * scale}"/>`,
  )
}
for (let y = 1000; y < worldH; y += 1000) {
  parts.push(
    `<line x1="0" y1="${y}" x2="${worldW}" y2="${y}" stroke="#dbe2ea" stroke-width="${0.2 * scale}"/>`,
  )
}
parts.push('</g>')
parts.push(
  `<text x="${round(contentArea.x + contentArea.w / 2)}" y="${round(contentArea.y + 6)}" font-size="3.5" fill="${fits ? '#475569' : '#dc2626'}" text-anchor="middle">` +
    `1:${scale} · 内容 ${mmToM(worldW)}×${mmToM(worldH)} m · 内容区可容纳 ${mmToM(capacity.w)}×${mmToM(capacity.h)} m${fits ? '' : ' · 超出'}</text>`,
)
parts.push('</g>')
parts.push('</svg>')

writeFileSync(outFile, parts.join('\n'), 'utf8')

console.log(`图纸：${paper.w}×${paper.h} mm（纸面 mm / y 向下）`)
console.log(`图框：(${frame.x}, ${frame.y}) ${frame.w}×${frame.h} mm`)
console.log(`图签：(${titleBlock.x}, ${titleBlock.y}) ${titleBlock.w}×${titleBlock.h} mm`)
console.log(`内容区：(${contentArea.x}, ${contentArea.y}) ${contentArea.w}×${contentArea.h} mm`)
console.log(
  `实体：线 ${entities.lines?.length ?? 0} / 文字 ${entities.texts?.length ?? 0} / 矩形 ${entities.rects?.length ?? 0}`,
)
console.log(
  `1:${scale} 可容纳 ${mmToM(capacity.w)}×${mmToM(capacity.h)} m；内容 ${mmToM(worldW)}×${mmToM(worldH)} m → ${fits ? '适配' : '超出'}`,
)
console.log(`已写出：${outFile}`)

if (!fits) {
  console.error(
    `内容放不下。建议比例：${suggested ? `1:${suggested}` : '需要分幅（内容区再大也放不下）'}`,
  )
  process.exit(1)
}
