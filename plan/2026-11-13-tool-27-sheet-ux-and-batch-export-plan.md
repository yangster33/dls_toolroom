# 工具 27 · 图框图签反馈修正、A3 加长图幅与多图幅导出计划

> 状态：**已实施（2026-11-13）**；A3+1 / A3+1/2 仅横版
> 分支：`feat/tool28-interactive`（仅提交 `sheet_template/**`、全局样式、工具元数据、文档与 e2e，未混入 room_layout 改动）
> 日期：2026-11-13
> 范围：`src/tools/sheet_template/**`、`e2e/sheet-template.spec.ts`、`public/docs/sheet_template/**`、`src/assets/main.css`、`src/tools/toolData.ts`、`src/tools/toolTaxonomy.ts`
> 不改：`schemaVersion: 2` 主结构、图签 180×56 模型、JSON 字段语义；新增图幅枚举值与可选 `zone` 文字样式属于兼容扩展

---

## 1. 目标

本轮要解决 6 条使用反馈，并补上实际工程常用的 **A3+1 / A3+1/2** 加长图框：

1. 暗色模式下“图签编辑”的单元格边线看不清；
2. 图纸预览支持左键拖拽平移、滚轮缩放；
3. 网格模板下“吸附 + 毫米下拉”是死控件，改为禁用并说明；
4. 分区编号“加粗”无效、“吸附”无反馈；
5. 增加多图幅“购物篮”导出，支持单个多图框 DXF 或 ZIP 多 DXF；
6. 删除 PNG / JSON Schema / SVG 导出，只保留 JSON 与 DXF。

交付顺序按“小修 → 交互 → 图幅/批量 → 清理 → 文档验收”，不引入新的状态管理库，不改 `schemaVersion`。

## 2. 已确认口径

| # | 决策 | 落地口径 |
|---|---|---|
| D1 | **图签等比缩放** | 所有图幅共用当前图签；A5 竖版等窄幅按图框宽度等比缩放，导出前给出“图签按 65% 缩放”提示 |
| D2 | **多 DXF 用 ZIP** | 使用已有依赖 `jszip` 打包 `sheet-pack.zip`，不连续触发多个下载 |
| D3 | **每个图幅单独选方向** | 购物篮按“图幅 × 方向”选择；同一图幅可同时勾选横版和竖版，生成两个作业 |
| D4 | **网格模式禁用吸附** | 网格模板的预览只读，吸附复选框与下拉禁用，附提示；绝对坐标模板保持可用 |
| D5 | **删除 PNG / Schema / SVG 导出** | 删除三个导出入口与 `exportPng/exportSchema/exportSvg`；保留 Schema 用于 JSON 导入校验 |
| D6 | **单 DXF 排布** | 从大到小、从左到右、同图幅先横后竖、底边对齐、图幅间距固定 20mm |
| D7 | **增强导出默认图签一致** | 所有图幅克隆当前模板，只换纸张与边距；图签结构、文字、样式、字体全部相同 |
| D8 | **新增 A3+1 / A3+1/2** | 仅横版；按第 4 节口径加入图幅列表、JSON Schema、推荐字高与图签缩放逻辑 |
| D9 | **图层规则** | 每个图框（图幅+方向）一个独立图层 `SHEET-FRAME-*`；所有图签的线、边框、文字统一 `SHEET-TITLE` |
| D10 | **本轮只出计划** | 不写代码、不改分支、不动工作区 |

## 3. 现状与问题定位

### 3.1 暗色单元格边线

