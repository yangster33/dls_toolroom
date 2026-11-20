/**
 * 导出/导入：SVG/PNG/JSON、自查报告、设备清单与 JSON 回读。
 */
import { ref } from 'vue'
import { downloadBlob } from '@/utils/download'
import { sceneToSvg } from '../../export'
import { buildCheckCsv, buildCheckReport } from '../../checksReport'
import { equipmentListCsv } from '../../model/support'
import type { LayoutSession } from '../session'
import type { EquipmentListRow } from '../../model/support'

export function useLayoutExport(
  session: LayoutSession,
  support: {
    equipmentRows: { value: EquipmentListRow[] }
    acPipeRows: {
      value: Array<{
        no: number
        label: string
        spec: string
        lengthM: number
        refrigerantKg: number
        from: string
        to: string
      }>
    }
  },
) {
  const { doc, scene, toolConfig, canvasRef, selection, notify, importDoc, exportDoc, show } =
    session
  const { equipmentRows, acPipeRows } = support

  function exportEquipmentList(): void {
    const rows = equipmentRows.value
    const pad = (value: number) => String(value).padStart(2, '0')
    const now = new Date()
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
    const quote = (cell: unknown) => `"${String(cell ?? '').replace(/"/g, '""')}"`
    const lines: string[] = []
    lines.push(quote('机房平面图设备清单'))
    lines.push(`${quote('项目')},${quote(doc.value.name || '未命名')}`)
    lines.push(`${quote('导出时间')},${quote(stamp)}`)
    lines.push(
      `${quote('设备合计')},${quote(`${rows.length} 台（铜管 ${acPipeRows.value.length} 段）`)}`,
    )
    lines.push('')
    // 一、类别汇总：按「名称 + 规格」聚合，给报价/采购用
    lines.push(quote('一、类别汇总'))
    lines.push(['类别', '规格参数', '数量', '合计重量(kg)'].map(quote).join(','))
    const summary = new Map<string, { name: string; spec: string; count: number; weight: number }>()
    for (const row of rows) {
      const key = `${row.name}\u0000${row.spec}`
      const entry = summary.get(key) ?? { name: row.name, spec: row.spec, count: 0, weight: 0 }
      entry.count += 1
      entry.weight += row.weightKg || 0
      summary.set(key, entry)
    }
    for (const entry of [...summary.values()].sort((a, b) => b.count - a.count)) {
      lines.push(
        [entry.name, entry.spec, entry.count, Math.round(entry.weight)].map(quote).join(','),
      )
    }
    lines.push('')
    // 二、设备明细
    lines.push(quote('二、设备明细'))
    lines.push(equipmentListCsv(rows))
    if (acPipeRows.value.length > 0) {
      lines.push('')
      lines.push(quote('三、空调铜管'))
      lines.push(
        ['序号', '编号', '规格', '长度(m)', '冷媒(kg)', '起点', '终点'].map(quote).join(','),
      )
      for (const pipe of acPipeRows.value) {
        lines.push(
          [
            pipe.no,
            pipe.label,
            pipe.spec,
            pipe.lengthM.toFixed(1),
            pipe.refrigerantKg,
            pipe.from,
            pipe.to,
          ]
            .map(quote)
            .join(','),
        )
      }
    }
    downloadBlob(
      new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }),
      'room-layout-equipment.csv',
    )
    notify(`设备清单已导出：${rows.length} 台设备 · ${acPipeRows.value.length} 段铜管`)
  }

  const exportMenu = ref<HTMLDetailsElement | null>(null)

  /** 导出下拉：执行动作后自动收起（对标 DCDesigner 的合并导出入口）。 */
  function runExport(action: () => void | Promise<void>): void {
    const result = action()
    const close = () => {
      if (exportMenu.value) exportMenu.value.open = false
    }
    if (result instanceof Promise) void result.finally(close)
    else close()
  }

  /** 自查报告（Markdown）：概览 + 检查项 + 逐条问题 + 免责。 */
  function exportReportMd(): void {
    const md = buildCheckReport(doc.value, scene.value.checks, { tool: toolConfig?.name })
    downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), 'room-layout-自查报告.md')
  }

  /** 自查报告（CSV，带 BOM 便于 Excel 直接打开）。 */
  function exportReportCsv(): void {
    const csv = buildCheckCsv(doc.value, scene.value.checks, { tool: toolConfig?.name })
    downloadBlob(
      new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }),
      'room-layout-自查报告.csv',
    )
  }

  function exportSvg(): void {
    const svg = sceneToSvg(scene.value, doc.value, {
      labels: show.labels,
      trays: show.trays,
      cables: show.cables,
    })
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'room-layout.svg')
  }

  async function exportPng(): Promise<void> {
    const svg = sceneToSvg(scene.value, doc.value, {
      labels: show.labels,
      trays: show.trays,
      cables: show.cables,
    })
    const bbox = scene.value.bbox
    const margin = 900
    const width = Math.max(1, bbox.width)
    const height = Math.max(1, bbox.height)
    const viewBox = `${bbox.minX - margin} ${bbox.minY - margin} ${width + margin * 2} ${height + margin * 2 + 500}`
    const sized = svg.replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`)
    const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml;charset=utf-8' }))
    try {
      const image = new Image()
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('SVG 渲染失败'))
        image.src = url
      })
      const canvas = document.createElement('canvas')
      canvas.width = 1800
      canvas.height = Math.round((1800 * (height + margin * 2 + 500)) / (width + margin * 2))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('无法创建画布')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (blob) downloadBlob(blob, 'room-layout.png')
    } catch {
      notify('PNG 导出失败，请改用 SVG')
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  function exportJson(): void {
    const payload = {
      schema: 3,
      exportedAt: new Date().toISOString(),
      doc: exportDoc(),
      scene: scene.value,
    }
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
      'room-layout.json',
    )
  }

  async function onFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      if (importDoc(parsed)) {
        selection.value = null
        // 换文档是显式时机：重新冻结视图基准并回到适应
        canvasRef.value?.fit()
        notify('已导入并重算')
      } else {
        notify('导入失败：不是有效的布局 JSON')
      }
    } catch {
      notify('导入失败：JSON 解析错误')
    } finally {
      input.value = ''
    }
  }

  return {
    exportMenu,
    runExport,
    exportEquipmentList,
    exportReportMd,
    exportReportCsv,
    exportSvg,
    exportPng,
    exportJson,
    onFileChange,
  }
}
