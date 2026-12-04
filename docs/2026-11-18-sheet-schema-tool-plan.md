# 2026-11-18 · 表格模式（Schema）生成与校验工具 · Plan

- 日期：2026-11-18
- 状态：待实施（P1 未开工，本文件为立项与排期冻结稿）
- 工具代号：`sheet_schema`（工作名「表模式工坊」）
- 形态：浏览器端纯静态工具（沿用 `src/tools/<toolId>/` 范式，无后端）
- 上游讨论：2026-11-18 会话（schema → 模板 → 预览试填 → 校验 → 分割/合并 五段闭环）
- 已确认默认口径：见 §0

---

## 0. 三个已确认的默认口径

| # | 决策 | 口径 | 被否决的方案 |
|---|---|---|---|
| 1 | `key` 的含义 | key = **结构指纹**（canonical 化后的 sha256 取前 10 位十六进制），配套本地 schema 注册表 | key = JSON 里某个字段名（会撞车）；key = 完整 JSON 字符串（不可读、不可比较） |
| 2 | 模板里的 schema 可见化 | 主 sheet 保持纯净（表头 + 数据）；schema 走「说明 sheet + 表头批注 + DataValidation 下拉/范围 + 隐藏 `__meta` + 文本列格式 + 只锁表头」六件套 | 主 sheet 第 2 行插说明行（污染数据区，用户删行即错乱） |
| 3 | MVP 范围 | 只做平表（单数据 sheet、无嵌套对象列）；合并冲突默认「报错中止」 | 一次做到嵌套/跨文件引用（表头无法一一映射，合并必塌） |

---

## 1. 目标与非目标

### 1.1 目标

1. 在 UI 里定义「表模式」：列名、字段名、类型、必填、唯一、枚举、正则、范围、长度、默认值、说明、示例。
2. **预览试填**：用同一套校验内核即时验证「这个 schema 是不是我想要的」（schema 的 TDD）。
3. 导出两件产物：`schema.json`（含 `key`）与 `{name}__{key}.xlsx` 模板（模板自解释，每一列的规则都能在文件里被看见）。
4. 用 `key` 校验用户填好的 `.xlsx / .csv`，输出**结构化**错误报告（行列坐标 + 规则 + 期望/实际 + 层级）。
5. 只有 `PASS` 的文件进入「分割 / 合并」池；分割产物仍 `PASS`；合并产物**再校验一次**。

### 1.2 非目标（P1 明确不做）

- 嵌套 schema（对象列 / 数组列）、多数据 sheet、跨文件引用校验；
- 公式单元格求值（取缓存值）；
- 把 JSON Schema 作为运行时唯一真相（JSON Schema 是**导出与互操作产物**，见 §3.4）；
- 中心化 schema 服务（注册表只在浏览器本地，可整体导出/导入）；
- 图表、透视、格式化报表。

---

## 2. 模块结构

```
src/tools/sheet_schema/
├─ SheetSchemaPage.vue          # 工作台外壳（左列定义 / 中预览 / 右操作与报告）
├─ ColumnEditor.vue             # 列定义编辑器（拖拽排序、类型切换、枚举编辑）
├─ PreviewGrid.vue              # 预览试填网格（错误单元格标红 + hover 规则原因）
├─ ValidateReportPanel.vue      # 报告面板（按层级筛选、点击跳转单元格）
├─ sheetSchema.ts               # 类型定义 + 默认值 + 归一化（trim/NFKC 开关）
├─ sheetSchemaKey.ts            # canonical 化 + 指纹 + 兼容性判定（compatible / breaking）
├─ sheetSchemaCompile.ts        # 列模型 → JSON Schema（ajv 可校验）
├─ schemaRegistry.ts            # IndexedDB 注册表（key → schema 快照，可整体导出/导入）
├─ validator.ts                 # 校验内核（纯函数，L0~L3），无 Vue 依赖
├─ templateExport.ts            # exceljs 生成模板（数据/说明/__meta + 批注 + 验证 + 保护）
├─ fileIngest.ts                # xlsx/csv 读取、sheet 选择、编码兜底、表头模糊匹配
├─ splitMerge.ts                # 分割 / 合并（含不变量自检）
├─ sheetSchema.schema.json      # 元 schema，对 schema.json 自校验（ajv）
├─ useSheetSchemaStore.ts       # 页面状态（当前 schema / 报告 / 文件池）
├─ __tests__/…                  # vitest
└─ SheetSchemaPage.css
```

