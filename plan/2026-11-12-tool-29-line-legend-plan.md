# 工具 29 · 线路专业图例生成（可行性样机）计划

> 状态：**可行性研究；未实施；等待确认**
> 分支：待建 `feat/tool-29-line-legend`（当前 `feat/tool27-professional-compact` 有未提交改动，不在该分支实施）
> 日期：2026-11-12
> 范围：新增独立工具 `src/tools/line_legend/**`、`public/docs/line_legend/**`；可选 `e2e/line-legend.spec.ts`
> 不改：`src/tools/sheet_template/**`、tool27 的 JSON / Schema；`src/tools/toolData.ts` 在本轮也不改（实施阶段 P3 才追加注册）
> 前置：上一轮调研结论——线路图例有标准/图集依据，但没有可直接复用的 SVG 库；需要自建简化符号库，并用 DXF 做差异核对

---

## 1. 目标

用最小样机回答三个问题：

1. 纯前端能不能在 **1 页 A4** 上排出带图框、图签的线路专业图例？
2. 同一份符号数据能不能同时出 **SVG 预览** 和 **DXF**，且差异可逐项核对？
3. 24 个简化符号的 **人工校验** 流程能否在 1–2 小时内闭环？

本轮只交付这份计划；**不写代码、不注册工具、不改 tool27**。

---

## 2. 已确认口径

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | **只做线路专业** | 光缆/电缆线路及其设施；其他专业在类型和 UI 中预留，不实现符号 |
| D2 | **简化版** | 24 个高频符号，几何以“能认出、位置关系正确”为准；不做标准逐点复刻 |
| D3 | **必须人工校验** | 指定 1 名线路专业同事签字；差异记录到 `validation.md`，最多两轮修订 |
| D4 | **默认 A4** | A4 横式 297×210 mm；v1 只做 A4，A3/A2 不做 |
| D5 | **第一版必须出 DXF** | SVG 用于预览，DXF 用于 CAD 核对；两者从同一份绘制实体生成 |
| D6 | **独立工具，不进 tool27** | 不 import `sheet_template/**`，不读写 tool27 的 JSON/Schema；A4 图框/图签在本工具内简化实现 |
| D7 | **本轮只写计划** | 不创建 `src/tools/line_legend/**`，不注册 `toolData.ts` |

---

## 3. 标准参照

只作为画法、命名和分组参照；v1 不逐条对照标准条款，几何为简化重绘，不嵌入标准扫描图。

