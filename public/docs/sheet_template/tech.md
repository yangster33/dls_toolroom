# 技术实现：纯浏览器图框图签生成

## 一、总体架构

```text
SheetDocument (schemaVersion 2)
└─ template: SheetTemplate   # 纸张、边距、图框、图签单元格（预设/用户文字+逐格样式）、字高、主题
        │
        ├─ buildSheetLayout() → SheetLayout（mm 坐标、线、文字、单元格）
        ├─ toSheetPage()      → SheetPage（图纸页契约：mm + contentArea + provenance）
        ├─ sheetToDxf()       → 单张 DXF R2010 ASCII 字符串
        ├─ sheetToDxfMulti()  → 多图幅并排 DXF 字符串
        └─ validateTemplate() → 结构/边距/字高/溢出/超框校验
```

核心不依赖 Vue，页面只负责交互和导出。

## 二、坐标与单位

- 所有几何坐标使用 **mm**；
- 画布 SVG `viewBox` 与纸张 1:1，坐标随预览缩放；
- DXF 模型空间 1:1 mm，`$INSUNITS = 4`；
- 打印时按 1:1 或“适合纸张”缩放。

## 三、JSON Schema

- 使用 JSON Schema Draft 2020-12；
- 顶层 `SheetDocument`：`schemaVersion`（固定 2）/ `template` / `exportedAt`；
- 不再有 `values` / `customFields` / `field`；
- 单元格只有 `label`（模板预设文字）、`text`（用户文字），以及 `fontFamily` / `fontSize` / `bold` / `textStyle` / `align` / `valign` / `border` 逐格样式；
- `$defs` 包含 paper、margins、frame、titleBlock、cell、grid、styles、textStyle、theme；
- 结构校验用 Schema，语义校验用 `validateTemplate(template)`：
  - 图签是否超出图框；
  - 单元格是否超出图签；
  - 字高是否低于图幅最小值（优先使用 `cell.fontSize`）；
  - 文字是否可能溢出（`cell.text ?? cell.label`）；
  - 边距是否超过纸张。

## 四、画布布局

- `buildSheetLayout()` 生成：
  - 纸张外边界、图框、对中符号、分区标记；
  - 图签外框、单元格边框；
  - 预设文字、用户文字、分区编号；
  - 每个单元格的命中框。
- `SheetCanvas.vue` 直接渲染布局，不生成中间 SVG 文件；
- 预览支持滚轮按光标缩放（0.2–3）与左键拖拽平移；预览为只读渲染，点击单元格联动右侧检查器；
- 图签编辑与图纸预览共享 `buildSheetLayout()`：表格只画网格、选中、空位和输入框，可见文字由
  `buildSheetLayout().texts` 经一层 SVG 叠层绘制（`viewBox` = 缩放后的图签矩形），因此与预览/DXF 逐 mm 一致。

## 五、DXF 导出

使用 MIT 许可的 `@tarikjabiri/dxf`：

- DXF R2007+ ASCII（AC1021），UTF-8；
- 单位 mm；
- 单张图层：
  - `SHEET-FRAME`：图框、对中、分区、分区编号；
  - `SHEET-TITLE`：图签外框、单元格、图签文字；
- 多图幅图层：每个图框独立 `SHEET-FRAME-<幅面>-<H/V>`，所有图签仍统一 `SHEET-TITLE`；
- 文字样式：`SHEET-TITLE` / `SHEET-BODY`，字体 `simhei.ttf`；
- 文字实体：`TEXT`，带水平/垂直对齐；
- 线实体：`LINE`；
- 浏览器中生成字符串，Blob 下载。

### Y 轴翻转

画布的 Y 轴向下，DXF 的 Y 轴向上。导出时统一做：

```ts
const flipY = (y: number) => paperHeight - y
```

- 所有 `LINE` 的起点/终点、`TEXT` 的插入点和对齐点都使用 `flipY`；
- 文字垂直对齐（Top / Middle / Bottom）与画布的 `dominant-baseline` 一一对应；
- 修复前图签会出现在右上角、分区编号压在框线上；修复后图签在右下角，分区编号在图框外侧。

