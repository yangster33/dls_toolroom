/**
 * 单个图元（行带 / 设备 / 铜管 / 柱 / 禁布 / 走线架）的归一化。
 */
import type {
  AcPipeItem,
  EquipmentItem,
  LayoutItem,
  RowItem,
  SupportKind,
  TrayItem,
} from '../types'
import { finite, normalizeSupportProps } from './values'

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
      const tray: TrayItem = {
        id: item.id,
        kind: 'tray',
        points,
        width: Math.max(50, finite(item.width, 300)),
        role: item.role === 'branch' ? 'branch' : 'main',
        levelId,
        locked: true,
        ...(item.rowId ? { rowId: item.rowId } : {}),
      }
      return tray
    }
    default:
      return null
  }
}