注册与文档（沿用现有工具的接入方式）：

| 位置 | 改动 |
|---|---|
| `src/tools/toolData.ts` | 新增一项：`id: 'sheet_schema'`、名称、描述、icon、tags、`docTypes: ['tao','method','tech','tool']` |
| `src/tools/toolTaxonomy.ts` | 新增 `sheet_schema: { profession: 'other', action: 'generate', output: 'XLSX / CSV / JSON' }` |
| 页面解析 | `ToolDetailView.vue` 的 glob 按目录名自动映射，目录名 = toolId 即可 |
| `public/docs/sheet_schema/` | `tao.md / method.md / tech.md / tool.md` 四件套 |
| `docs/` | 本 plan + 实施回填记录 |

与既有工具的关系：`sheet_template` 是「画表格 → 出 DXF」，数据模型不同，**不复用** `SheetCanvas` / `useSheetEditor`；只复用文档范式、报告组件（`src/tools/shared/report.ts`）、`useCheckConfirmations`、exceljs 导出套路。

---

## 3. 数据模型

### 3.1 schema 文档（草稿）

```jsonc
{
  "sheetSchema": "1.0",
  "id": "uuid-or-slug",
  "name": "机组巡检记录",
  "description": "月度巡检填报表",
  "mode": "flat",
  "primaryKey": ["device_id", "date"],      // 可空；空则不做 L3 主键唯一性
  "strict": {
    "columns": true,      // 缺失/多余列报错
    "order": false,       // 列顺序是否敏感
    "trim": true,         // 首尾空白归一化
    "nfkc": true          // 全角→半角归一化
  },
  "columns": [
    {
      "key": "device_id",
      "title": "设备编号",
      "type": "string",
      "required": true,
      "unique": true,
      "pattern": "^[A-Z]{2}\\d{6}$",
      "length": [8, 8],
      "textFormat": true,          // 模板强制文本列
      "width": 16,
      "description": "两位字母 + 六位数字，如 AC000123",
      "example": "AC000123"
    },
    {
      "key": "date",
      "title": "巡检日期",
      "type": "date",
      "required": true,
      "dateFormats": ["yyyy-MM-dd"],
      "width": 14
    },
    {
      "key": "status",
      "title": "状态",
      "type": "enum",
      "enum": ["正常", "异常", "停用"],
      "default": "正常",
      "width": 10
    }
  ]
}
```

### 3.2 列字段

| 字段 | 类型 | 说明 | P1 |
|---|---|---|---|
| `key` | string | 字段名（英文/下划线），导出 JSON 与程序取值用 | ✅ |
| `title` | string | 中文列名，即表头文案 | ✅ |
| `type` | `string \| number \| integer \| boolean \| date \| enum` | 六种 | ✅ |
| `required` | boolean | 必填（归一化后非空） | ✅ |
| `unique` | boolean | 列内唯一（L3） | ✅ |
| `enum` | string[] | `type=enum` 必填 | ✅ |
| `pattern` | string | 正则（ECMA，去掉首尾 `/`） | ✅ |
| `min` / `max` | number | 数值范围 | ✅ |
| `length` | [number, number] | 字符串长度范围 | ✅ |
| `dateFormats` | string[] | 显式白名单，不自动猜 | ✅ |
| `default` | string | 模板与合并时的填充值 | ✅ |
| `textFormat` | boolean | 模板列强制文本格式（长编号必备） | ✅ |
| `width` | number | 列宽（**不入 key**） | ✅ |
| `description` | string | 列说明（**不入 key**，进批注与说明 sheet） | ✅ |
| `example` | string | 示例值（**不入 key**） | ✅ |

### 3.3 key 的计算（决定成败的地方）

**参与 key 的字段（结构指纹）**：`columns[].{key,title,type,required,unique,enum,pattern,min,max,length,dateFormats,default,textFormat}` + `primaryKey` + `strict.{columns,order,trim,nfkc}`。

**不参与 key 的字段（展示层）**：`id`、`name`、`description`、`width`、`description`、`example`、`createdAt`。

> 理由：改一个列宽或补一句说明就换 key 的话，用户所有历史文件会瞬间「对不上」，这个工具会被判定为坏了。指纹只该反映**校验语义**。

