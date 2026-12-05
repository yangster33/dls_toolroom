/**
 * 配套设备（第 3 步）的默认值、标签与端子。
 *
 * 这里只放纯数据与纯函数，engine/support.ts 负责几何摆放，UI 负责表单。
 */
import type {
  LayoutDoc,
  MountKind,
  PowerFamily,
  SupportKind,
  SupportProps,
  Terminal,
  TerminalKind,
} from './types'
import type { Rect } from '../types'

export const SUPPORT_KIND_LABELS: Record<SupportKind, string> = {
  power: '电源柜',
  battery: '电池',
  ac: '空调',
  'ac-outdoor': '空调室外机',
  generator: '油机',
  'ground-bar': '接地排',
}

export const POWER_FAMILY_LABELS: Record<PowerFamily, string> = {
  rectifier: '整流柜（-48V）',
  'column-head': '列头柜',
  distribution: '配电柜/箱',
}

/** 家族前缀：P1 / AP1 / APX1 / CH1 … */
export const POWER_FAMILY_PREFIX: Record<PowerFamily, string> = {
  rectifier: 'P',
  distribution: 'AP',
  'column-head': 'CH',
}

export const MOUNT_LABELS: Record<SupportProps['mount'], string> = {
  floor: '落地',
  wall: '挂墙',
}

export interface SupportDefault {
  w: number
  d: number
  mount: SupportProps['mount']
  wallHeight?: number
  weightKg: number
  powerKw: number
  heatKw: number
  capacityKw?: number
  model?: string
  ratedVoltage?: number
  ratedCurrentA?: number
  circuits?: number
  groups?: number
  cells?: number
  capacityAh?: number
  coolingKw?: number
  airflowM3h?: number
  refrigerant?: string
  heightMm?: number
  fuelType?: SupportProps['fuelType']
  tankLitres?: number
}

function familyOf(kind: SupportKind, family: PowerFamily | undefined): PowerFamily {
  return family ?? (kind === 'power' ? 'rectifier' : 'rectifier')
}

/** 按 kind + family 给默认尺寸/安装/参数。 */
export function supportDefault(
  kind: SupportKind,
  family: PowerFamily | undefined,
  doc: LayoutDoc,
): SupportDefault {
  const { rules } = doc
  if (kind === 'power') {
    const resolved = familyOf(kind, family)
    if (resolved === 'distribution') {
      return {
        w: rules.distributionW,
        d: rules.distributionD,
        mount: 'floor',
        weightKg: 150,
        powerKw: 0,
        heatKw: 0.6,
        capacityKw: 100,
        model: '交流配电柜 400A',
        ratedVoltage: 380,
        ratedCurrentA: 400,
        circuits: 12,
        heightMm: 2000,
      }
    }
    if (resolved === 'column-head') {
      return {
        w: rules.columnHeadW,
        d: rules.columnHeadD,
        mount: 'floor',
        weightKg: 250,
        powerKw: 0,
        heatKw: 2,
        capacityKw: 60,
        model: '直流列头柜 400A',
        ratedVoltage: 48,
        ratedCurrentA: 400,
        circuits: 8,
        heightMm: 2000,
      }
    }
    return {
      w: rules.powerW,
      d: rules.powerD,
      mount: 'floor',
      weightKg: 300,
      powerKw: 12,
      heatKw: 1.2,
      capacityKw: 12,
      model: '高频开关电源柜 -48V/200A',
      ratedVoltage: 48,
      ratedCurrentA: 200,
      circuits: 20,
      heightMm: 2000,
    }
  }
  if (kind === 'battery') {
    return {
      w: rules.batteryW,
      d: rules.batteryD,
      mount: 'floor',
      weightKg: 800,
      powerKw: 0,
      heatKw: 0.4,
      model: '阀控式铅酸蓄电池组',
      ratedVoltage: 48,
      groups: 1,
      cells: 24,
      capacityAh: 500,
      heightMm: 1600,
    }
  }
  if (kind === 'ac') {
    return {
      w: rules.acW,
      d: rules.acD,
      mount: 'floor',
      weightKg: 200,
      powerKw: 8,
      heatKw: 0,
      capacityKw: 12,
      model: '精密空调室内机 12.5kW',
      coolingKw: 12.5,
      airflowM3h: 3000,
      refrigerant: 'R410A',
      heightMm: 1950,
    }
  }
  if (kind === 'ac-outdoor') {
    return {
      w: rules.outdoorW,
      d: rules.outdoorD,
      mount: 'floor',
      weightKg: 120,
      powerKw: 8,
      heatKw: 0,
      capacityKw: 12,
      model: '精密空调室外机 12.5kW',
      coolingKw: 12.5,
      refrigerant: 'R410A',
      heightMm: 1200,
    }
  }
  if (kind === 'generator') {
    return {
      w: rules.generatorW,
      d: rules.generatorD,
      mount: 'floor',
      weightKg: 3000,
      powerKw: 200,
      heatKw: 8,
      capacityKw: 200,
      model: '柴油发电机组 200kW',
      fuelType: 'diesel',
      tankLitres: 500,
      heightMm: 1800,
    }
  }
  return {
    w: rules.groundBarL,
    d: rules.groundBarW,
    mount: 'wall',
    wallHeight: 300,
    weightKg: 20,
    powerKw: 0,
    heatKw: 0,
  }
}