### 字高校准

CAD 的 `TEXT` 高度是 cap height（大写字母高度），浏览器 `font-size` 是 em 尺寸。DXF 文字样式使用 `simhei.ttf`，其 `unitsPerEm = 256`、`sCapHeight = 176`，cap/em ≈ 0.6875。默认导出会统一乘这个比例：

```ts
const DXF_CAP_HEIGHT_RATIO = 0.6875
const height = text.fontSize * DXF_CAP_HEIGHT_RATIO * textScale
```

- 中文和英文使用同一比例，不再按文本内容分别放大/缩小；
- 校准后 CAD 里的视觉字高与浏览器预览一致，中文不会比正文大一圈；
- `textScale` 是导出面板的“字高倍率”，默认 1；
- 关闭“按预览视觉校准 DXF 字高”后，直接使用 `text.fontSize * textScale`，即名义字高。

> 旧版按“中文 1.12 / 英文 0.8”校准，中文会额外放大 12%，在 7~8mm 的图签行里直接压线；已废弃。

### 颜色分层

预览里的墨色分层在 DXF 里用 ACI 色号近似，避免图签标签和正文全黑：

- 正文、图框线：ACI 7（黑/白，随 CAD 背景）；
- 标签、分区编号（`muted`）：ACI 8（深灰）；
- 纸张边界（`grid`）：ACI 9（浅灰）。

### DWG 说明

原生 DWG 是封闭二进制格式，纯浏览器没有成熟可靠的写入方案。建议：

1. 导出 DXF；
2. 在 AutoCAD / 中望 / 浩辰中打开；
3. 另存为 DWG。

如必须原生 DWG，需要后端转换服务或桌面壳。

## 六、交互编辑

- `SheetCanvas.vue` 用 SVG 渲染，不用 Canvas，保证预览与导出同源；
- 预览是只读渲染：悬停看语义提示，点击单元格选中并联动右侧检查器；位置与行列结构只在“图签编辑”里改；
- 预览支持滚轮按光标缩放（0.2–3）与左键拖拽平移；
- 单元格面板保留文字输入和全部逐格样式：字体、字号、加粗、文字样式、水平/垂直对齐、边框；
- 网格 Shift/拖动多选后，一次修改应用到所有选中单元格；
- 位置与行列结构由“图签编辑”工具栏维护，不在属性面板里填坐标；
- 逐格 `fontFamily` / `fontSize` / `bold` 覆盖模板样式；测量、换行、校验、DXF 导出都使用同一解析；
- 全局字体通过 `styles.fontFamily` 控制，作为逐格未设置时的默认值；
- 撤销/重做使用整文档快照，拖动时只在结束时入栈；
- 方向键微调，Shift 加速；
- 中间画布 `sticky` 跟随窗口（`top: 78px`、`height: calc(100dvh - 94px)`），检查器不设内部滚动条；预览用 `fit` 模式按宽高两个方向适应窗口，手动缩放时退出 fit。

## 七、性能

- 图签通常几十个单元格，布局计算 < 1ms；
- DXF 字符串通常 < 200KB；
- DXF 字符串通常 < 200KB；
- 全部在浏览器完成，无需后端。

## 八、测试建议

- 纸张尺寸 / 横竖版；
- 边距与图框计算；
- 图签缩放（A5 窄幅）；
- 字高校验；
- 文字溢出校验；
- JSON 往返；
- DXF 包含 `SECTION`、`ENTITIES`、图层名、文字；
- 多图幅 DXF 的图层拆分与偏移；
- 固定模板快照测试。

## 九、网格模型与元素语义

### 1. 两种布局模式

```ts
titleBlock.layoutMode: 'absolute' | 'grid'
```

- `absolute`：传统 `x/y/w/h` 单元格，兼容旧模板；
- `grid`：行列轨道模型，当前默认。

```ts
interface TitleBlockGrid {
  columns: GridTrack[]   // 列宽 mm
  rows: GridTrack[]      // 行高 mm
  cells: GridCell[]      // row / col / rowSpan / colSpan
}
```