canonical 化规则（必须完全确定，否则指纹不稳）：

1. 列**保持顺序**（列顺序本身语义化，`strict.order=true` 时更是）；
2. 对象键按字典序输出；数字用最短十进制表示；不写 `undefined`/`null`/空字符串字段；
3. `enum` 去重后**排序**（顺序不影响校验）；`primaryKey` 保持用户顺序；
4. 布尔恒为 `true/false`，不写 `1/0`；
5. `JSON.stringify` 后再取 `sha256`，取前 10 位小写十六进制 → `key`；
6. 注册表内若出现 **同 key 不同 schema**，视为规范化 bug 哨兵，直接报错并阻止写入（不静默覆盖）。

### 3.4 与 JSON Schema 的关系

- UI 编辑的是**轻量列模型**，导出时**编译**成 JSON Schema（供 ajv 8 / 第三方系统消费）；
- 运行时校验以 `validator.ts` 为准（先做类型归一再判约束），因为 Excel 单元格没有类型形状（§9）；
- 元 schema（`sheetSchema.schema.json`）用 ajv 自校验 `schema.json`，保证注册表里永远是合法文档；
- 类型映射：`string→string`、`number/integer→number`、`boolean→boolean`、`date→string(format: date)`、`enum→enum`；另有 `textFormat` 列在编译产物里注明字符串优先。

### 3.5 兼容性判定（schema 版本演化）

| 变更 | 判定 | 处理 |
|---|---|---|
| 新增**可选**列（带 default） | compatible | 旧数据可校验，报告提示「缺失新列已按 default 补齐」 |
| 放宽约束（required→可选、扩大 min/max、放宽 pattern、enum 追加） | compatible | 旧数据只需重跑校验 |
| 改 `width` / `description` / `example` / `name` | **key 不变** | 无影响 |
| 删除列、改 `key`、改类型、收紧约束、新增 required 无默认、改 `primaryKey`、改 `strict` | breaking | 阻断校验，弹迁移面板（新增列填 default / 改名映射 / 类型转换） |

---

## 4. 模板导出（`{name}__{key}.xlsx`）

| 产物 | 内容 |
|---|---|
| sheet `数据` | 第 1 行表头（加粗、底色、冻结、自动筛选、按 `width` 设列宽）；数据区预留 N 行（默认 200，可配）；`textFormat` 列设 `numFmt='@'` |
| sheet `字段说明` | 列名 / 字段名 / 类型 / 必填 / 唯一 / 枚举或范围 / 示例 / 说明 / 规则原文（给业务方直接打印或传阅） |
| 表头批注 | 每列表头写 `description` + 规则摘要（hover 即见） |
| DataValidation | `enum→list`、`integer→whole`、`number→decimal`、`date→date`、`length→textLength`；输入即约束，减少错误的效果最大 |
| 隐藏 sheet `__meta` | `{key, schemaSnapshot, name, createdAt, tool: 'sheet_schema', version}` —— 让文件自证身份 |
| 工作表保护 | 仅锁表头行（数据区解锁），密码留空；被破坏时靠表头模糊匹配兜底 |
| csv 模板 | 仅表头 + 1 行示例；无 meta，key 只能来自命名规范或显式选择 |

命名规范（分割/合并/校验统一）：`{原名}__{key}.xlsx`、分割产物 `{原名}__part{n}of{m}__{key}.xlsx`。

---

## 5. 校验内核（纯函数）

```ts
type Level = 'L0' | 'L1' | 'L2' | 'L3'

interface Issue {
  level: Level
  severity: 'error' | 'warn'
  sheet?: string
  row?: number          // 1-based 表内行号（含表头偏移已换算）
  col?: string          // 列 key
  rule: string          // 'header.missing' | 'cell.pattern' | 'key.duplicate' …
  expected?: string
  actual?: string
  message: string
}

interface ValidateReport {
  ok: boolean
  key: string
  schemaName: string
  stats: { rows: number; validRows: number; cells: number; normalized: number }
  issues: Issue[]
  truncated: boolean     // 超过 MAX_ISSUES（默认 5000）时置位
}

function validateRows(rows: string[][], schema: SheetSchema, opts): ValidateReport
```

四级（报告必须标层级，用户才知道该改哪儿）：