- `TitleBlockGridEditor.vue` 的单元格边线使用 `var(--color-base-300)`（[TitleBlockGridEditor.vue:793](src/tools/sheet_template/TitleBlockGridEditor.vue#L793)）。
- 暗色主题中 `base-100` 与 `base-300` 亮度非常接近，例如 `gongcheng-dark` 为 0.198 / 0.303（[main.css:58](src/assets/main.css#L58)），1px 边线对比约 1.6–1.8:1，低于 3:1；表头、空槽同样偏弱。
- 结论：边线存在，但对比度不足，不是渲染缺失。预览画布的白纸是刻意保持打印所见即所得，不改纸色。

### 3.2 预览平移/缩放

- `SheetCanvas` 没有滚轮或平移逻辑；缩放只靠工具栏 `+ / −` 改 `zoom` 宽度百分比（[useSheetEditor.ts:622](src/tools/sheet_template/useSheetEditor.ts#L622)）。
- 默认 `fitMode = true`，由 flex 撑满；手动缩放范围 0.5–2.5，无法按光标位置缩放。

### 3.3 吸附是死控件

- 吸附的实际语义是“拖动单元格/缩放手柄时按 N mm 取整”（[SheetCanvas.vue:469](src/tools/sheet_template/SheetCanvas.vue#L469)），不是图纸比例或网格间距。
- 默认模板是网格模式，预览只读（[SheetTemplatePage.vue:159](src/tools/sheet_template/SheetTemplatePage.vue#L159)），单元格 `pointerdown` 在只读时直接 return（[SheetCanvas.vue:474](src/tools/sheet_template/SheetCanvas.vue#L474)），所以拖动不会发生。
- 背景网格固定 10mm（[SheetCanvas.vue:332](src/tools/sheet_template/SheetCanvas.vue#L332)），不随下拉变化；键盘微调固定 1/5mm，也不走吸附。

### 3.4 分区编号加粗/吸附

- 引擎生成分区编号时把 `bold` 写死为 `false`、颜色固定 `muted`（[sheetTemplate.ts:1904](src/tools/sheet_template/sheetTemplate.ts#L1904) 起四处），`textStyles.label.bold` 从未被读取；所以预览、DXF 都不会变粗。
- “吸附”按钮本身有效（[useSheetEditor.ts:376](src/tools/sheet_template/useSheetEditor.ts#L376)），但默认 3.5 已在标准系列里，点击数值不变；且 `label` 同时被图签标签复用，改分区字号会连带改“设计/审核”等标签，缺少 toast 反馈。

### 3.5 导出能力

- 当前只导出当前一张图纸：`exportDxf` 直接读 `doc.value.template`（[useSheetExport.ts:117](src/tools/sheet_template/useSheetExport.ts#L117)）。
- DXF 所有文字统一放 `SHEET-TEXT`，图签线与图签文字不在同一层（[sheetDxf.ts:20](src/tools/sheet_template/sheetDxf.ts#L20)）。
- 导出区仍有 Schema、SVG、DXF 五个按钮（[SheetTemplatePage.vue:820](src/tools/sheet_template/SheetTemplatePage.vue#L820)）；PNG 只有函数没有入口（[useSheetExport.ts:56](src/tools/sheet_template/useSheetExport.ts#L56)）。

## 4. 图幅扩展：A3+1 / A3+1/2

### 4.1 尺寸口径

基本幅面不变：

| 图幅 | 竖版（宽×高，mm） | 横版（宽×高，mm） |
|---|---|---|
| A0 | 841×1189 | 1189×841 |
| A1 | 594×841 | 841×594 |
| A2 | 420×594 | 594×420 |
| A3 | 297×420 | 420×297 |
| A4 | 210×297 | 297×210 |
| A5 | 148×210 | 210×148 |

加长图幅**只有横版**，按“以 A3 长边 420 为基数、按 1/2 或 1 倍加长”：

| 代号 | 横版（宽×高，mm） | 计算 |
|---|---|---|
| A3+1/2 | 630×297 | 420 + 210 |
| A3+1 | 840×297 | 420 + 420 |

说明：

- A3+1 与 A2 的面积相同（均为 249,480 mm²），但按“A3 加长序列”排在 A2 之后，便于和基本幅面区分；
- 如果贵院口径是“短边 297 递增”，则 A3+1/2 = 297×568.5、A3+1 = 297×717；如果按 GB/T 14689 的短边整数倍，则 A3×3 = 297×891、A3×4 = 297×1189。**无论哪种，只需改 `PAPER_SIZES` 的数值，其他实现不受影响**；
- 当前实现按 630 / 840 落地，并强制横版；最终数值如与院标不同，改 `PAPER_SIZES` 与 `method.md` 即可。

### 4.2 代码改动

| 位置 | 改动 |
|---|---|
| `sheetTemplate.ts` | `PaperSize` 增加 `'A3+1' \| 'A3+1/2'`；`PAPER_SIZES` 增加两项；`FONT_SIZE_TABLE` 复用 A3 字高（5 / 3.5 / 2.5 / 1.8）；`zoneCount` 对加长 A3 沿用 A3 横版 6×4；`isLandscapeOnlyPaper` / `normalizePaperOrientation` 强制横版 |
| `sheetTemplate.schema.json` | `paper.size` 枚举增加两个值（[sheetTemplate.schema.json:77](src/tools/sheet_template/sheetTemplate.schema.json#L77)） |
| `sheetTemplateSchema.ts` | 内联 Schema 同步枚举（[sheetTemplateSchema.ts:51](src/tools/sheet_template/sheetTemplateSchema.ts#L51)） |
| `sheetTemplateUi.ts` | `paperSizes` 增加两项（[sheetTemplateUi.ts:7](src/tools/sheet_template/sheetTemplateUi.ts#L7)）；页面的 `segmented.six` 改为 4 列或允许换行 |
| `sheetTemplate.ts` | `paperDimensions`、`recommendedFontSizes`、`formatPaper` 自动覆盖新图幅 |
| 测试 | 增加横竖版尺寸、Schema 校验、推荐字高、图签缩放断言 |

### 4.3 图签与缩放

- 图签仍为 180×56，位置默认右下；
- A3+1 / A3+1/2 图框宽 630/840（横版）或 267（竖版），180mm 图签可直接放下，**不缩放**；
- 只有 A5 竖版（图框宽 118mm）会缩放到 65.6%，导出前在购物篮中显示“图签 66%”；
- 加长图幅的分区数先不增加，避免超出本轮范围；如院标要求更多分区，可在 JSON 的 `frame.zoneColumns/zoneRows` 覆盖，后续再考虑按长度自动分区。

## 5. 六项改动

### 5.1 暗色模式单元格边线

**方案**：新增图纸专用 token，不动全站 `base-300`。

```css
/* main.css 或 sheet 页面公共样式 */
[data-theme] {
  --sheet-cell-line: color-mix(in oklab, var(--color-base-content) 16%, transparent);
}
[data-mode='dark'] {
  --sheet-cell-line: color-mix(in oklab, var(--color-base-content) 30%, transparent);
}
```

- `.grid-table`、`.grid-cell`、`.grid-col-header`、`.grid-row-header`、`.grid-empty-slot` 统一改用 `--sheet-cell-line`；
- `no-border` 虚线仍用 `base-content 18%`，选中/合并状态保持现有主色/警告色；
- 暗色下如果 1px 仍偏弱，允许在暗色媒体域把单元格线加到 1.5px，但不要全局改粗。

**验收**：四套主题 × 明暗切换后，普通格、合并格、空槽、表头的边线在 100% 缩放下可分辨；截图留档。

### 5.2 预览左键平移与滚轮缩放

**原则**：保留现有滚动容器与 `fit` 语义，先不做 transform 视口重构。

1. **滚轮缩放**
   - 在 `.canvas-scroll` 上监听 `wheel`（`passive: false`），只对悬停画布生效，`preventDefault` 阻止页面滚动；
   - 缩放范围放宽到 0.2–3；`deltaY` 换算为乘法系数（如 `1.1 ** (-deltaY / 100)`）；
   - 以光标为锚点：缩放前记录光标在 `scrollWidth/scrollHeight` 中的比例，`nextTick` 后按新尺寸反算 `scrollLeft/scrollTop`，保持光标下的纸面点不跑；
   - 从 `fit` 状态开始滚轮时，以 `currentFitZoom()` 为基准退出适应。

2. **左键拖拽平移**
   - 网格模板预览只读：在画布任意处按住左键拖动即平移；
   - 绝对坐标模板：单元格/手柄上的 `pointerdown` 已被 `.stop` 拦截，仍用于移动单元格；空白处左键拖动平移；中键或空格+左键可在任意处平移；
   - 使用 `pointer capture`，移动超过 3px 才认定为拖拽，避免误伤点击选中；光标 `grab/grabbing`；
   - `fit` 模式下没有溢出，拖拽无效果，可忽略或显示“已适应窗口”。

3. **工具栏**
   - `+ / −` 与滚轮共用 `zoom` 状态；`适应` 恢复 `fitMode`；
   - `zoomLabel` 在 fit 时显示“适应”，手动后显示百分比。

**验收**：滚轮缩放时光标下的图框角点基本不动；拖动可平移；单击仍能选中单元格；绝对坐标拖动单元格不触发平移；e2e 覆盖 wheel、drag、适应。

### 5.3 网格模式禁用吸附

- 网格模板（`isGridMode`）下，“吸附”复选框与毫米下拉 `disabled`，加 `title` 或旁注：“网格模板的图签在‘图签编辑’里改，预览只读；吸附仅对绝对坐标模板的拖动生效。”
- 绝对坐标模板保持现有行为；
- 建议把标签从“吸附”改为“拖动吸附”，避免被理解为图纸比例；
- 可选：绝对坐标下方向键微调也使用该步长，保持语义一致。

**验收**：网格模式控件灰显且有说明；绝对坐标模板拖动仍按 1/2/5/10mm 取整。

### 5.4 分区编号加粗与吸附

**方案**：把分区编号从 `label` 中拆出来，新增 `textStyles.zone`，避免改分区字号连带改图签标签。

| 项 | 改动 |
|---|---|
| 默认样式 | `zone`：`fontSize = 推荐 note 字高`、`lineHeight 1.1`、`bold false`、`widthFactor 1` |
| 预设 | `textStylesFor()` 生成 `zone`；`ensureTextStyles()` 对旧 JSON 补齐 `zone`（取 `label` 或推荐值） |
| 引擎 | 分区编号四处改用 `textStyles.zone` 的 `fontSize` 与 `bold`，颜色仍 `muted`（[sheetTemplate.ts:1904](src/tools/sheet_template/sheetTemplate.ts#L1904)） |
| 面板 | `zoneFontRows` 的 key 改为 `zone`；`snapFont('zone')`；`applyRecommendedZoneFont()` 写 `zone` |
| 换图幅 | `applyRecommendedFontsInternal()` 同步重算 `title / body / note / zone`，保持换图幅自动推荐字高的旧行为 |
| 反馈 | 吸附后 `flash('分区字高 3.4 → 3.5 mm')`；加粗改动即时反映到预览 |
| 兼容 | `textStyles` 是开放对象，Schema 不需要改；旧 JSON 导入时补齐，不影响 `schemaVersion` |
| 文档 | `tool.md` / `tech.md` 中“分区编号使用 label 字高”改为“使用 `textStyles.zone`” |

**验收**：勾选“粗”后分区编号在预览与 DXF 中变粗；点“吸附”有数值变化和 toast；图签标签不再随分区字号变化。

### 5.5 多图幅“购物篮”导出

#### UI

导出区调整为：

```text
导出
├─ 导入 JSON / 导出 JSON
├─ 导出 DXF（当前图幅）
└─ 多图幅导出
   图幅        横版   竖版
   A0          [ ]    [ ]
   A1          [ ]    [ ]
   A2          [ ]    [ ]
   A3+1        [ ]    [ ]
   A3+1/2      [ ]    [ ]
   A3          [ ]    [ ]
   A4          [ ]    [ ]
   A5          [ ]    [ ]
   [全选横版] [全选竖版] [清空]
   输出： (•) 单个 DXF（全部图框并排）  ( ) ZIP（每图幅一个 DXF）
   [导出 3 个图幅]
```

- 状态形如 `Record<PaperSize, { landscape: boolean; portrait: boolean }>`，与 `SheetDocument` 分离，不进入撤销历史；
- 默认勾选当前图幅与当前方向；其余不选；
- 每个作业显示图签缩放提示（A5 竖版“图签 66%”）；
- 可把选择存到 `localStorage['dls.sheet-template.batch.v1']`，刷新后恢复。

#### 单个多图框 DXF

新增 `sheetToDxfMulti(jobs, options)`，与单张 `sheetToDxf` 并存：

1. **排序**：按固定等级 `A0 > A1 > A2 > A3+1 > A3+1/2 > A3 > A4 > A5`，同级先横后竖；
2. **排布**：从左到右一行，间距 20mm，底边对齐：
   - `x` 游标从 0 开始，`y = 0`；
   - 每张纸局部坐标仍用 `flipY = paper.h - y`，再叠加 `offsetX`；
   - 下一张 `x += paper.w + 20`；
3. **图层**：

| 内容 | 图层 |
|---|---|
| 纸张边界、图框线、对中符号、分区标记、分区编号 | `SHEET-FRAME-<幅面>-<H/V>`，例如 `SHEET-FRAME-A2-H`、`SHEET-FRAME-A3-1-2-V` |
| 图签外框、单元格边框、标签文字、用户文字 | `SHEET-TITLE`（所有图幅共用） |

4. **实现方式**：批量导出直接写 LINE/TEXT 实体，不走 `SHEET-FRAME-BLOCK` / `SHEET-TITLE-BLOCK`，避免块坐标是页面绝对坐标导致并排重构；单张导出保持现有两个块 + 两个 INSERT；
5. **文字样式**：仍用 `SHEET-TITLE` / `SHEET-BODY`；加粗、对齐、字高按现有规则；
6. **范围**：`$EXTMIN = (0,0)`，`$EXTMAX = (总宽, 最大纸高)`；
7. **图层名安全**：`+`、`/` 不进图层名；`A3+1/2` 映射为 `A3-1-2`，`A3+1` 映射为 `A3-1`。

#### ZIP 多 DXF

- 每个作业调用现有 `sheetToDxf(template)` 生成单张 DXF；
- `JSZip.file(filename, dxf)` 打包，`generateAsync({ type: 'blob' })` 后 `downloadBlob`；
- 文件名：`sheet-<safe-size>-<orientation>.dxf`，如 `sheet-A3+1-2-landscape.dxf`；包名 `sheet-pack.zip`；
- 失败时提示具体图幅，不生成半包。

#### 验收

- 单 DXF 中每张纸都能在 CAD 中看到独立图框图层；所有图签实体在 `SHEET-TITLE`；
- 图幅不重叠、底边对齐、顺序符合 D6；
- ZIP 内文件数与勾选作业数一致，文件名可读；
- A5 竖版有缩放提示，导出后图签比例正确。

### 5.6 删除 PNG / Schema / SVG 导出

| 删除项 | 说明 |
|---|---|
| `exportPng()` | 当前无 UI 入口，按 D5 一并删除 |
| `exportSchema()` | 删除下载入口；`SHEET_TEMPLATE_SCHEMA` 保留用于导入校验 |
| `exportSvg()` | 删除导出入口；`sheetSvg.ts` 若无其他调用则整体删除（含 `sheetToInteractiveSvg`） |
| 按钮 | 导出区删除 PNG / Schema / SVG 按钮，只留 JSON 与 DXF |
| 页面文案 | 顶部描述改为“JSON / DXF 导出” |
| 测试 | 单测中 SVG 相关断言改为 `buildSheetLayout` 或 DXF 断言；删除对 `sheetToSvg` 的引用 |
| 文档 | 更新 `tool.md`、`tech.md`、`method.md` 与页面描述 |

注意：`sheetTemplate.schema.json` 静态文件保留给外部校验使用，但不再提供页面下载入口。

## 6. 数据与兼容

| 项 | 处理 |
|---|---|
| `PaperSize` 新增值 | JSON Schema 枚举同步；旧版 JSON 不含新值，不受影响 |
| `textStyles.zone` | 可选样式；旧 JSON 导入时 `ensureTextStyles` 补齐；`matchTemplateKind` 比较前先补齐 |
| 批量选择 | 只存 localStorage，不写入 `SheetDocument`，不参与撤销/导出 JSON |
| 图层变化 | 单张导出标题文字从 `SHEET-TEXT` 改为 `SHEET-TITLE`，图框文字归 `SHEET-FRAME`；`SHEET-TEXT` 不再创建 |
| 旧 DXF 消费方 | 若外部脚本依赖 `SHEET-TEXT`，需在发布说明中标注；建议同步更新文档 |

## 7. 任务拆分与工作量

| 阶段 | 内容 | 预估 |
|---|---|---|
| P0 | #1 暗色边线 token + 四主题核对 | 0.5d |
| P0 | #3 网格模式禁用吸附 + 提示 | 0.25d |
| P0 | #4 `zone` 样式、引擎加粗、吸附 toast | 0.75d |
| P1 | #2 滚轮缩放 + 左键平移 + e2e | 1.5d |
| P1 | #6 删除 PNG/Schema/SVG、删 `sheetSvg.ts`、改测试/文案 | 0.5d |
| P2 | A3+1 / A3+1/2 图幅、Schema、字高、图签缩放 | 0.5d |
| P2 | #5 购物篮 UI + 单 DXF 多图框 + ZIP | 2d |
| P3 | 文档、截图、进度台账、CAD 人工核对 | 1d |
| 合计 | | **约 6–7 人天** |

建议拆分两个提交批次：

1. **修正批**：#1 + #3 + #4 + #6（低风险、可先验收）；
2. **图幅/交互批**：A3+ 图幅 + #2 + #5（涉及导出格式和交互，单独一轮回归）。

## 8. 测试与验收

### 8.1 单元测试

- `paperDimensions` 对 A3+1 / A3+1/2 横竖版返回正确尺寸；
- Schema 校验接受新增图幅枚举，旧图幅不受影响；
- `buildSheetLayout` 中分区编号的 `bold` 跟随 `textStyles.zone.bold`；
- `snapToSeries` / `zone` 字号吸附；
- `sheetToDxfMulti`：
  - 每个作业有独立 `SHEET-FRAME-*` 图层；
  - 图签线/文字全部在 `SHEET-TITLE`；
  - 第二张的 X 偏移 = 第一张宽度 + 20mm；
  - 图幅不重叠；
- 文件名 slug：`A3+1/2` → `A3+1-2`。

### 8.2 e2e

- 暗色主题下单元格边线可见（截图或 computed style 断言）；
- 滚轮改变画布宽度并以光标为锚点；
- 左键拖拽改变 `scrollLeft/scrollTop`；
- 网格模板预览的吸附控件禁用；绝对坐标模板仍可用（可用绝对坐标 JSON 导入）；
- 勾选 2 个图幅 → 导出 ZIP，下载文件非空且包含对应 DXF；
- 单 DXF 导出成功，文件名含图幅信息。

### 8.3 人工核对

- AutoCAD / 中望 / LibreCAD 打开单 DXF：图层列表、图签图层、图幅顺序、底边对齐；
- 打开 ZIP 内逐一 DXF：图幅正确、图签内容一致；
- A5 竖版：图签缩放比例与提示一致；
- 四套主题明暗截图：单元格边线、预览、图签文字。

## 9. 风险与回退

| 风险 | 处理 |
|---|---|
| A3+ 尺寸口径与院标不一致 | 只改 `PAPER_SIZES` 一处；实施前确认并写入 `method.md` |
| 单 DXF 总宽约 5.2m，部分查看器滚动不便 | 先按 D6 单行；如反馈强烈，再加“每行 N 张/间距”选项，不改核心 |
| 单张导出图层变化影响外部脚本 | 发布说明标注；保留单张导出块结构不变，仅换文字图层 |
| A5 竖版图签缩放后字高偏小 | 购物篮显示缩放比例；必要时提示改用 A5 横版或 A4 |
| 平移与单元格拖动冲突 | 只读模式任意拖；可编辑模式仅空白处拖，中键/空格可任意拖 |
| 删除 SVG/PNG 影响既有用法 | 按 D5 执行；文档与页面文案同步，导入不受影响 |
| `zone` 样式迁移遗漏 | `ensureTextStyles` 统一补齐；导入/草稿恢复两条路径都调用 |
| 批量 DXF 图层名兼容性 | 只用 ASCII、`-`、数字；避免 `+`、`/`、空格 |

## 10. 已实施口径与后续确认

已按以下口径落地：

1. A3+1 / A3+1/2 仅横版，尺寸按 630×297 / 840×297；如院标口径不同，只改 `PAPER_SIZES`；
2. 分区数先沿用 A3 横版 6×4；可在 JSON 的 `frame.zoneColumns/zoneRows` 覆盖；
3. 同一图幅可同时勾选横版+竖版，按两个作业处理；
4. 单张导出的文字图层已从 `SHEET-TEXT` 并入 `SHEET-FRAME` / `SHEET-TITLE`；
5. 批量导出暂不生成 `manifest.json`，ZIP 内只有每个图幅的 DXF。

## 11. 实施记录（2026-11-13）

| 项 | 落地 |
|---|---|
| 暗色边线 | `--sheet-cell-line` token，`TitleBlockGridEditor.vue` 统一引用 |
| 吸附 | 网格模式禁用复选框与下拉，标签改为“拖动吸附” |
| 分区字高 | 新增 `textStyles.zone`，引擎读取 `zone.bold`，吸附有 toast |
| 预览 | 滚轮按光标缩放 0.2–3；左键拖拽平移；网格模板从图签区域也可平移 |
| 加长图幅 | A3+1 / A3+1/2 横版，Schema、推荐字高、UI、导入归一 |
| 导出 | 删除 PNG / Schema / SVG；新增多图幅购物篮、单 DXF 分层、ZIP 多 DXF |
| 文档 | `tool.md` / `tech.md` / `method.md` / `tao.md` 同步 |

验证：

- `pnpm exec vue-tsc --build` 通过；
- `pnpm exec vitest run src/tools/sheet_template` 通过（41 条）；
- 新增 e2e：预览缩放/平移、A3+ 横版、批量 DXF/ZIP；
- 未改动 `src/tools/room_layout/**`、`e2e/room-layout.spec.ts` 等并行工作内容。

---

> 本文件只描述方案，不包含代码改动；确认口径后再按第 7 节顺序实施。