- 渲染时 `gridToAbsoluteCells()` 把网格换算成绝对坐标；
- 迁移时 `gridFromAbsolute()` 从唯一 x/y 提取轨道，并把同矩形上的“预设文字格 + 用户文字格”合并；
- `syncCellsFromGrid()` 把派生绝对单元格写回 `cells`，供导出兼容。

### 2. 网格操作

- 插入/删除行、列：自动平移单元格，跨过插入点时扩展 `rowSpan/colSpan`；
- 合并：选区必须完整包含已有单元格，部分重叠会拒绝；
- 拆分：把合并单元格拆成 1×1 网格；
- 归一化：按图签宽高缩放轨道；
- 等宽/等高：平均分配轨道；
- 内容自适应：按文字近似宽度/行数计算轨道，再归一化。

### 3. 元素语义

`buildSheetLayout()` 为每个线/文字/形状写入：

```ts
semanticId  // frame.top / symbol.centering.top / titleBlock.cell.xxx.value
name        // 图框线 / 对中符号 / 用户文字
standard    // GB/T 14689-2008 / GB/T 10609.1-2008
group       // frame.line / symbol.centering / titleBlock.value
layer       // frame / symbol / title / text
```

- 画布渲染时输出为 `data-*`，供 tooltip 和自动化测试使用；
- `ViewState` 单独保存元素显示开关，不进入 `SheetDocument`；
- `sheetToDxf(..., { viewState })` 和 `sheetToDxfMulti(..., { viewState })` 按分组过滤。

### 4. 显示状态

```ts
interface ViewState {
  showGrid: boolean
  showTooltips: boolean
  groups: Record<string, boolean>
}
```

- 默认关闭“装订边参考区”；
- 图层/元素开关不改变几何、尺寸和指标；
- 导出当前视图会移除隐藏元素，完整导出保留全部。

## 十、布局与单元格内容

### 1. 网站侧栏收缩

- `DlsSidebar.vue` 的 `collapsed` 状态在 `setup` 同步读 `localStorage`，首帧即按 56px 渲染，刷新不会先展开再收起；
- 折叠入口与“目录”标题同一行：展开时在右端，收起时居中在 56px rail 的图标列上；
- 收起态隐藏搜索框、分组标题、文字、页脚；放大镜作为导航第一项，点击展开并聚焦搜索；
- 导航行高 36px，图标 16px（20px 视觉槽），专业短标固定 20px，图标与短标对齐；
- 激活态用 `inset 2px` 主色竖条 + 8% 主色底，不再用 `border-left`；hover 只换底色 / 字色；
- 宽度与文字用 120ms 过渡，`prefers-reduced-motion` 下由全局规则关闭；
- 状态存 `localStorage['dls.sidebar.collapsed.v1']`，默认展开；
- 移动端 <1024 仍然是原汉堡抽屉，不应用窄栏。

### 2. 图框 / 图签双状态

- `centerTab === 'grid'` 为图签编辑，`centerTab === 'preview'` 为图纸预览（图框）；
- 严格互斥：`showFrameSettings` 控制图幅 / 边距 / 分区字高，`showTitleSettings` 控制图签 / 图签字体，`showCellPanel` 控制单元格；校验两种状态都保留；
- `sheetView.ts` 顶层组带 `scope: 'frame' | 'titleBlock' | 'both'`，`viewGroupsFor()` 返回“图框 + 辅助”或“图签 + 辅助”；“全部显示 / 隐藏”只遍历当前状态的组；
- 字体拆分：`title / body / note` 归图签，`zone`（分区编号）归图框，`label` 仅用于图签单元格标签；字体族 `styles.fontFamily` 两边共用，换图幅仍重算四类字高；
- 视图状态键 `dls.sheet-template.view.v1` 不变，切状态不清空选中单元格、显示状态和草稿。

### 3. 两栏 + 吸顶画布

