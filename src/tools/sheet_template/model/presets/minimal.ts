/**
 * 极简图签（180×56）：只保留图名 / 图号 / 工程 / 比例 / 日期 / 单位。
 * 纯数据，坐标单位 mm。
 */
import type { TitleBlockCell } from '../../plot/types/model'

export function minimalTitleBlockCells(): TitleBlockCell[] {
  return [
    {
      id: 'm-name',
      text: '机房设备布置平面图',
      x: 0,
      y: 0,
      w: 120,
      h: 20,
      textStyle: 'title',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'm-no',
      label: '图号',
      text: 'DLS-RL-001',
      x: 120,
      y: 0,
      w: 60,
      h: 20,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'm-project',
      text: '某通信机房配套工程',
      x: 0,
      y: 20,
      w: 120,
      h: 14,
      textStyle: 'body',
      align: 'left',
      valign: 'middle',
    },
    {
      id: 'm-scale',
      label: '比例',
      text: '1:50',
      x: 120,
      y: 20,
      w: 30,
      h: 14,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'm-date',
      label: '日期',
      text: '2026-11-08',
      x: 150,
      y: 20,
      w: 30,
      h: 14,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
    {
      id: 'm-company',
      text: 'DLS Toolroom',
      x: 0,
      y: 34,
      w: 180,
      h: 10,
      textStyle: 'body',
      align: 'center',
      valign: 'middle',
    },
  ]
}
