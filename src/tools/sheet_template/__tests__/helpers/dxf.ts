/**
 * DXF 快照的归一化工具。
 *
 * `@tarikjabiri/dxf` 的输出对同一输入是逐字节稳定的（构造时 `Handle.clear()`，
 * 库内没有 Date / Math.random），所以可以直接快照；但句柄（组码 5）、
 * 所有者引用（330）和 `$HANDSEED` 会随实体数量/顺序变化，且对几何毫无意义，
 * 这里统一剔除，只保留「有语义的组码对」。
 */
export interface DxfSections {
  header: string[]
  classes: string[]
  tables: string[]
  blocks: string[]
  entities: string[]
  objects: string[]
  other: string[]
}

export interface DxfRecord {
  type: string
  values: Record<string, string>
}

/** 按 `(0, SECTION) … (0, ENDSEC)` 切段，返回每段的归一化组码对（`code|value`）。 */
export function dxfSections(text: string): DxfSections {
  const lines = text.split(/\r?\n/)
  while (lines.length && lines[lines.length - 1]!.trim() === '') lines.pop()

  const pairs: Array<[string, string]> = []
  for (let index = 0; index + 1 < lines.length; index += 2) {
    pairs.push([lines[index]!.trim(), lines[index + 1]!.trim()])
  }

  const sections: DxfSections = {
    header: [],
    classes: [],
    tables: [],
    blocks: [],
    entities: [],
    objects: [],
    other: [],
  }
  const buckets = sections as unknown as Record<string, string[]>
  let current: string[] | null = null

  for (let index = 0; index < pairs.length; index += 1) {
    const [code, value] = pairs[index]!
    if (code === '0' && value === 'SECTION') {
      const next = pairs[index + 1]
      const name = next && next[0] === '2' ? next[1]!.toLowerCase() : 'other'
      current = buckets[name] ?? sections.other
      index += 1
      continue
    }
    if (code === '0' && value === 'ENDSEC') {
      current = null
      continue
    }
    if (!current) continue
    // $HANDSEED 是「变量名 + 值」两个组码对，一起跳过
    if (code === '9' && value === '$HANDSEED') {
      index += 1
      continue
    }
    if (code === '5' || code === '330') continue
    current.push(`${code}|${value}`)
  }

  return sections
}

/** 把一段归一化组码对还原成实体记录（按 `0|类型` 切分）。 */
export function dxfRecords(section: string[]): DxfRecord[] {
  const records: DxfRecord[] = []
  let current: DxfRecord | null = null

  for (const entry of section) {
    const separator = entry.indexOf('|')
    if (separator < 0) continue
    const code = entry.slice(0, separator)
    const value = entry.slice(separator + 1)
    if (code === '0') {
      if (current) records.push(current)
      current = { type: value, values: {} }
      continue
    }
    if (!current) continue
    // 只保留首个值，够用于断言文本/字号/图层
    if (!(code in current.values)) current.values[code] = value
  }
  if (current) records.push(current)
  return records
}

export function countRecords(section: string[], type: string): number {
  return dxfRecords(section).filter((record) => record.type === type).length
}

/**
 * 按块名切分 BLOCKS 段，只保留内容（含 BLOCK/ENDBLK 边框）。
 * 用来剔除 `*Model_Space` / `*Paper_Space` 这类库内样板，让快照只反映本工具的实体。
 */
export function dxfBlocks(section: string[]): Record<string, string[]> {
  const blocks: Record<string, string[]> = {}
  let current: string[] | null = null
  let name: string | null = null

  for (const entry of section) {
    if (entry === '0|BLOCK') {
      current = []
      name = null
      continue
    }
    if (current && name === null && entry.startsWith('2|')) {
      name = entry.slice(2)
      blocks[name] = current
    }
    if (current) current.push(entry)
    if (entry === '0|ENDBLK') {
      current = null
      name = null
    }
  }

  return blocks
}

/** TEXT/MTEXT 的内容与字高，按出现顺序。 */
export function textEntities(section: string[]): Array<{ text: string; height: number }> {
  return dxfRecords(section)
    .filter((record) => record.type === 'TEXT')
    .map((record) => ({ text: record.values['1'] ?? '', height: Number(record.values['40'] ?? 0) }))
}