/** 合并缺省属性（不写回文档）。 */
export function propsOf(
  kind: SupportKind,
  props: SupportProps | undefined,
  doc: LayoutDoc,
): SupportProps {
  const family = kind === 'power' ? (props?.family ?? 'rectifier') : props?.family
  const base = supportDefault(kind, family, doc)
  const mount = props?.mount ?? base.mount
  return {
    family: kind === 'power' ? family : undefined,
    mount,
    wallHeight: mount === 'wall' ? (props?.wallHeight ?? base.wallHeight ?? 1300) : undefined,
    baseHeight: mount === 'floor' ? (props?.baseHeight ?? 0) : undefined,
    weightKg: props?.weightKg ?? base.weightKg,
    powerKw: props?.powerKw ?? base.powerKw,
    heatKw: props?.heatKw ?? base.heatKw,
    capacityKw: props?.capacityKw ?? base.capacityKw,
    servedRowIds: props?.servedRowIds ?? [],
    terminals: props?.terminals ?? defaultTerminals(kind, family),
    ...(props?.tankLitres === undefined ? {} : { tankLitres: props.tankLitres }),
    ...(props?.fuelType === undefined ? {} : { fuelType: props.fuelType }),
    ...(props?.condensate === undefined ? {} : { condensate: props.condensate }),
    ...cleanOptional({
      model: props?.model ?? base.model,
      ratedVoltage: props?.ratedVoltage ?? base.ratedVoltage,
      ratedCurrentA: props?.ratedCurrentA ?? base.ratedCurrentA,
      circuits: props?.circuits ?? base.circuits,
      groups: props?.groups ?? base.groups,
      cells: props?.cells ?? base.cells,
      capacityAh: props?.capacityAh ?? base.capacityAh,
      coolingKw: props?.coolingKw ?? base.coolingKw,
      airflowM3h: props?.airflowM3h ?? base.airflowM3h,
      refrigerant: props?.refrigerant ?? base.refrigerant,
      heightMm: props?.heightMm ?? base.heightMm,
      remark: props?.remark,
    }),
  }
}

/** 去掉值为 undefined 的可选字段（配合 exactOptionalPropertyTypes）。 */
function cleanOptional<T extends Record<string, unknown>>(input: T): Partial<T> {
  const output: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) output[key] = value
  }
  return output as Partial<T>
}

/** 家族默认端子。 */
export function defaultTerminals(kind: SupportKind, family?: PowerFamily): Terminal[] {
  const make = (id: string, tk: TerminalKind, side: Terminal['side'], offset = 0.5): Terminal => ({
    id,
    kind: tk,
    side,
    offset,
  })
  if (kind === 'power') {
    if (family === 'distribution') {
      return [make('ac-in', 'ac-in', 'N'), make('ac-out', 'ac-in', 'S')]
    }
    if (family === 'column-head') {
      return [make('dc-in', 'dc-out', 'N'), make('dc-out-1', 'dc-out', 'S')]
    }
    return [
      make('ac-in', 'ac-in', 'N'),
      make('dc-out', 'dc-out', 'S'),
      make('ground', 'ground', 'E'),
    ]
  }
  if (kind === 'battery') {
    return [make('bat-in', 'battery', 'N'), make('bat-out', 'battery', 'S')]
  }
  if (kind === 'generator') {
    return [make('gen-out', 'ac-in', 'S'), make('ground', 'ground', 'E')]
  }
  if (kind === 'ac-outdoor') {
    return [make('ac-in', 'ac-in', 'N'), make('ground', 'ground', 'E')]
  }
  return [make('ground', 'ground', 'S')]
}

