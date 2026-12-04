/**
 * 制冷：冷量配比与功率密度。
 */
import type { SceneIssue } from '../../model/types'
import type { CheckContext } from './helpers'

export function runCoolingChecks(ctx: CheckContext): void {
  const { cabinets, equipment, room, T, add } = ctx
  /* ---------- 制冷：冷量配比 / 功率密度 ---------- */
  const cabPower = cabinets.reduce((sum, item) => sum + (item.props?.powerKw ?? 0), 0)
  const cabHeat = cabinets.reduce(
    (sum, item) => sum + (item.props?.heatKw ?? item.props?.powerKw ?? 0),
    0,
  )
  const coolTotal = equipment
    .filter((item) => item.kind === 'ac')
    .reduce((sum, item) => sum + (item.props?.coolingKw ?? 0), 0)

  const coolIssues: SceneIssue[] = []
  if (cabHeat > 0 && coolTotal > 0) {
    const ratio = coolTotal / cabHeat
    if (ratio < T.coolMinRatio) {
      coolIssues.push({
        level: 'warning',
        key: 'cooling-ratio',
        category: '制冷',
        message: `制冷量合计 ${coolTotal.toFixed(1)}kW < 机柜发热 ${cabHeat.toFixed(1)}kW × ${T.coolMinRatio}，配比 ${ratio.toFixed(2)}。`,
        actual: `配比 ${ratio.toFixed(2)}`,
        expect: `≥ ${T.coolMinRatio}`,
        elementIds: equipment.filter((item) => item.kind === 'ac').map((item) => item.id),
      })
    }
  }
  add('cooling-ratio', '冷量配比', '制冷', `≥ ${T.coolMinRatio}`, coolIssues, {
    empty: cabHeat > 0 ? '冷量配比满足阈值' : '机柜未填发热/功率，未参与配比',
    clauseKey: 'coolMinRatio',
  })

  const densityIssues: SceneIssue[] = []
  if (cabinets.length && cabPower > 0) {
    const perCab = cabPower / cabinets.length
    if (perCab > T.densityKW) {
      densityIssues.push({
        level: 'info',
        key: 'power-density',
        category: '制冷',
        message: `平均功率密度 ${perCab.toFixed(1)}kW/柜 超过 ${T.densityKW}kW/柜 提示线，请确认制冷与通道封闭方案。`,
        actual: `${perCab.toFixed(1)} kW/柜`,
        expect: `≤ ${T.densityKW} kW/柜`,
        elementIds: cabinets.map((item) => item.id),
      })
    }
    if (room.area > 0) {
      const perArea = cabPower / (room.area / 1e6)
      if (perArea > T.densityArea) {
        densityIssues.push({
          level: 'info',
          key: 'power-density',
          category: '制冷',
          message: `面积功率密度 ${perArea.toFixed(1)}kW/m² 超过 ${T.densityArea}kW/m² 提示线。`,
          actual: `${perArea.toFixed(1)} kW/m²`,
          expect: `≤ ${T.densityArea} kW/m²`,
          elementIds: [],
        })
      }
    }
  }
  add(
    'power-density',
    '功率密度',
    '制冷',
    `≤ ${T.densityKW}kW/柜、${T.densityArea}kW/m²`,
    densityIssues,
    {
      severity: 'info',
      empty: cabPower > 0 ? '功率密度在提示线内' : '机柜未填功率，未参与密度评估',
      clauseKey: 'densityKW',
    },
  )
}