| 用途 | 标准/图集 | 链接 |
|---|---|---|
| 制图总则、通用图形符号 | YD/T 5015-2015《通信工程制图与图形符号规定》 | [详情](https://hbba.sacinfo.org.cn/stdDetail/73a03ce40cb9aefd44fd935c0a3c07de) |
| 光缆/电缆线路安装 | YD/T 5241-2018《通信光缆和电缆路线工程安装标准图集》 | [详情](https://hbba.sacinfo.org.cn/stdDetail/a434c075d5c6d1b0db9d39a09b81f7c6d128f380aa93c7dbe5c58c67d9d2075e) |
| 管道横断面 | YD/T 5162-2017《通信管道横断面图集》 | [详情](https://hbba.sacinfo.org.cn/stdDetail/7ee9a63a2cf699acec44ac231a41fe5f) |
| 人孔/手孔 | YD/T 5178-2017《通信管道人孔和手孔图集》 | [详情](https://hbba.sacinfo.org.cn/stdDetail/bf9b745d838ba188364e2b16ec78f4e1) |
| 图幅 | GB/T 14689-2008《技术制图 图纸幅面和格式》 | — |
| 标题栏 | GB/T 10609.1-2008《技术制图 标题栏》 | — |

说明：线路图例常与管道、人孔/手孔图例同页出现，因此 v1 的 24 个符号里保留了人孔、手孔、保护管等交叉项；这些符号仍按“线路页可用”的简化画法处理，不追求管道专业图集的完整细节。

---

## 4. 范围与非目标

### 4.1 本期范围

- 1 个独立工具页 `line_legend`，默认 A4 横式；
- 4 组 × 6 个 = 24 个线路简化符号；
- A4 图框 + 简化图签（8 个字段）；
- SVG 预览、SVG 下载、DXF 下载；
- 符号证明页（proof sheet）SVG/DXF，用于 20 mm 放大核对；
- 实体清单 manifest（JSON/CSV），用于数量/包围盒核对；
- 人工校验记录表 `validation.md`；
- 单元测试、类型检查、lint、`build:fast`。

### 4.2 非目标

- 不接入 tool27，不改 `sheet_template/**` 和其 JSON Schema；
- 不做传输、无线、电源、机房、综合布线等其他专业符号；
- 不做 A3/A2/A1、PDF、PNG 导出；
- 不做 DWG；
- 不做在线符号编辑器（拖拽、旋转、缩放、自定义符号）；
- 不做图例与图纸的自动关联、自动编号回填；
- 不做标准符合性认证；v1 是“简化示意 + 人工校验”的可行性样机；
- 不做 BLOCK/INSERT；v1 全部展开为实体，便于逐实体核对。

---

## 5. 图纸版式

### 5.1 A4 横式布局

```text
┌──────────────────────────────────────────────────────────────┐
│ 图框 267×200                                                  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ 图例区 257×155                                          │  │
│  │  表头 8                                                  │  │
│  │  ┌ 一、光缆与电缆 ──────────────────────────────────┐   │  │
│  │  │ 序号 │ 图例 │ 名称 │ 备注 │ 序号 │ 图例 │ 名称 │… │   │  │
│  │  │  XL-01 …  XL-02 …  XL-03 …                        │   │  │
│  │  │  XL-04 …  XL-05 …  XL-06 …                        │   │  │
│  │  └───────────────────────────────────────────────────┘   │  │
│  │  ┌ 二、线路设施 ────────────────────────────────────┐   │  │
│  │  │  … 6 项，2 行 × 3 列                              │   │  │
│  │  └───────────────────────────────────────────────────┘   │  │
│  │  ┌ 三、杆路与管道 ──────────────────────────────────┐   │  │
│  │  └───────────────────────────────────────────────────┘   │  │
│  │  ┌ 四、成端与连接 ──────────────────────────────────┐   │  │
│  │  └───────────────────────────────────────────────────┘   │  │
│  └────────────────────────────────────────────────────────┘  │
│                                            ┌───────────────┐  │
│                                            │ 图签 140×32    │  │
│                                            └───────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

### 5.2 尺寸参数

| 项 | 值 |
|---|---|
| 纸张 | A4 横式 297×210 mm |
| 装订边 / 其余边 | 25 / 5 mm |
| 图框 | 267×200，原点 (25, 5) |
| 图签 | 140×32，右下角 (152, 173) |
| 图例区 | x=30，y=12，w=257，h=155 |
| 表头 | 8 mm |
| 组头 | 7 mm |
| 行高 | 14 mm |
| 每组 | 组头 7 + 2 行 × 14 = 35 mm |
| 4 组总高 | 4×35 + 表头 8 = 148 mm（图例区 155，余 7 mm） |
| 列数 | 3 列，每列 85.67 mm |
| 列内分栏 | 序号 10 / 图例 20 / 名称 33 / 备注 22.67 |
| 符号框 | 12×12 mm，居中放在“图例”栏 |
| 字高 | 名称 3.2 / 备注 2.2 / 编号 2.2 / 组标题 4.0 mm |
| 线宽 | 图框 0.5 / 表格 0.25 / 符号 0.35 mm |
| 页数 | 目标 1 页；溢出时按组分页，最多 2 页 |

表头按 3 组列重复；组头跨 3 列，浅灰底或加粗，避免与条目混淆。

### 5.3 图签字段（简化 8 项）

| 行 | 内容 |
|---|---|
| 1 | 工程名称（整行） |
| 2 | 图名（整行，默认“线路专业图例表”） |
| 3 | 图号（默认 `XL-LG-01`） / 比例（默认 `—`） / 日期 |
| 4 | 设计 / 制图 / 页码（第 1 页 共 1 页） |

图签上方（图例区底部）加一行小字注释：**“简化示意，需人工校验；几何以审定版为准。”**

### 5.4 分页规则

- v1 目标 1 页；只有超过 24 项时才分页；
- 分页时重复表头和图签，图号后缀 `-1`、`-2`；
- 分组不跨页拆散；一组放不下时整组移到下一页；
- 页码在每页图签内更新。

---

## 6. 简化符号清单（v1，24 个）

### 6.1 统一约定

- 局部坐标 12×12 mm，原点左上，y 向下；
- 只用 `LINE`、`LWPOLYLINE`（含闭合）、`CIRCLE`、`TEXT` 四类图元；
- **v1 不使用 ARC、HATCH、渐变、图片**；
- 所有曲线用圆或折线逼近，避免 DXF 圆弧方向问题；
- 符号线宽统一 0.35 mm；虚线用 `DASHED` 线型；
- 名称 ≤ 8 个汉字，备注 ≤ 12 个汉字，不自动换行。

### 6.2 一、光缆与电缆（XL-01 ~ XL-06）

| 编号 | 名称 | 简化画法 | DXF 图元 | 校验重点 |
|---|---|---|---|---|
| XL-01 | 管道光缆 | 水平主线 + 3 组短斜线 | LINE×4 | 斜线方向、间距 |
| XL-02 | 架空光缆 | 水平主线 + 2 个波峰 | LWPOLYLINE | 波峰对称、端点 |
| XL-03 | 直埋光缆 | 水平主线 + 下方虚线 + 两端短竖线 | LINE×3 + DASHED | 虚实间距、Y 偏移 |
| XL-04 | 墙壁光缆 | 水平主线 + 3 根短竖线 | LINE×4 | 竖线长度、间距 |
| XL-05 | 室内光缆 | 水平主线 + 3 个小圆点 | LINE + CIRCLE×3 | 圆半径、共线 |
| XL-06 | 通信电缆 | 水平主线 + 双短线 | LINE×3 | 双短线间距 |

### 6.3 二、线路设施（XL-07 ~ XL-12）

| 编号 | 名称 | 简化画法 | DXF 图元 | 校验重点 |
|---|---|---|---|---|
| XL-07 | 光缆接头盒 | 矩形 + 两侧引线 | 闭合 LWPOLYLINE + LINE×2 | 闭合、引线对齐 |
| XL-08 | 光缆终端盒 | 矩形 + 右侧圆点 | 闭合 LWPOLYLINE + CIRCLE | 圆与矩形间距 |
| XL-09 | 光缆预留 | 圆 + 两侧引线 | CIRCLE + LINE×2 | 圆度、切线 |
| XL-10 | 光缆引上 | 竖线 + 90° 折线 + 箭头 | LWPOLYLINE×2 | 折点、箭头方向 |
| XL-11 | 人孔 | 矩形 + 对角线 | 闭合 LWPOLYLINE + LINE | 对角线端点 |
| XL-12 | 手孔 | 小矩形 + 对角线 | 闭合 LWPOLYLINE + LINE | 尺寸比例 |

### 6.4 三、杆路与管道（XL-13 ~ XL-18）

| 编号 | 名称 | 简化画法 | DXF 图元 | 校验重点 |
|---|---|---|---|---|
| XL-13 | 电杆 | 圆 + 竖线 | CIRCLE + LINE | 圆心、线端 |
| XL-14 | 拉线 | 斜线 + 三角锚 | LINE + 闭合 LWPOLYLINE | 三角闭合 |
| XL-15 | 吊线 | 水平线 + 小圆 | LINE + CIRCLE | 圆与线相切 |
| XL-16 | 标石 | 三角形 + 竖线 | 闭合 LWPOLYLINE + LINE | 三角闭合 |
| XL-17 | 保护管 | 虚线矩形 + 主线 | DASHED 闭合 LWPOLYLINE + LINE | 虚线节距 |
| XL-18 | 警示牌 | 矩形 + “警” | 闭合 LWPOLYLINE + TEXT | 文字居中、字高 |

### 6.5 四、成端与连接（XL-19 ~ XL-24）

| 编号 | 名称 | 简化画法 | DXF 图元 | 校验重点 |
|---|---|---|---|---|
| XL-19 | ODF | 矩形 + 3 条竖分隔线 | 闭合 LWPOLYLINE + LINE×3 | 分隔线等距 |
| XL-20 | 光交箱 | 矩形 + 圆 | 闭合 LWPOLYLINE + CIRCLE | 圆居中 |
| XL-21 | 分纤箱 | 矩形 + 斜线 | 闭合 LWPOLYLINE + LINE | 斜线角度 |
| XL-22 | 光分路器 | 矩形 + Y 形分叉 | 闭合 LWPOLYLINE + LWPOLYLINE×2 | 分叉对称 |
| XL-23 | 熔接点 | 小圆 + 十字 | CIRCLE + LINE×2 | 十字过圆心 |
| XL-24 | 活动连接器 | 线 + 小方块 + 文字 | LINE + 闭合 LWPOLYLINE + TEXT | 方块闭合、文字 |

> 活动连接器 v1 只做一个通用符号，SC/FC/LC 用备注文字区分；如果必须分型，追加为 XL-24A/B/C，总数变 26，A4 需重新排版。

### 6.6 其他专业预留

只建枚举和注册表，不建符号：

```ts
export type Discipline = 'line' | 'transmission' | 'wireless' | 'power' | 'room' | 'cabling'

export const DISCIPLINES = [
  { id: 'line', label: '线路', prefix: 'XL', enabled: true },
  { id: 'transmission', label: '传输', prefix: 'TX', enabled: false },
  { id: 'wireless', label: '无线', prefix: 'WX', enabled: false },
  { id: 'power', label: '电源', prefix: 'DY', enabled: false },
  { id: 'room', label: '机房', prefix: 'JF', enabled: false },
  { id: 'cabling', label: '综合布线', prefix: 'ZH', enabled: false },
] as const
```

新增专业时只加 `symbols/{discipline}.ts` 和分组数据，布局/渲染/DXF 不改。

---

## 7. 数据模型

### 7.1 逻辑数据（无页面坐标）

```ts
export type Primitive =
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; dash?: boolean }
  | { kind: 'polyline'; points: Array<[number, number]>; closed?: boolean; dash?: boolean }
  | { kind: 'circle'; cx: number; cy: number; r: number; filled?: boolean }
  | { kind: 'text'; x: number; y: number; text: string; size: number; anchor?: 'start' | 'middle' | 'end' }

export interface LegendSymbol {
  id: string
  viewBox: { w: number; h: number } // 12 × 12
  primitives: Primitive[]
  standard?: string
}

export interface LegendItem {
  code: string   // XL-01
  name: string
  note?: string
  symbolId: string
}

export interface LegendGroup {
  id: string
  title: string
  items: LegendItem[] // v1 每组 6 个
}

export interface LineLegendDocument {
  schemaVersion: 1
  discipline: 'line'
  paper: 'A4'
  orientation: 'landscape'
  title: {
    projectName: string
    drawingName: string
    drawingNo: string
    scale: string
    designer: string
    draftsman: string
    date: string
  }
  groups: LegendGroup[]
  showNotes: boolean
}
```

关键原则：**图例项不存绝对 x/y**。页面坐标由布局函数计算，这样换图幅、改列数、改行高才能重新排版。

### 7.2 统一绘制实体（页面坐标，mm）

```ts
export type Layer = 'frame' | 'table' | 'symbol' | 'text' | 'guide'

export type DrawEntity =
  | { kind: 'line'; layer: Layer; x1: number; y1: number; x2: number; y2: number; width: number; dash?: boolean }
  | { kind: 'polyline'; layer: Layer; points: Array<[number, number]>; closed: boolean; width: number; dash?: boolean }
  | { kind: 'circle'; layer: Layer; cx: number; cy: number; r: number; width: number; filled?: boolean }
  | { kind: 'text'; layer: Layer; x: number; y: number; text: string; size: number; anchor: 'start' | 'middle' | 'end'; baseline: 'top' | 'middle' | 'bottom'; role: 'title' | 'body' | 'note' }
```

### 7.3 渲染管线

```text
LineLegendDocument + LegendSymbol[]
        │
        ▼
layoutLegend()  →  LegendPageLayout（绝对 mm，y 向下）
        │
        ▼
toDrawEntities() →  DrawEntity[]
        │
        ├── legendSvg.ts      → SVG 字符串
        ├── legendDxf.ts      → DXF 字符串
        └── legendManifest.ts → 实体清单 / 包围盒 / 数量
```

**SVG 和 DXF 必须消费同一份 `DrawEntity[]`**，否则差异无法归因。SVG/DXF 的差异只允许来自渲染器本身（字体、线宽、虚线、文字对齐），不允许来自几何源。

---

## 8. 渲染与导出

### 8.1 SVG

- `viewBox="0 0 297 210"`，`width="297mm"`，`height="210mm"`；
- 按图层分组：`<g id="layer-frame" data-layer="frame">`；
- 符号组加 `data-symbol-id="XL-01"`，方便调试和截图核对；
- 文字：`font-family="'Microsoft YaHei','Noto Sans SC',sans-serif"`，`dominant-baseline` 映射 `baseline`；
- 虚线：`stroke-dasharray="2 1.5"`；
- 背景纸色 `#ffffff`，线色 `#1f2328`，辅助线 `#9ca3af`；
- 不在 SVG 里嵌外部字体或图片。

### 8.2 DXF

使用现有依赖 `@tarikjabiri/dxf`（`^2.10.0`），不新增包。

| 项 | 口径 |
|---|---|
| 单位 | mm（`Units.Millimeters`） |
| 范围 | `$EXTMIN (0,0)`、`$EXTMAX (297,210)` |
| 坐标 | DXF y 向上，`yDxf = 210 - ySvg` |
| 图层 | `LEGEND-FRAME` / `LEGEND-TABLE` / `LEGEND-SYMBOL` / `LEGEND-TEXT` / `LEGEND-GUIDE` |
| 图元 | LINE → `addLine`；LWPOLYLINE → `addLWPolyline`；CIRCLE → `addCircle`；TEXT → `addText` |
| 闭合 | 矩形/多边形用 `LWPolylineFlags.Closed` |
| 虚线 | `addLType('DASHED', '__ __ __', [4, -2])`，实体 `lineType: 'DASHED'` |
| 文字样式 | `simhei.ttf`；CJK 字高校准系数先按 1.12，Latin 按 0.8，校验后微调 |
| 文字对齐 | `anchor` → `TextHorizontalAlignment`；`baseline` → `TextVerticalAlignment`；`secondAlignmentPoint` 与插入点相同 |
| 曲线 | **v1 无 ARC**；圆用 CIRCLE，其他曲线用折线 |
| 块 | **v1 不用 BLOCK/INSERT**，全部展开，便于逐实体核对 |

> 注意：`@tarikjabiri/dxf` 的 `CommonEntityOptions` 没有暴露 lineweight（370 组码），LINE 实体的线宽在 CAD 里可能统一按默认线宽显示。v1 先接受这个差异；若人工校验认为不可接受，P2 改用 `LWPOLYLINE.constantWidth` 表达粗线，或对 DXF 字符串做后处理补 370 组码。

### 8.3 导出文件

| 文件 | 内容 | 用途 |
|---|---|---|
| `line-legend-A4.svg` | 最终图例页 | 预览、打印、评审 |
| `line-legend-A4.dxf` | 最终图例页 | CAD 核对、后续编辑 |
| `line-legend-proof.svg` | 20 mm 符号证明页（4×6 网格） | 符号逐个核对 |
| `line-legend-proof.dxf` | 同上 | CAD 里放大核对 |
| `line-legend-manifest.json` | 每页/每符号的实体数量、包围盒、文字 | 数量/位置核对 |
| `line-legend-manifest.csv` | 同上，表格版 | 人工勾选 |

### 8.4 预期差异清单（DXF 核对重点）

| 差异 | 原因 | v1 处理 | 是否阻塞 |
|---|---|---|---|
| 线宽 | DXF 库未暴露 lineweight | 先接受默认线宽；必要时用 `LWPOLYLINE.constantWidth` 或后处理 370 | 否 |
| 虚线节距 | DXF `DASHED` 与 SVG `stroke-dasharray` 算法不同 | 调 `lineTypeScale`，允许视觉近似 | 否 |
| 中文字高 | CAD 字体度量与浏览器不同 | 沿用 1.12 / 0.8 校准，按实测微调 | 否 |
| 文字宽度/换行 | v1 不自动换行 | 名称 ≤ 8 字、备注 ≤ 12 字，预留 20% 余量 | 否 |
| 线帽/连接 | SVG `stroke-linecap` 与 DXF 默认不同 | 接受；只影响观感 | 否 |
| 圆弧方向 | 已通过“不使用 ARC”规避 | 全部用 CIRCLE / LWPOLYLINE | 否 |
| 图层颜色 | v1 全部 color 7（黑/白） | 与 SVG 单色一致 | 否 |

### 8.5 页面交互（v1）

- 顶部：标题/说明从 `getToolById('line_legend')` 读取；
- 参数区：工程名称、图名、图号、设计、日期；专业选择只启用“线路”，其余置灰标注“预留”；
- 预览区：A4 SVG，默认适应宽度；缩放 50%–200%；预览上方显示“A4 297×210 · 图纸比例 1:1”；
- 操作区：导出 SVG、导出 DXF、导出符号证明页（SVG/DXF）、导出 manifest；
- 常驻提示：“简化示意，需人工校验；几何以审定版为准”；
- 不做逐项拖拽/旋转/改字号；v1 只改图签字段和显示/隐藏备注。

---

## 9. DXF 差异核对方案（第一版重点）

### 9.1 核对物

1. **最终页 DXF**：`line-legend-A4.dxf`；
2. **符号证明页 DXF**：20 mm 符号、4×6 网格、带编号/名称/10 mm 辅助网格；
3. **实体清单**：`line-legend-manifest.json`；
4. **SVG 对照**：同版 `line-legend-A4.svg` / `line-legend-proof.svg`；
5. **校验记录**：`public/docs/line_legend/validation.md`。

### 9.2 核对步骤

| 步骤 | 做什么 | 通过标准 |
|---|---|---|
| V0 符号草图 | 打印/查看 proof SVG（20 mm），对照 YD/T 5015、YD/T 5241 和院图例，红笔标差异 | 24/24 能认出；重大差异先改草图再写代码 |
| V1 版面 | 看 A4 SVG：图框、图签、分组、列宽、溢出 | 1 页放下；无压字/出框；组头不跨页 |
| V2 CAD 打开 | 在 AutoCAD + 中望/浩辰各打开一次最终 DXF：`ZOOM E`、单位、范围、图层 | 无打开错误；范围 297×210；5 个图层可见 |
| V3 逐符号 | 打开 proof DXF，按 XL-01…XL-24 逐个对照 proof SVG | 每个符号的线段/圆/文字数量、位置一致 |
| V4 实体清单 | 对比 manifest 的实体数量/包围盒/文字 | 数量完全一致；包围盒偏差 ≤ 0.3 mm |
| V5 签字 | 校验人填写 `validation.md`，列出接受/修改项 | ≥22/24 首轮接受；一轮修订后 24/24 |

### 9.3 验收阈值

- 页面：297×210 ±0.5 mm；图框/图签位置 ±0.5 mm；
- 符号：24/24 在 12×12 框内，无压框、无重叠；包围盒偏差 ≤ 0.3 mm；
- DXF：0 缺失/多余实体（相对 manifest）；文字字符串完全一致；字高 ±0.2 mm；闭合多段线闭合标志正确；
- 视图：至少 2 个 CAD 软件打开正常；
- 记录：每个差异有“原因 / 处理 / 是否接受”，不接受“看起来差不多”这种结论。

### 9.4 校验记录模板

`public/docs/line_legend/validation.md`（实施阶段创建）：

```md
| 轮次 | 日期 | 校验人 | 版本/文件 | 接受 | 修改 | 结论 | 备注 |
|---|---|---|---|---|---|---|---|
| R1 | 2026-11-XX |  | line-legend-A4.dxf | 22/24 | 2 | 有条件通过 | XL-03 虚线偏密 |
| R2 | 2026-11-XX |  | line-legend-A4.dxf | 24/24 | 0 | 通过 |  |
```

---

## 10. 模块与文件

### 10.1 新增文件

| 文件 | 作用 |
|---|---|
| `src/tools/line_legend/LineLegendPage.vue` | 页面入口；A4 预览 + 导出按钮 |
| `src/tools/line_legend/types.ts` | `Discipline`、`Primitive`、`LegendSymbol`、`DrawEntity`、布局类型 |
| `src/tools/line_legend/symbols/line.ts` | 24 个线路符号的几何数据 |
| `src/tools/line_legend/symbols/index.ts` | 专业注册表；本期只导出 `line` |
| `src/tools/line_legend/legendLayout.ts` | 图框/图签/分组/单元格/分页计算，输出绝对 mm 坐标 |
| `src/tools/line_legend/legendSvg.ts` | `DrawEntity[]` → SVG |
| `src/tools/line_legend/legendDxf.ts` | `DrawEntity[]` → DXF |
| `src/tools/line_legend/legendManifest.ts` | `DrawEntity[]` → 实体清单 |
| `src/tools/line_legend/useLineLegend.ts` | 页面状态、默认文档、导出动作 |
| `src/tools/line_legend/__tests__/legendLayout.spec.ts` | 版面/分页/不重叠 |
| `src/tools/line_legend/__tests__/legendSvg.spec.ts` | SVG 结构/无 NaN/分组 |
| `src/tools/line_legend/__tests__/legendDxf.spec.ts` | 图元数量/闭合/文字/Y 翻转 |
| `src/tools/line_legend/__tests__/legendManifest.spec.ts` | 清单数量/包围盒 |
| `public/docs/line_legend/{tao,method,tech,tool}.md` | 工具文档 |
| `public/docs/line_legend/validation.md` | 人工校验记录（实施阶段创建） |
| `e2e/line-legend.spec.ts` | 可选：页面加载、预览、下载 |

### 10.2 修改文件（仅实施阶段 P3）

| 文件 | 改动 |
|---|---|
| `src/tools/toolData.ts` | 追加 `line_legend` 配置（图标、标签、文档类型） |

### 10.3 明确不改

- `src/tools/sheet_template/**`；
- `sheetTemplate.schema.json` / `sheetTemplateSchema.ts`；
- tool27 页面、JSON 导入导出、DXF/SVG 渲染；
- `src/views/layouts/ToolDetailView.vue`（`import.meta.glob` 自动发现 `*Page.vue`）。

### 10.4 依赖

不新增 npm 包；复用：

- `@tarikjabiri/dxf`（DXF）；
- `src/utils/download.ts` 的 `downloadBlob`（下载）；
- Vue 3 + Tailwind + daisyUI（页面）。

---

## 11. 实施阶段（获批后执行）

| 阶段 | 内容 | 交付 | 验收 | 估时 |
|---|---|---|---|---|
| P0 | 口径冻结 | 本计划 + 24 符号清单确认 | 你确认 §2/§6/§15 | 0.5 d |
| P1 | 数据 + 布局 + SVG | `types.ts`、`symbols/line.ts`、`legendLayout.ts`、`legendSvg.ts` | 24 符号 1 页 A4；单测通过 | 2 d |
| P2 | DXF + 清单 + proof | `legendDxf.ts`、`legendManifest.ts`、proof 页 | DXF 可在 CAD 打开；实体数量与清单一致 | 2 d |
| P3 | 页面 + 导出 + 注册 | `LineLegendPage.vue`、`useLineLegend.ts`、docs 骨架、`toolData.ts` | 浏览器预览/下载 SVG/DXF；`build:fast` 通过 | 1.5 d |
| P4 | 人工校验 + 修订 | `validation.md`、差异修订 | 24/24 接受；无阻塞差异 | 1.5 d |
| P5 | 可行性结论 | `docs/2026-11-XX-line-legend-feasibility.md` | Go/No-Go + 其他专业扩展估算 | 0.5 d |

总计约 **8 个工作日**（不含标准采购和评审排期）。

---

## 12. 测试与质量门

### 12.1 单元测试

- **布局**：1 页 4 组 24 项；组头/单元格不重叠；图签不与图例区重叠；分页时组不拆散；
- **符号**：24 个 `symbolId` 都能解析；每个符号的图元包围盒 ≤ 12×12；编号唯一；
- **SVG**：可被 `DOMParser` 解析；5 个图层存在；无 `NaN`/`undefined`；文字转义正确；
- **DXF**：包含 5 个图层；实体数量与 manifest 一致；闭合多段线 flag=1；无 `ARC`；文字样式存在；Y 翻转正确（用 1 个已知点断言）；
- **manifest**：每符号实体数量、包围盒、文字列表稳定；快照只对 2 个符号做，避免 24 个全量字符串快照过脆。

### 12.2 手工/端到端

- 页面加载后 A4 预览可见；
- “导出 SVG”“导出 DXF”各触发一次下载，文件非空；
- DXF 文件以 `SECTION` 段开头（允许 CRLF）；
- 浏览器 1440×900、1280×800 下预览不溢出面板；
- 至少 2 个 CAD 软件打开 DXF。

### 12.3 质量门

```sh
npm run type-check
npm run lint:check
npm run test:unit
npm run build:fast
```

全部通过才进入 P4 人工校验。

---

## 13. 风险与应对

| 风险 | 影响 | 应对 |
|---|---|---|
| 简化几何不被线路同事认可 | 返工或 No-Go | V0 先看 20 mm 草图，24 个逐个确认后再写代码 |
| DXF 线宽/虚线差异明显 | 观感不一致 | 先记录为已知差异；必要时 `LWPOLYLINE.constantWidth` 或后处理 370 组码 |
| 中文字体缺失 | CAD 里显示 `?` | 使用 `simhei.ttf`，备用宋体；在目标 CAD 上验证；实在不行文字转多段线（二期） |
| 文字宽度超框 | 名称/备注压线 | 名称 ≤ 8 字、备注 ≤ 12 字；预留 20% 宽度；不自动换行 |
| A4 空间不足 | 24 项放不下 | 3 列 × 2 行/组；必要时减到 20 项或分 2 页 |
| DXF 查看器差异 | AutoCAD 正常、国产 CAD 异常 | AutoCAD + 中望/浩辰各开一次；以两家都正常为准 |
| 人工校验排期 | 拖慢 P4 | 提前约 1–2 小时；只校 24 个符号，不做无限修订 |
| 范围蔓延到其他专业 | 8 天变 4 周 | 本期只做线路；其他专业只在枚举/UI 预留 |
| 标准版权 | 不能直接嵌入扫描图 | 只按标准重绘简化几何；文档注明参照标准号，不复制原图 |

---

## 14. 可行性判据（Go / No-Go）

| 判据 | Go | No-Go / 转向 |
|---|---|---|
| 版面 | 24 项 1 页 A4 放下，无压字/出框 | 减到 20 项或改 2 页 |
| SVG | 浏览器预览正常，5 图层清晰 | 先修布局/文字，再谈 DXF |
| DXF | 2 个 CAD 打开正常，0 缺失/多余实体 | 检查 Y 翻转/闭合/文字映射 |
| 差异 | 线宽/虚线/字高差异可解释、可接受 | 若线宽是硬伤，改 `constantWidth` 或后处理 |
| 人工校验 | ≥22/24 首轮接受，1 轮修订后 24/24 | 若 <18/24，简化方案不成立，转“标准符号库 + 更长时间” |
| 成本 | 8 天内完成样机 | 超过 10 天则缩范围或暂停 |

---

## 15. 待确认

1. **A4 方向**：默认横式 297×210，可以吗？如果必须纵式，列数/行高要改。
2. **24 个符号清单**：§6 是否有要加/删的？特别是“通信电缆”“活动连接器（SC/FC/LC 是否分型）”。
3. **图签字段**：8 项（工程名称/图名/图号/比例/日期/设计/制图/页码）够不够？是否需要会签、版本、修订栏？
4. **CAD 软件**：人工校验用哪个（AutoCAD 版本 + 中望/浩辰）？DXF 目标版本按库默认 AC1021（R2007+）可以吗？
5. **校验人**：线路专业由谁签字？能否在 P4 预留 1–2 小时？

---

## 16. 实施记录

- 2026-11-12：完成可行性计划；未写代码、未注册工具、未改 tool27。
- 待你确认 §15 后，再建分支 `feat/tool-29-line-legend`，按 P0–P5 执行，并在本文件回填实施记录。