- 两栏：画布 `1fr` + 右侧检查器 340px（≤1320 为 300px）；检查器合并原左右栏设置，按状态分组并折叠；
- `.workbench` 高度由检查器内容决定，不再固定；
- `.canvas-panel` `position: sticky; top: 78px; height: calc(100dvh - 94px)`；页面滚动时画布固定在站点 header 下方；
- `.inspector` 不设 `max-height` / `overflow`，右侧没有内部滚动条，页面滚动直接带走检查器；
- <1100 画布回到静态 `560px` 高，检查器落到画布下方；900px 以下单列、画布按内容高度；
- 工具页仍通过 `.tool-detail-sheet_template { overflow-y: visible }` 允许页面滚动到页脚。

### 4. 预览适应窗口

`SheetCanvas` 新增 `fit?: boolean`：

- `fit=true`：画布宽高 100%，SVG 保持默认 `preserveAspectRatio`，整张纸完整可见；
- `fit=false`：沿用 `width: zoom * 100%` 手动缩放；
- 预览工具栏 `+ / -` 自动退出 fit，“适应”恢复；手动缩放范围 0.2–3；
- 滚轮按光标位置缩放，左键拖拽修改滚动容器的 `scrollLeft/scrollTop`；
- 预览只读，左键任意处拖拽都是平移；单元格位置由“图签编辑”的行列工具维护。

### 5. 单元格文字与逐格样式

```ts
interface TitleBlockCell {
  label?: string      // 模板预设
  text?: string       // 用户输入
  fontFamily?: string
  fontSize?: number
  bold?: boolean
  textStyle?: string
  align?: TextAlign
  valign?: TextVAlign
  border?: boolean
}
```

- 显示文字：`cell.text ?? cell.label ?? ''`；
- 只有预设文字的格子直接输入时写回 `label`；已有用户文字或没有预设时写 `text`；
- “恢复预设”清空 `text`；
- 渲染解析：`fontFamily = cell.fontFamily ?? template.styles.fontFamily`，`fontSize = cell.fontSize ?? style.fontSize`，`bold = cell.bold ?? style.bold`；
- `validateTemplate()`、`autoFitGridColumns/Rows()`、DXF 共用同一解析；
- 图签编辑的可见文字来自 `buildSheetLayout().texts`，按 `scale`（默认 4px/mm）经 SVG 叠层绘制；网格只负责边框、选中、空位与输入框，标签超宽、换行、inline 判定都与预览同一份实现；
- `valign` 落位：label+value 上下排时 label 固定顶部，`valign` 只移动用户文字块；只有 label / 只有 value 的格子按 top / middle / bottom 贴边或居中；inline 格固定居中；
- 纸张常量随图签统一缩放一起缩：左右内边距 1.5mm、换行宽 3mm、inline 间距 3.5/4mm、标签最小 1.8mm 都乘 `textScale`；
- 模板预设由 `matchTemplateKind(template)` 比较 `titleBlock` + `styles` 推导：
  - 与 GB / 简洁 / 极简任一预设完全一致时返回对应 kind；
  - 改过单元格、结构、位置或字体样式后自动返回 `custom`；
  - 点预设时按当前图幅重建该预设的图签与默认字体；
- 网格 Shift/拖动多选后，检查器样式修改遍历选中单元格，一次 `mutate()` 入撤销栈；
- 画布点选会重置为单选。

### 6. 导出

- JSON / DXF 复用原有导出函数；PNG、JSON Schema、SVG 导出已移除；
- 单张 DXF 按两个块输出：`SHEET-FRAME-BLOCK` 与 `SHEET-TITLE-BLOCK`，图纸空间只放两个 `INSERT`；
- 多图幅 DXF 直接写实体，每个图框独立 `SHEET-FRAME-<幅面>-<H/V>`，所有图签统一 `SHEET-TITLE`；
- 多图幅 ZIP 用 `jszip` 打包，每个图幅一个 DXF；
- JSON 为 v2，不含 `values` / `customFields` / `field`；v1 不再导入；
- DXF 字体族仍用 CAD 文本样式，逐格字体族只在浏览器预览生效，字号/加粗/对齐写入 DXF；
- 导出前只把 `error` 级别问题显示为阻断提示，`warning` 折叠为一句提示。