| 级别 | 内容 |
|---|---|
| L0 结构 | 表头列名集合匹配、缺列/多列、列顺序（`strict.order`）、重复表头、空 sheet、数据行数为 0、多 sheet 需用户选数据 sheet |
| L1 单元格 | 归一化后必填非空、类型可解析、`enum`、`pattern`、`min/max`、`length`、`dateFormats` |
| L2 行级 | 跨列规则（起始 ≤ 结束）、条件必填（A=X 时 B 必填）—— P1 内置白名单规则，P2 开放表达式 |
| L3 全局 | 单列 `unique`、复合 `primaryKey` 唯一、整行重复 |

实现约定：

- 一个单元格命中多个规则 → 多条 issue（UI 单元格显示第一个，hover 列出全部）；
- 归一化（`trim` / `NFKC`）**可开关**，并在 `stats.normalized` 明示「已归一化 N 个单元格」，绝不静默修改；
- 预览试填与正式校验**共用此内核**（`PreviewGrid` 与文件校验只是取数路径不同）。

---

## 6. 工作台 UI（一页，不做向导）

```
┌───────────── 顶栏：schema 名 / key 徽标 / 兼容性提示 / 导入导出 ─────────────┐
│ 左：列定义（拖拽排序、类型、约束、枚举编辑器、说明）  │ 中：预览试填网格          │
│                                                     │ 右：操作 + 报告           │
│                                                     │  [生成模板] [校验文件]    │
│                                                     │  [分割] [合并] [注册表]   │
└──────────────────────────────────────────────────────────────────────────────┘
```

交互要点：

- 编辑 schema 时 `key` 实时变化，并在徽标上显示 `key` 由谁而变（结构变更才变，展示层变更提示「key 未变」）；
- 中栏试填网格：输入即校验，错误单元格红边 + 右上角计数；底部一条汇总「3 错误 / 12 行」；
- 报告面板：按 L0~L3 / 列 / 仅错误 筛选；点击条目跳到对应单元格并高亮；
- 文件池：拖入多个文件，逐文件显示 `key / 行数 / 结果 / 操作`；只有 `PASS` 的文件可勾选进入分割合并；
- 「注册表」抽屉：列出已注册的 key、名称、使用次数、创建时间，支持整体导出/导入 JSON（跨机器迁移）。

---

## 7. 分割与合并

### 7.1 分割

| 模式 | 说明 | 命名 |
|---|---|---|
| 按行数均分 | 每份 N 行（最后一份可少） | `{原名}__part{n}of{m}__{key}.xlsx` |
| 按目标份数 | 分为 m 份，行数尽量均匀 | 同上 |
| 按列值分组（P2） | 指定列，每个取值一份 | `{原名}__{value}__{key}.xlsx` |

约束：表头逐份保留；行序不变；产物无需再校验即为 `PASS`（行级子集性质，但仍建议抽查）。

### 7.2 合并

前提：所有文件 `PASS` **且 key 相同**（key 相同 ⇒ 结构自动一致，只需去表头去重）。

| 规则 | 口径 |
|---|---|
| 行序 | 按勾选顺序（或文件名字典序）稳定追加，可加 `__source` 列记录来源文件（默认关） |
| 主键冲突 | 三选一：**报错中止（默认）** / 跳过重复 / 后者覆盖 |
| 合并后 | **强制再校验一次**（跨文件唯一性只有合并后才成立），不 PASS 则不出文件 |
| 列顺序 | 以首个文件的表头为基准重排其余文件（`strict.order=true` 时要求完全一致） |

### 7.3 不变量（写成单测）

- `multiset(merge(split(f))) == multiset(f)`（行多重集相等，忽略 `__source`）；
- `split(f)` 的每一份 `validate == PASS`；
- `merge` 后行数 = Σ 输入行数 − 冲突处理损失行数（报告中明示）；
- `key(f)` 在「导出模板 → 用户填写 → 读回」链路上不变。

---

## 8. 表格现实世界的坑（实施时逐条对照）

