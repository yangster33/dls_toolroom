/**
 * 单个图元（行带 / 设备 / 铜管 / 柱 / 禁布 / 走线架）的归一化。
 */
import type {
  AcPipeItem,
  CabinetProps,
  EquipmentItem,
  LayoutItem,
  RowItem,
  SupportKind,
  TrayItem,
} from '../types'
import { cabinetSpecOf } from '../cabinetSpec'
import { traySpecOf } from '../traySpec'
import { finite, normalizeSupportProps } from './values'

/**
 * 机柜专属属性：只保留用户显式写过的字段（缺的字段读时补默认，不写回文档）；
 * 写了但越界的夹回合法值（例如 `uHeight: 999` → 60）。
 */
function normalizeCabinetProps(input: unknown): CabinetProps | undefined {
  if (!input || typeof input !== 'object') return undefined
  const raw = input as Record<string, unknown>
  const spec = cabinetSpecOf({ cabinetProps: raw as CabinetProps })
  const out: CabinetProps = {}
  if (raw.cabinetType !== undefined) out.cabinetType = spec.cabinetType
  if (raw.uHeight !== undefined) out.uHeight = spec.uHeight
  if (raw.facing !== undefined) out.facing = spec.facing
  if (raw.facingAngle !== undefined) out.facingAngle = spec.facingAngle
  if (typeof raw.servedByColumnHeadId === 'string' && raw.servedByColumnHeadId) {
    out.servedByColumnHeadId = raw.servedByColumnHeadId
  }
  return Object.keys(out).length ? out : undefined
}