const KIND_PREFIX: Partial<Record<SupportKind, string>> = {
  battery: 'B',
  ac: 'AC',
  'ac-outdoor': 'ACO',
  generator: 'G',
  'ground-bar': 'PE',
}

/** 生成下一个标签：P1 / AP1 / APX1 / CH1 / B1 / AC1 / G1 / PE1 */
export function nextSupportLabel(
  kind: SupportKind,
  family: PowerFamily | undefined,
  used: Set<string>,
  rect?: Rect,
): string {
  let prefix: string
  if (kind === 'power') {
    const resolved = familyOf(kind, family)
    prefix = POWER_FAMILY_PREFIX[resolved]
    // 配电箱（挂墙、窄体）用 APX，和配电柜区分
    if (resolved === 'distribution' && rect && Math.min(rect.w, rect.h) < 500) prefix = 'APX'
  } else {
    prefix = KIND_PREFIX[kind] ?? 'S'
  }
  let index = 1
  while (used.has(`${prefix}${index}`)) index += 1
  return `${prefix}${index}`
}

/** 面板显示名：家族 + 名称。 */
export function supportDisplayName(kind: SupportKind, props: SupportProps | undefined): string {
  if (kind === 'power') {
    const family = props?.family ?? 'rectifier'
    return POWER_FAMILY_LABELS[family]
  }
  return SUPPORT_KIND_LABELS[kind]
}

/** 规格摘要：清单与图例里用的一行文字。 */
export function specSummary(kind: SupportKind, props: SupportProps | undefined): string {
  if (!props) return ''
  const bits: string[] = []
  if (kind === 'power') {
    if (props.ratedVoltage) bits.push(`${props.ratedVoltage}V`)
    if (props.ratedCurrentA) bits.push(`${props.ratedCurrentA}A`)
    if (props.circuits) bits.push(`${props.circuits} 回路`)
    if (props.capacityKw) bits.push(`${props.capacityKw}kW`)
  } else if (kind === 'battery') {
    if (props.groups) bits.push(`${props.groups} 组`)
    if (props.cells) bits.push(`×${props.cells} 只`)
    if (props.capacityAh) bits.push(`${props.capacityAh}Ah`)
    if (props.ratedVoltage) bits.push(`${props.ratedVoltage}V`)
  } else if (kind === 'ac' || kind === 'ac-outdoor') {
    if (props.coolingKw) bits.push(`${props.coolingKw}kW`)
    if (props.airflowM3h) bits.push(`${props.airflowM3h}m³/h`)
    if (props.refrigerant) bits.push(props.refrigerant)
  } else if (kind === 'generator') {
    if (props.capacityKw) bits.push(`${props.capacityKw}kW`)
    if (props.tankLitres) bits.push(`油箱 ${props.tankLitres}L`)
    if (props.fuelType) bits.push(props.fuelType === 'diesel' ? '柴油' : '燃气')
  } else if (kind === 'ground-bar') {
    bits.push(props.model ?? '镀锌扁钢/铜排')
  }
  if (!bits.length && props.model) bits.push(props.model)
  return bits.join(' / ')
}

export interface EquipmentListRow {
  no: number
  label: string
  name: string
  spec: string
  mount: string
  elevation: number
  size: string
  weightKg: number
  model: string
  remark: string
}

/** 设备清单：机柜 + 配套，按编号排序；参数直接取 props。 */
export function equipmentListRows(
  doc: LayoutDoc,
  equipment: Array<{
    id: string
    kind: string
    label: string
    rect: { w: number; h: number }
    props?: SupportProps
    elevation?: number
  }>,
): EquipmentListRow[] {
  const rows = equipment.map((item) => {
    const kind = item.kind as SupportKind
    const props = item.props
    const isCabinet = item.kind === 'cabinet'
    const name = isCabinet ? '机柜' : supportDisplayName(kind, props)
    const spec = isCabinet
      ? `${doc.rules.cabinetW}×${doc.rules.cabinetD}`
      : specSummary(kind, props)
    return {
      no: 0,
      label: item.label,
      name,
      spec,
      mount: isCabinet ? '落地' : MOUNT_LABELS[props?.mount ?? 'floor'],
      elevation: Math.round(item.elevation ?? 0),
      size: `${Math.round(item.rect.w)}×${Math.round(item.rect.h)}${
        props?.heightMm ? `×${props.heightMm}` : ''
      }`,
      weightKg: props?.weightKg ?? 0,
      model: props?.model ?? '',
      remark: props?.remark ?? '',
    }
  })
  rows.sort((a, b) => a.label.localeCompare(b.label, 'zh-Hans-CN', { numeric: true }))
  rows.forEach((row, index) => {
    row.no = index + 1
  })
  return rows
}

