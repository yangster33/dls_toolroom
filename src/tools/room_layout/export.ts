/**
 * 从派生场景导出 SVG。交互画布用 Vue 组件渲染，导出用字符串，二者共享同一份 scene。
 */
import type { LayoutDoc, LayoutScene } from './model/types'
import type { Point } from './types'

export interface ExportOptions {
  labels?: boolean
  dimensions?: boolean
  titleBlock?: boolean
  trays?: boolean
  cables?: boolean
}

const COLORS: Record<string, string> = {
  cabinet: '#dbe7f3',
  power: '#f7c873',
  battery: '#9ad0c2',
  ac: '#b9c2ff',
  column: '#8b8b8b',
  feeder: '#e07a5f',
}

const CABLE_COLORS: Record<string, string> = {
  ac: '#e63946',
  dc: '#1d3557',
  fiber: '#2a9d8f',
  signal: '#8e44ad',
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => {
    switch (char) {
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '&':
        return '&amp;'
      case '"':
        return '&quot;'
      default:
        return '&apos;'
    }
  })
}

function pointsAttr(points: Point[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(' ')
}

function ringsPath(rings: Point[][]): string {
  return rings
    .filter((ring) => ring.length >= 3)
    .map((ring) => `M${ring.map((point) => `${point.x} ${point.y}`).join(' L')} Z`)
    .join(' ')
}

export function sceneToSvg(
  scene: LayoutScene,
  doc: LayoutDoc,
  options: ExportOptions = {},
): string {
  const opts = {
    labels: true,
    dimensions: true,
    titleBlock: true,
    trays: true,
    cables: true,
    ...options,
  }
  const { bbox } = scene
  const margin = 900
  const width = Math.max(1, bbox.width)
  const height = Math.max(1, bbox.height)
  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bbox.minX - margin} ${bbox.minY - margin} ${width + margin * 2} ${height + margin * 2 + 500}" width="1200" font-family="'Microsoft YaHei','Noto Sans SC',sans-serif">`,
  )
  parts.push(
    `<rect x="${bbox.minX - margin}" y="${bbox.minY - margin}" width="${width + margin * 2}" height="${height + margin * 2 + 500}" fill="#ffffff"/>`,
  )

  parts.push(`<g id="layer-room">`)
  parts.push(
    `<polygon points="${pointsAttr(scene.outline)}" fill="#fbfaf6" stroke="none"/>`,
  )
  parts.push(
    `<path d="${ringsPath([scene.wallOutline, scene.outline])}" fill="#d7d2c8" fill-rule="evenodd" stroke="#374151" stroke-width="30"/>`,
  )
  for (const hole of scene.holes) {
    parts.push(`<polygon points="${pointsAttr(hole)}" fill="#ffffff" stroke="#374151" stroke-width="20"/>`)
  }
  parts.push(`</g>`)

  if (scene.floor && scene.floor.kind !== 'none' && scene.floor.rings.length > 0) {
    parts.push(`<g id="layer-floor">`)
    parts.push(
      `<path d="${ringsPath(scene.floor.rings)}" fill="#94a3b8" fill-opacity="0.22" fill-rule="evenodd" stroke="#64748b" stroke-width="12"/>`,
    )
    for (const ring of scene.floor.cutRings) {
      parts.push(
        `<polygon points="${pointsAttr(ring)}" fill="#ffffff" fill-opacity="0.85" stroke="#94a3b8" stroke-width="12" stroke-dasharray="140 90"/>`,
      )
    }
    parts.push(`</g>`)
  }

  parts.push(`<g id="layer-stairs">`)
  for (const stair of scene.stairs) {
    const visible =
      stair.levelId === scene.activeLevelId ||
      stair.fromLevelId === scene.activeLevelId ||
      stair.toLevelId === scene.activeLevelId
    if (!visible) continue
    parts.push(
      `<rect x="${stair.rect.x}" y="${stair.rect.y}" width="${stair.rect.w}" height="${stair.rect.h}" fill="#eef2ff" stroke="#4f46e5" stroke-width="18"/>`,
    )
    parts.push(
      `<line x1="${stair.rect.x}" y1="${stair.rect.y}" x2="${stair.rect.x + stair.rect.w}" y2="${stair.rect.y + stair.rect.h}" stroke="#4f46e5" stroke-width="10"/>`,
    )
    if (opts.labels) {
      parts.push(
        `<text x="${stair.rect.x + stair.rect.w / 2}" y="${stair.rect.y + stair.rect.h / 2}" text-anchor="middle" dominant-baseline="middle" font-size="150" fill="#3730a3">${escapeXml(stair.label)}</text>`,
      )
    }
  }
  parts.push(`</g>`)

  parts.push(`<g id="layer-openings">`)
  const wallThickness = scene.levels.find((level) => level.id === scene.activeLevelId)?.wallThickness ?? 240
  for (const opening of scene.openings) {
    if (opening.levelId !== scene.activeLevelId) continue
    const height = Math.max(wallThickness, 120)
    parts.push(
      `<g transform="rotate(${opening.angle} ${opening.point.x} ${opening.point.y})">`,
    )
    parts.push(
      `<rect x="${opening.point.x - opening.width / 2}" y="${opening.point.y - height / 2}" width="${opening.width}" height="${height}" fill="#ffffff" stroke="#b45309" stroke-width="16"/>`,
    )
    parts.push(`</g>`)
    if (opts.labels) {
      parts.push(
        `<text x="${opening.point.x}" y="${opening.point.y - height / 2 - 60}" text-anchor="middle" font-size="130" fill="#92400e">${escapeXml(opening.label)}</text>`,
      )
    }
  }
  parts.push(`</g>`)

  parts.push(`<g id="layer-grid" opacity="0.3">`)
  for (let x = Math.ceil(bbox.minX / 6000) * 6000; x < bbox.maxX; x += 6000) {
    parts.push(
      `<line x1="${x}" y1="${bbox.minY}" x2="${x}" y2="${bbox.maxY}" stroke="#9ca3af" stroke-width="12" stroke-dasharray="120 120"/>`,
    )
  }
  for (let y = Math.ceil(bbox.minY / 6000) * 6000; y < bbox.maxY; y += 6000) {
    parts.push(
      `<line x1="${bbox.minX}" y1="${y}" x2="${bbox.maxX}" y2="${y}" stroke="#9ca3af" stroke-width="12" stroke-dasharray="120 120"/>`,
    )
  }
  parts.push(`</g>`)

  parts.push(`<g id="layer-rows">`)
  for (const row of scene.rows) {
    const transform =
      Math.abs(row.angle) < 1e-6 ? '' : ` transform="rotate(${row.angle} ${row.x} ${row.y})"`
    parts.push(`<g${transform}>`)
    parts.push(
      `<rect x="${row.x}" y="${row.y}" width="${row.length}" height="${row.depth}" fill="none" stroke="#94a3b8" stroke-width="14" stroke-dasharray="80 60"/>`,
    )
    if (opts.labels) {
      parts.push(
        `<text x="${row.x + 40}" y="${row.y - 100}" font-size="180" font-weight="700" fill="#64748b">${escapeXml(row.label)}</text>`,
      )
    }
    parts.push(`</g>`)
  }
  parts.push(`</g>`)

  parts.push(`<g id="layer-equipment">`)
  for (const item of scene.equipment) {
    const cx = item.rect.x + item.rect.w / 2
    const cy = item.rect.y + item.rect.h / 2
    const transform =
      Math.abs(item.rotation) < 1e-6 ? '' : ` transform="rotate(${item.rotation} ${cx} ${cy})"`
    parts.push(`<g${transform}>`)
    parts.push(
      `<rect x="${item.rect.x}" y="${item.rect.y}" width="${item.rect.w}" height="${item.rect.h}" fill="${COLORS[item.kind] ?? '#e5e7eb'}" stroke="#374151" stroke-width="10" rx="20"/>`,
    )
    if (opts.labels) {
      parts.push(
        `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" font-size="170" fill="#111827">${escapeXml(item.label)}</text>`,
      )
    }
    parts.push(`</g>`)
  }
  parts.push(`</g>`)

  parts.push(`<g id="layer-manual-structure">`)
  for (const item of doc.items) {
    if (item.kind !== 'column' && item.kind !== 'keepout') continue
    parts.push(
      `<rect x="${item.rect.x}" y="${item.rect.y}" width="${item.rect.w}" height="${item.rect.h}" fill="${item.kind === 'column' ? '#8b8b8b' : '#f3f4f6'}" stroke="${item.kind === 'column' ? '#4b5563' : '#9ca3af'}" stroke-width="10" ${item.kind === 'keepout' ? 'stroke-dasharray="60 40"' : ''}/>`,
    )
  }
  parts.push(`</g>`)

  if (opts.trays) {
    parts.push(`<g id="layer-trays">`)
    for (const tray of scene.trays) {
      parts.push(
        `<polyline points="${pointsAttr(tray.points)}" fill="none" stroke="#b08968" stroke-width="${tray.width}" stroke-linecap="square" stroke-linejoin="round" opacity="0.78"/>`,
      )
    }
    parts.push(`</g>`)
  }

  if (opts.cables) {
    parts.push(`<g id="layer-cables" opacity="0.55">`)
    for (const cable of scene.cables) {
      parts.push(
        `<polyline points="${pointsAttr(cable.points)}" fill="none" stroke="${CABLE_COLORS[cable.kind] ?? '#64748b'}" stroke-width="24" stroke-linejoin="round"/>`,
      )
    }
    parts.push(`</g>`)
  }

  if (opts.dimensions) {
    parts.push(`<g id="layer-dimensions" fill="#374151" font-size="180">`)
    parts.push(
      `<line x1="${bbox.minX}" y1="${bbox.minY - 250}" x2="${bbox.maxX}" y2="${bbox.minY - 250}" stroke="#374151" stroke-width="10"/>`,
    )
    parts.push(
      `<text x="${bbox.minX + width / 2}" y="${bbox.minY - 330}" text-anchor="middle">${Math.round(width)} mm</text>`,
    )
    parts.push(
      `<line x1="${bbox.minX - 250}" y1="${bbox.minY}" x2="${bbox.minX - 250}" y2="${bbox.maxY}" stroke="#374151" stroke-width="10"/>`,
    )
    parts.push(
      `<text x="${bbox.minX - 330}" y="${bbox.minY + height / 2}" text-anchor="middle" transform="rotate(-90 ${bbox.minX - 330} ${bbox.minY + height / 2})">${Math.round(height)} mm</text>`,
    )
    parts.push(`</g>`)
  }

  if (opts.titleBlock) {
    parts.push(`<g id="layer-title" transform="translate(${bbox.minX} ${bbox.maxY + 200})">`)
    parts.push(
      `<rect x="0" y="0" width="${width}" height="420" fill="#ffffff" stroke="#374151" stroke-width="10"/>`,
    )
    parts.push(
      `<text x="40" y="100" font-size="220" font-weight="700" fill="#111827">通信机房平面方案 · ${escapeXml(doc.name)}</text>`,
    )
    parts.push(
      `<text x="40" y="230" font-size="150" fill="#4b5563">${Math.round(width)}×${Math.round(height)} mm · 机柜 ${scene.metrics.cabinetCount} 台 · 线缆 ${scene.metrics.cableLengthM.toFixed(1)} m · 走线架 ${scene.metrics.trayLengthM.toFixed(1)} m</text>`,
    )
    parts.push(
      `<text x="40" y="350" font-size="130" fill="#9ca3af">面积 ${(scene.area / 1e6).toFixed(1)} m² · 方案示意，需工程师复核</text>`,
    )
    parts.push(`</g>`)
  }

  parts.push(`</svg>`)
  return parts.join('')
}