export function normalizeItem(
  item: LayoutItem,
  levelIds: Set<string>,
  fallbackLevelId: string,
): LayoutItem | null {
  if (!item || typeof item.id !== 'string') return null
  const levelId =
    typeof item.levelId === 'string' && levelIds.has(item.levelId) ? item.levelId : fallbackLevelId
  switch (item.kind) {
    case 'row': {
      const row: RowItem = {
        id: item.id,
        kind: 'row',
        axis: item.axis === 'y' ? 'y' : 'x',
        x: finite(item.x, 0),
        y: finite(item.y, 0),
        length: Math.max(100, finite(item.length, 1800)),
        label: item.label || 'A',
        angle: finite(item.angle, 0),
        ...(typeof item.depth === 'number' && Number.isFinite(item.depth) && item.depth >= 100
          ? { depth: Math.round(item.depth) }
          : {}),
        levelId,
        locked: true,
      }
      return row
    }
    case 'cabinet':
    case 'power':
    case 'battery':
    case 'ac':
    case 'ac-outdoor':
    case 'generator':
    case 'ground-bar': {
      // 机柜专属属性只在机柜上出现；其它 kind 即使带了也丢掉
      const cabinetProps =
        item.kind === 'cabinet' ? normalizeCabinetProps(item.cabinetProps) : undefined
      const equipment: EquipmentItem = {
        id: item.id,
        kind: item.kind,
        rect: {
          x: finite(item.rect?.x, 0),
          y: finite(item.rect?.y, 0),
          w: Math.max(100, finite(item.rect?.w, 600)),
          h: Math.max(100, finite(item.rect?.h, 1200)),
        },
        label: item.label || '设备',
        rotation: finite(item.rotation, 0),
        levelId,
        locked: item.locked !== false,
        ...(item.rowId ? { rowId: item.rowId } : {}),
        // 机柜同样保留属性（至少功率/发热/重量）：冷量与密度校核需要它，第 4 步的属性面板也共用这一份
        ...(item.props
          ? { props: normalizeSupportProps(item.kind as SupportKind, item.props) }
          : {}),
        ...(cabinetProps ? { cabinetProps } : {}),
      }
      return equipment
    }
    case 'ac-pipe': {
      const points = Array.isArray(item.points)
        ? item.points
            .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
            .map((point) => ({ x: point.x, y: point.y }))
        : []
      if (points.length < 2) return null
      const pipe: AcPipeItem = {
        id: item.id,
        kind: 'ac-pipe',
        levelId,
        points,
        medium: 'refrigerant',
        liquidDiameter: Math.max(1, finite(item.liquidDiameter, 9.52)),
        gasDiameter: Math.max(1, finite(item.gasDiameter, 15.88)),
        insulation: Math.max(0, finite(item.insulation, 20)),
        elevation: Math.max(0, finite(item.elevation, 2600)),
        label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : '冷媒铜管',
        locked: true,
        ...(typeof item.fromEquipmentId === 'string'
          ? { fromEquipmentId: item.fromEquipmentId }
          : {}),
        ...(typeof item.toOpeningId === 'string' ? { toOpeningId: item.toOpeningId } : {}),
        ...(typeof item.toEquipmentId === 'string' ? { toEquipmentId: item.toEquipmentId } : {}),
      }
      return pipe
    }
    case 'column':
    case 'keepout': {
      return {
        id: item.id,
        kind: item.kind,
        rect: {
          x: finite(item.rect?.x, 0),
          y: finite(item.rect?.y, 0),
          w: Math.max(100, finite(item.rect?.w, 400)),
          h: Math.max(100, finite(item.rect?.h, 400)),
        },
        label: item.label || (item.kind === 'column' ? '柱' : '禁布'),
        levelId,
        locked: true,
      }
    }
    case 'tray': {
      const points = Array.isArray(item.points)
        ? item.points
            .filter((point) => point && Number.isFinite(point.x) && Number.isFinite(point.y))
            .map((point) => ({ x: point.x, y: point.y }))
        : []
      if (points.length < 2) return null
      const role = item.role === 'branch' ? 'branch' : 'main'
      // 第 5 步：分层字段只保留用户显式写过的，越界夹取；缺省交给 traySpecOf 读时补
      const spec = traySpecOf(
        {
          role,
          tier: item.tier,
          medium: item.medium,
          elevation: item.elevation,
          height: item.height,
          kindType: item.kindType,
          fromLevelId: item.fromLevelId,
          toLevelId: item.toLevelId,
          supportSpacing: item.supportSpacing,
          fillRatio: item.fillRatio,
          groundBar: item.groundBar,
        },
        { elevation: 2400, fillRatio: 0.45 },
      )
      // 规范对齐 P2：尾纤槽类型隐含规格（主干 300 / 分支列 240 × 深 100）。
      // 用户显式写 width / height 优先；这里是「类型隐含规格」而非「灌默认值」，单测锁住。
      const fiberTrough = spec.kind === 'fiber-trough'
      const impliedWidth = fiberTrough ? (role === 'branch' ? 240 : 300) : 300
      const width =
        item.width === undefined ? impliedWidth : Math.max(50, finite(item.width, impliedWidth))
      const tray: TrayItem = {
        id: item.id,
        kind: 'tray',
        points,
        width,
        role,
        levelId,
        locked: true,
        ...(item.rowId ? { rowId: item.rowId } : {}),
        ...(item.tier !== undefined ? { tier: spec.tier } : {}),
        ...(item.medium !== undefined ? { medium: spec.medium } : {}),
        ...(item.elevation !== undefined ? { elevation: spec.elevation } : {}),
        ...(item.height !== undefined || fiberTrough ? { height: spec.height } : {}),
        // kindType 显式写了且与 role 推导不同才落库（避免老文档被灌满默认值）
        ...(item.kindType !== undefined && spec.kind !== role ? { kindType: spec.kind } : {}),
        ...(item.fromLevelId ? { fromLevelId: spec.fromLevelId } : {}),
        ...(item.toLevelId ? { toLevelId: spec.toLevelId } : {}),
        ...(item.supportSpacing !== undefined ? { supportSpacing: spec.supportSpacing } : {}),
        ...(item.fillRatio !== undefined ? { fillRatio: spec.fillRatio } : {}),
        ...(item.groundBar ? { groundBar: spec.groundBar } : {}),
      }
      return tray
    }
    default:
      return null
  }
}