### 7. 加长图幅

- `A3+1` / `A3+1/2` 只有横版，`isLandscapeOnlyPaper()` 统一收口；
- `PAPER_SIZES` 中按 `420 + 210` / `420 + 420` 定义，竖版字段只用于兜底，`paperDimensions()` 强制返回横版；
- 导入旧 JSON 或草稿时 `normalizePaperOrientation()` 强制归一到横版；
- 推荐字高复用 A3（5 / 3.5 / 2.5 / 1.8），分区数先沿用 A3 的 6×4；
- 图签仍 180×56，A3+ 图框可直接放下，不缩放；A5 竖版把整张图签等比缩到约 66%（约 118×36.7），不再只压 X，外框与字号用同一个 scale。

## 六、代码结构（2026-11 重构后）

```text
SheetTemplatePage.vue   # 编排：provide 编辑器 + 8 个检查器面板
panels/                 # PanelSection、画布/单元格/图幅/字体/图签/显示/校验/导出
useSheetEditor.ts       # 编辑器 facade（组合 editor/*）
editor/                 # 历史、选区、单元格、纸张、视图、视口、键盘、持久化
grid/                   # 网格命令 + GridToolbar / GridTable + 选区与尺寸拖拽
model/                  # 编辑器侧模型：网格、预设数据、校验、序列化
plot/                   # 出图内核：类型、纸张、布局、网格→单元格、DXF、图纸页契约
export/                 # JSON / DXF / 图纸页导出、批量、导入、Schema 校验
styles/                 # 全局 CSS，全部以 .sheet-page 为祖先
schema/sheetTemplate.schema.json  # 唯一 Schema 真源，运行时直接 import
```

约定：

- 每个生产文件 ≤500 有效行（当前最大 484）；
- 写文档一律走 `history.mutate`，一次用户操作一条历史；
- 显示开关以 `viewState.groups` 为单一真值；
- 网格表格与图纸预览共用 `model/layout/cellTypography` 的字号 / 标签缩放 / inline 判定；
- JSON Schema 只有 `schema/sheetTemplate.schema.json` 一份，不再保留 TS 手写副本或 `docs/assets` 拷贝。

## 十一、图纸页契约（2026-11-23）

`plot/` 是**出图内核**（17 个生产文件 / 约 1,470 有效行），对外只有 `plot/index.ts` 一个入口（43 个导出）。

边界（有测试守卫）：

- 内核内不 import `vue`、不 import 工具其他目录，只允许自身相对路径与 `@tarikjabiri/dxf`；
- 工具内其他文件（含测试）只能 `from './plot'`，深路径直接红；
- 守住这两条，整目录可以原样下沉到 `src/tools/shared/sheet/`，只改 import 前缀。

`toSheetPage(template)` 把模板烘焙成一张图纸页：

| 字段 | 说明 |
|---|---|
| `format` / `version` / `unit` / `axes` | `dls.sheet-page` / `1` / `mm` / `y-down`，恒定 |
| `paper` / `frame` / `titleBlock` | 纸面 mm 矩形 |
| `contentArea` | 保守内容区：图框扣除贴底或贴顶的图签带（A3 横 385×277 → 385×221） |
| `contentBounds` | 图框全内区（= `frame`） |
| `entities` | `lines` / `texts` / `rects` / `cells`，均为纸面 mm 几何 |
| `provenance` | 产出工具、模板 id、模板 `schemaVersion`、烘焙时间 |
| `world` / `scale` | 可选；缺省不落键 = 纸面直出 |

要点：

- 纯函数、不改入参、产物可 `JSON.stringify`（可选字段缺省时不落键）；
- `bakedAt` 可注入，便于“同一模板重复烘焙结果稳定”的断言；
- 消费方按“图框 1:1、内容 1/scale、线宽字号按打印 mm”三条铁律渲染，参考实现见 `scripts/sheet-page-preview.mjs`；
- 分幅、块库、图层注册表当前不做，等真实消费方证明需求后再加。