| 坑 | 处理 |
|---|---|
| Excel 15 位有效数字上限（身份证/长编号必坏） | `textFormat` 列强制文本格式；读取时**优先按字符串**取，数字解析是显式第二步 |
| 日期：Excel 序列号 + 1900/1904 基准 + 时区；CSV 里 `2024-01-01` / `2024/1/1` / `01/02/2024` | `dateFormats` 显式白名单，不自动猜；序列号走基准换算 |
| 全角空格 / 首尾空格 / 零宽字符（中文场景高频） | `trim` + `NFKC` 可开关预处理，计数报告 |
| CSV 编码：UTF-8 BOM / GBK | 自动探测 + 「乱码 → 切编码重读」兜底按钮（P2 完整覆盖） |
| 引号内换行、表头含逗号、分隔符为 `;` | papaparse 处理；表头按解析结果而非文本切分 |
| 公式单元格 | 取值不取公式；`#DIV/0!` 等错误值视为非法 |
| 合并单元格 | 取左上值，其余空；报告中给出 warn |
| 隐藏行 / 隐藏列 | 默认仍算数据，提供「忽略隐藏行」选项 |
| 多 sheet 文件 | 数据 sheet 选择器，默认第一个非「字段说明」sheet，绝不默认第 1 个 |
| 空行 / 全空列 | 尾部空行忽略；中间空行保留并计为「空行」warn（不静默删） |
| 大文件 | 预览只看前 200 行；全量校验走 `src/workers`（CSV 流式 / exceljs streaming reader）；>50 万行给明确提示而非卡死 |

---

## 9. 排期（1 人全职，按工作日计）

> 基准日 2026-11-18（周三）。若并行两人，P1 可压到 12-04 前后。

### 9.1 P1（2026-11-19 → 2026-12-11）

| 里程碑 | 日期 | 工期 | 交付物 | 验收门（Gate） |
|---|---|---|---|---|
| M0 立项冻结 | 2026-11-18 | 0.5d | 本 plan | 三项默认口径确认（已完成） |
| M1 schema 模型 + 指纹 | 2026-11-19 → 2026-11-20 | 2d | `sheetSchema.ts`、`sheetSchemaKey.ts`、`sheetSchemaCompile.ts`、元 schema | canonical 稳定：字段乱序/展示层改动 key 不变；结构改动 key 必变；同 key 异 schema 报错 |
| M2 校验内核 L0/L1 | 2026-11-23 → 2026-11-25 | 3d | `validator.ts` + 报告类型 + 单测 | 15 类 L1 规则全覆盖；报告带行列与层级；归一化计数正确 |
| M3 模板导出 | 2026-11-26 → 2026-11-27 | 2d | `templateExport.ts`（数据/说明/批注/验证/meta/保护） | 导出→读回：表头与 schema 一致；长编号不被转科学计数法；下拉可用；`key` 在 `__meta` 中可读 |
| M4 工作台 UI | 2026-11-30 → 2026-12-02 | 3d | 页面 + 列编辑器 + 预览网格 | 拖拽排序/类型切换/枚举编辑可用；试填即时标红；错误可点击定位 |
| M5 文件校验 + key 发现 | 2026-12-03 → 2026-12-04 | 2d | `fileIngest.ts`、注册表、校验入口 | 三分支识别（meta / 文件名 / 候选列表）；csv 校验通过；注册表可导出导入 |
| M6 分割 + 合并 | 2026-12-07 → 2026-12-08 | 2d | `splitMerge.ts` + 不变量单测 | `merge(split(f))` 行多重集相等；冲突三策略生效；合并后强制再校验 |
| M7 L2/L3 + 收尾 | 2026-12-09 → 2026-12-10 | 2d | 跨列白名单规则、唯一性、四件套文档、注册、e2e | 域内唯一/主键重复可复现；文档四件套齐全；导航可见；e2e 通过 |
| G1 P1 验收 | 2026-12-11 | 1d | 验收记录 | 见 §10 清单全绿；`npm run build`（lint + type-check + unit）通过 |

### 9.2 P2（2026-12-14 → 2026-12-23）

| 里程碑 | 日期 | 工期 | 交付物 | 验收门 |
|---|---|---|---|---|
| M8 反推 schema + 兼容性/迁移 | 2026-12-14 → 2026-12-16 | 3d | `sheetSchemaInfer.ts`、兼容性面板 | 丢入现有 xlsx 得到可用草稿；`compatible/breaking` 判定正确；迁移后旧数据可校验 |
| M9 跨列表达式 + 分组分割 + 编码兜底 | 2026-12-17 → 2026-12-18 | 2d | 表达式规则、按值分组、GBK 切换 | 自定义规则可保存进 schema；分组分割命名正确 |
| M10 大文件（Worker） | 2026-12-21 → 2026-12-22 | 2d | Worker 校验、流式读取、虚拟滚动 | 10 万行不卡 UI；进度与取消可用 |
| G2 P2 验收 | 2026-12-23 | 1d | 验收记录 | 性能基线达标；文档回填 |