/** 设备清单 CSV（Excel 直接打开，带 BOM 防乱码）。 */
export function equipmentListCsv(rows: EquipmentListRow[]): string {
  const header = [
    '序号',
    '编号',
    '名称',
    '规格参数',
    '安装',
    '标高(mm)',
    '外形 宽×深×高(mm)',
    '重量(kg)',
    '型号',
    '备注',
  ]
  const lines = [header.join(',')]
  for (const row of rows) {
    lines.push(
      [
        row.no,
        row.label,
        row.name,
        row.spec,
        row.mount,
        row.elevation,
        row.size,
        row.weightKg || '',
        row.model,
        row.remark,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(','),
    )
  }
  return `\ufeff${lines.join('\r\n')}`
}

export interface SupportParamField {
  key: keyof SupportProps
  label: string
  kind: 'number' | 'text' | 'select'
  step?: number
  options?: Array<{ value: string; label: string }>
}

/** 放置参数面板里要显示的设备参数字段（按设备类型裁剪）。 */
export function supportParamFields(kind: SupportKind, mount: MountKind): SupportParamField[] {
  const fields: SupportParamField[] = []
  if (kind === 'power') {
    fields.push({
      key: 'family',
      label: '家族',
      kind: 'select',
      options: Object.entries(POWER_FAMILY_LABELS).map(([value, label]) => ({ value, label })),
    })
  }
  fields.push({
    key: 'mount',
    label: '安装',
    kind: 'select',
    options: [
      { value: 'floor', label: '落地' },
      { value: 'wall', label: '挂墙' },
    ],
  })
  if (mount === 'wall') {
    fields.push({ key: 'wallHeight', label: '安装高度', kind: 'number', step: 100 })
  }
  fields.push({ key: 'weightKg', label: '重量 kg', kind: 'number', step: 10 })
  if (kind === 'power' || kind === 'generator') {
    fields.push({ key: 'capacityKw', label: '容量 kW', kind: 'number', step: 1 })
  }
  fields.push({ key: 'model', label: '型号', kind: 'text' })
  if (kind === 'power' || kind === 'battery') {
    fields.push({ key: 'ratedVoltage', label: '额定电压 V', kind: 'number', step: 1 })
  }
  if (kind === 'power') {
    fields.push({ key: 'ratedCurrentA', label: '额定电流 A', kind: 'number', step: 10 })
    fields.push({ key: 'circuits', label: '回路数', kind: 'number', step: 1 })
  }
  if (kind === 'battery') {
    fields.push({ key: 'groups', label: '组数', kind: 'number', step: 1 })
    fields.push({ key: 'cells', label: '每组只数', kind: 'number', step: 1 })
    fields.push({ key: 'capacityAh', label: '单只 Ah', kind: 'number', step: 10 })
  }
  if (kind === 'ac' || kind === 'ac-outdoor') {
    fields.push({ key: 'coolingKw', label: '制冷量 kW', kind: 'number', step: 0.5 })
    if (kind === 'ac') {
      fields.push({ key: 'airflowM3h', label: '风量 m³/h', kind: 'number', step: 100 })
    }
    fields.push({ key: 'refrigerant', label: '冷媒', kind: 'text' })
  }
  if (kind === 'generator') {
    fields.push({ key: 'tankLitres', label: '油箱 L', kind: 'number', step: 50 })
    fields.push({
      key: 'fuelType',
      label: '燃料',
      kind: 'select',
      options: [
        { value: 'diesel', label: '柴油' },
        { value: 'gas', label: '燃气' },
      ],
    })
  }
  fields.push({ key: 'heightMm', label: '外形高 mm', kind: 'number', step: 50 })
  fields.push({ key: 'remark', label: '备注', kind: 'text' })
  return fields
}

/** 是否耗地板承重（挂墙设备不占地面） */
export function isFloorMounted(props: SupportProps | undefined): boolean {
  return (props?.mount ?? 'floor') === 'floor'
}