### 9.3 关键路径

`M1 → M2 → M3`（模型与内核，任何一环返工都冲击全链）→ `M4/M5` 可并行 → `M6` 依赖 M2 与 M5 → `M7` 收尾。M8 的 infer 依赖稳定的 M1，不做前置。

---

## 10. P1 验收清单

- [ ] schema 编辑：拖拽排序、六种类型、必填/唯一/枚举/正则/范围/长度/默认值可配
- [ ] `key` 稳定：仅展示层改动不变 key；结构改动换 key；`同 key 异 schema` 报错
- [ ] 模板：主 sheet 纯净、说明 sheet 完整、表头批注、DataValidation 生效、`__meta` 可读、仅锁表头
- [ ] 长编号、日期、全角空格三类样本不被误判/误转
- [ ] 预览试填即时校验，错误单元格可视化，报告可点击定位
- [ ] 文件校验：xlsx 与 csv 都能跑；key 识别三分支齐全；未注册 key 给出候选而非报「失败」
- [ ] 报告结构化：层级 + 行列 + 规则 id + 期望/实际；超量截断有提示
- [ ] 分割：按行数/份数；表头保留；产物 PASS
- [ ] 合并：同 key 才允许；冲突三策略；合并后强制再校验；`merge(split(f))` 不变量单测通过
- [ ] 注册表：本地持久化 + 整体导出/导入
- [ ] 工程：`lint` / `type-check` / `test:unit` / `build` 全绿；`public/docs/sheet_schema/` 四件套齐全；`toolData` + `toolTaxonomy` 已注册

---

## 11. 测试计划

| 层 | 内容 |
|---|---|
| 单测（vitest） | canonical/key 稳定性与敏感性；编译映射（列模型 → JSON Schema）；L0/L1/L2/L3 规则逐条；归一化开关；`splitMerge` 四个不变量；模板导出→读回的 schema 一致性 |
| 夹具 | `samples/` 下：干净 xlsx、带全角空格、长编号、混合日期格式、GBK csv、带说明行的脏表头、含合并单元格、超长行数 |
| e2e（playwright） | 建 schema → 导出模板 → 上传填好的文件 → 校验通过 → 分割 → 合并 → 再校验，一条主线跑通 |
| 回归 | 新工具不得改动其他工具目录；`ToolDetailView` 的样式钩子（`.tool-detail-sheet_schema`）不影响既有页面 |

---

## 12. 风险与回滚

| 风险 | 影响 | 缓解 |
|---|---|---|
| key 规则不稳定（canonical 化有歧义） | 历史文件全部「对不上」，工具失信 | M1 阶段先锁定规则并写快照测试；发布前用 20 份真实 schema 回归；`同 key 异 schema` 硬报错 |
| Excel 类型陷阱 | 长编号被改、日期错位 | `textFormat` 强制文本 + 字符串优先读取 + 真实样本夹具 |
| 合并静默丢行 | 数据不可信 | 默认冲突即中止；合并后强制再校验；行数守恒报告 |
| 大文件卡死 | 体验崩塌 | 预览限行 + Worker + 明确容量提示 |
| 用户无视「说明 sheet」直接删表头 | 校验失败 | 表头模糊匹配 + 报告直达缺列/多列 |
| 回滚 | —— | 纯新增目录 + 两处注册项；删除目录与两条注册即可完整回退，不影响既有工具 |

---

## 13. 待定（实施中确认）

1. `strict.order` 默认 `false`（列顺序不敏感）—— 是否在 P1 就给「强制列顺序」开关暴露到 UI？倾向：暴露，默认关。
2. 合并是否默认加 `__source` 列？倾向：默认关，勾选开启（避免污染业务表）。
3. 说明 sheet 是否也进 csv 产物？倾向：不进（csv 只有表头 + 1 行示例）。
4. 注册表容量与清理策略（LRU + 手动删除），P1 只做手动删除。
