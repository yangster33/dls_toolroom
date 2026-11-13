# 标准库改造 Plan（静态数据包 · 方案 A）

- 日期：2026-11-13
- 数据源：`F:/PPT/大龙山工具间/pipeline/dist/20261113-140000-80efd2/standards.enriched.jsonl`
- 目标页面：`/standards`、`/standards/:sourceId`
- 状态：已实施（2026-11-13；实施记录见文末）

## 0. 已确认决策

| 项 | 决策 |
|---|---|
| 数据底座 | A：构建静态数据包，前端本地查询；不改造 Django API |
| 数据产物 | 构建产物提交到仓库，`meta.json` 记录 bundle 来源与 hash |
| 引用格式 | 简洁清单 / 编号 / 简化 GB/T 7714 / TSV / Markdown / 自定义模板 |
| DOCX 版式 | 参考文献列表（非表格） |
| 默认状态 | 全部状态（10,140 条），提供“仅现行”快捷筛选 |
| 引用篮 | 上限 500；支持每项备注；支持引用篮 JSON 导入/导出 |
| 原文全文 | 不提供；只有元数据，页脚与导出中注明来源与限制 |

## 1. 现状与目标

### 1.1 现状

- `src/views/pages/standards/StandardsListPage.vue` 走 `/api/standards`，只有
  `q / status / spec / type / year / tag / sort`，20 条/页。
- 详情页 `StandardDetailPage.vue` 也走 API。
- 后端模型缺少 `level / nature / domain / kind / parent_code`、标签轴/置信度、
  `review_reasons / cleanup_flags`；旧导入器只认旧 schema，新 enriched 记录无法直接导入。
- 新 bundle：10,140 条；`level/nature/specialty` 100%，标签 92.1%，复核 2,717 条；
  6 个标签轴，两级专业树；`code_norm + kind` 无重复。

### 1.2 目标

一个完全本地的“查 → 筛 → 排 → 选 → 排 → 出”闭环：

1. 按关键词、状态、层级、性质、领域、专业、6 轴标签、发布/实施日期、复核原因、
   数据缺口、标准/修改单任意组合筛选。
2. 按相关度、标准号、日期、年份、标题、层级、状态排序，支持升降序。
3. 列表勾选加入引用篮；引用篮可拖拽、上下移、多选、备注、导入/导出 JSON。
4. 引用篮选中项/全部导出为文本、DOCX（列表）、XLSX。
5. URL 可分享、可刷新还原；不依赖 `/api/standards`。

## 2. 数据层

### 2.1 构建脚本

新增 `scripts/build-standards-data.mjs`：

```bash
node scripts/build-standards-data.mjs --source "F:/.../20261113-140000-80efd2"
node scripts/build-standards-data.mjs --check
```

构建步骤：

1. 读取并校验 `manifest.json`：
   - `bundle_schema === "1.0"`
   - `assertions` 全部 `passed`
   - `files["standards.enriched.jsonl"]` 的 sha256 / bytes / records 一致
   - `files["taxonomy.json"]` 的 sha256 / bytes 一致
   - `counts.review` 与 `review.csv` 行数一致
2. 逐行解析 JSONL（10,140 条），校验：
   - `source_id` 唯一、`code_norm + kind` 唯一
   - `specialties[].path` 能在 taxonomy 解析
   - `tags[].axis:slug` 能在 taxonomy 解析
   - `status / level / nature / domain` 在允许枚举内
3. 产出到 `public/data/standards/`：
   - `meta.json`
   - `core.<hash8>.json`
   - `taxonomy.<hash8>.json`
   - `details/<hash8>/0.json` … `f.json`（16 个分片）
4. 体积预算（gzip）：
   - core ≤ 1.8 MB
   - 单个详情分片 ≤ 400 KB
   - taxonomy ≤ 100 KB
5. 先写临时文件再原子替换；`meta.json` 最后写，避免前端读到半成品。
6. `--check` 只校验已有产物与 `meta.json` 的 hash/记录数，不重建。

npm scripts：

```json
"standards:build": "node scripts/build-standards-data.mjs",
"standards:verify": "node scripts/build-standards-data.mjs --check"
```

### 2.2 `meta.json` 契约

```json
{
  "schema": 1,
  "bundleId": "20261113-140000-80efd2",
  "contentHash": "80efd2af...",
  "ruleset": "2026-11-13.1",
  "generatedAt": "2026-11-13T14:01:00+08:00",
  "records": 10140,
  "counts": {
    "withTags": 9340,
    "review": 2717,
    "noTags": 800,
    "statuses": { "现行": 7907, "作废": 2039, "...": 0 },
    "levels": { "行业标准": 9172, "...": 0 },
    "natures": { "推荐性": 10086, "...": 0 },
    "domains": { "通信": 8524, "...": 0 }
  },
  "files": {
    "core": { "name": "core.80efd2af.json", "sha256": "...", "bytes": 0, "gzipBytes": 0 },
    "taxonomy": { "name": "taxonomy.80efd2af.json", "sha256": "...", "bytes": 0, "gzipBytes": 0 },
    "details": [
      { "shard": "0", "name": "details/80efd2af/0.json", "count": 0, "bytes": 0, "gzipBytes": 0 }
    ]
  }
}
```

`<hash8>` 取产物内容 sha256 前 8 位；详情目录用 bundle `content_hash` 前 8 位。
`meta.json` 不缓存（或短缓存），`core/taxonomy/details` 设置长缓存 + immutable。

### 2.3 `core` 记录契约

```ts
interface StandardRow {
  id: string                 // source_id
  code: string
  codeNorm: string
  title: string
  titleEn: string
  status: Status             // 现行/作废/被代替/未生效/废止/未知
  level: Level               // 国家标准/行业标准/团体标准/...
  nature: Nature             // 强制性/推荐性/指导性/未知
  domain: string             // 通信/广播电视/工程建设/空
  typeCode: string
  typeName: string
  year: number | null
  issued: string | null      // YYYY-MM-DD
  effective: string | null
  abolished: string | null
  ccs: string
  ccsName: string
  ics: string
  icsName: string
  owner: string
  pages: number | null
  scope: string
  specs: string[]            // taxonomy path
  primarySpec: string | null
  tags: string[]             // axis:slug
  review: string[]           // review_reasons
  flags: string[]            // cleanup_flags
  kind: '标准' | '修改单'
  parentCode: string | null
  shard: string              // '0'..'f'
  detailFetched: boolean
}
```

### 2.4 `details` 记录契约

```ts
interface StandardDetail {
  id: string
  ccsList: string[]
  icsList: string[]
  ccsNames: string[]
  icsNames: string[]
  draftingUnits: string[]
  drafters: string[]
  relations: {
    replaces: string[]
    replacedBy: string[]
    references: string[]
  }
  formats: Array<{ lang: string; langId: string; spec: string; payload: string }>
  adopted: string[]
  mergedFrom: string[]
  country: string
  detailState: string
  firstSeenAt: string | null
  lastSeenAt: string | null
  fetchedAt: string | null
}
```

### 2.5 `taxonomy` 契约

```ts
interface Taxonomy {
  schema: 1
  axes: Array<{ id: string; name: string; description: string }>
  specialties: Array<{
    path: string; slug: string; name: string; parent: string
    level: number; sort: number; description: string
  }>
  tags: Array<{
    axis: string; slug: string; name: string
    aliases: string[]; description: string
  }>
}
```

## 3. 前端数据层

### 3.1 文件

```text
src/features/standards/
  types.ts                  # StandardRow/Detail/Taxonomy/Filters/...
  constants.ts              # 枚举、标签、排序、模板、复核/缺口文案
  data/loader.ts            # meta → core/taxonomy；详情分片加载与缓存
  data/search.ts            # 搜索索引（小写、标准号去标点、标签/专业名）
  data/query.ts             # 纯函数筛选
  data/facets.ts            # 分面计数（排除当前维度）
  data/sort.ts              # 纯函数排序
  data/url.ts               # filters ↔ URL
  data/citation.ts          # 文本引用格式
  stores/cart.ts            # Pinia 引用篮
  export/text.ts / docx.ts / xlsx.ts
  components/...
  pages/StandardsListPage.vue
  pages/StandardDetailPage.vue
```

### 3.2 加载

- 进入页面并行拉 `meta.json` → `core.<hash>.json` + `taxonomy.<hash>.json`。
- 只保留一份模块级 Promise 缓存，路由来回不重复下载。
- `shallowRef` 保存 10,140 条，避免深度响应式。
- 详情按 `row.shard` 拉 `details/<hash>/<shard>.json`，缓存分片。
- 导出时只加载选中项涉及的分片。
- 失败态区分：网络错误 / 数据未构建 / 数据损坏；给重试按钮。

### 3.3 搜索

- 空格分词，AND；每个词在以下字段中任意命中：
  `code / codeNorm / 去标点标准号 / title / titleEn / scope / owner / ccs / ccsName /
   ics / icsName / level / nature / domain / 标签名 / 专业名`。
- 标准号去 `空格 - / .` 后包含匹配；例如 `gb/t 1234` 命中 `GB/T 1234-2020`。
- 不引入模糊搜索；结果可解释、可预测。
- 搜索索引在数据加载后构建一次（`Map<id, string>`）。

### 3.4 筛选语义

- 同维度多选取 OR；跨维度 AND。
- 专业：选父节点包含所有子节点；多专业取 OR。
- 标签：按轴分组；同轴 OR，跨轴 AND；`tag=none` 表示无标签。
- 日期：发布/实施各一段区间；日期为空的行默认排除，可勾选“包含日期未知”。
- 复核：`all / only / exclude`；复核原因多选取 OR。
- 数据缺口：`缺范围 / 缺归口 / 缺发布日期 / 缺实施日期 / 无标签`，多选取 AND。
- 标准/修改单：多选取 OR。
- 默认全部状态、全部层级/性质/领域。

### 3.5 分面计数

- 计数按“排除当前维度”重算：选了 `tech:5g` 后，同轴的 `tech:6g` 仍显示还能命中多少。
- 专业计数做父子汇总：父节点计数包含所有后代。
- 标签计数按轴分别排除。
- 1 万条、约 10 个维度，单次计数目标 < 50ms。

### 3.6 排序

- 相关度（有 q 时）：标准号精确 > 前缀 > 标题 > 其他；再按实施日期倒序。
- 标准号：自然序（数字按数值）。
- 发布日期 / 实施日期 / 年份：数值；空值永远排最后。
- 标题：`Intl.Collator('zh-Hans-CN', { numeric: true })`；浏览器差异在验收中确认。
- 层级 / 状态：固定枚举顺序。
- 同值按标准号稳定排序。

### 3.7 URL 契约

```text
/standards
  ?q=光缆
  &status=current,abolished
  &level=national,industry
  &nature=recommended
  &domain=communication
  &spec=transmission/optical-cable
  &tag=tech:5g,institution:huawei
  &issuedFrom=2020-01-01&issuedTo=2026-12-31
  &effectiveFrom=2020-01-01
  &unknownDates=1
  &review=only|exclude
  &reason=specialty_generic,status_conflict
  &missing=scope,owner
  &kind=standard
  &sort=effective&dir=desc
  &page=1&size=50
```

- 空值/默认值不写入 URL。
- 兼容旧参数：`status=all` → 全部；旧 `spec`、旧 `tag`（无轴时按 tech）、
  `sort=effective_desc/newest/code` 映射到新参数。
- 筛选变化回第 1 页；`router.replace`，打开详情用 `router.push`，浏览器后退保留筛选。

## 4. 页面与交互

### 4.1 列表页

布局：

- 顶部：标题、数据版本/数量、搜索框、引用篮按钮（角标）。
- 左侧筛选栏（sticky、可折叠）：状态、层级、性质、领域、专业树、6 轴标签、
  日期、复核/缺口、标准/修改单、重置。
- 右侧：结果工具条（命中数、已选数、排序、方向、每页条数）、已选条件 chips、
  表格/移动端卡片、分页。
- ≤ 960px：筛选栏收进抽屉；≤ 720px：表格改卡片列表；375px 无横向溢出。

表格列：

`勾选 / 标准号 / 标题（中英）/ 状态 / 层级·性质 / 实施日期 / 专业 / 标签 / 复核标记 / 加入`

- 表头点击排序；行点击进详情；勾选和加入按钮 `stopPropagation`。
- 当前页全选；批量条“已选 N 项 → 加入引用篮 / 清除选择”。
- 状态徽章：现行 success、作废/废止 error、被代替 warning、未生效 info、未知 ghost。
- 复核标记：黄色圆点 + `title` 列出原因；点击可筛“仅看复核”。
- 数据缺口：日期/范围/归口为空显示 `—`。

状态：

- 加载骨架；数据未构建给明确提示（运行 `npm run standards:build`）。
- 空结果给“清空筛选 / 切换全部状态”。

### 4.2 详情页

- 保留 `/standards/:sourceId`；本地取数，未命中给 404 态。
- 头部：标准号、标题、状态/层级/性质/领域/修改单徽章；操作：加入引用篮、
  复制标准号、复制引用、CSSN 查询。
- 元数据、适用范围、起草单位/起草人、关系（代替/被代替/引用，能命中库内就跳转）、
  标签按轴、版本 formats、复核原因/缺口标记、数据时间与来源。
- 复核数据显式提示：“数据待复核，请以正式文本为准”。
- 返回列表优先 `router.back()`，否则回 `/standards`；筛选保留。

## 5. 引用篮

### 5.1 数据结构

```ts
interface CartItem { id: string; note: string; addedAt: number }
interface CartState {
  version: 1
  bundleId: string
  items: CartItem[]
  updatedAt: number
}
```

- localStorage key：`dls-toolroom-standards-cart-v1`
- 上限 500；按 id 去重；已存在提示并定位。
- 顺序即引用顺序；拖拽/上下移后为手动顺序。
- 按标准号/实施日期/加入时间“重排”会改写顺序，并给一次撤销。
- 每项备注，随导出一起输出。
- 数据包更新后校验失效 id：提示数量，提供“清理失效”，不静默删除。
- 跨标签页 `storage` 事件同步。
- JSON 导入/导出：导出 `{version,bundleId,exportedAt,items}`；导入支持该结构或
  `string[]`，合并去重，返回新增/跳过/无效数量。

### 5.2 抽屉

- 桌面右侧 420px；移动端底部上滑。
- 头部：标题、数量、全选、关闭。
- 工具条：排序（手动/标准号/实施日期/加入时间）、导入、导出 JSON、清空。
- 列表：复选框、拖拽手柄、序号、标准号/标题、状态/实施日期、备注输入、上移/下移、删除。
- 底部：已选 N / 共 M；“导出选中”主按钮，“导出全部”次按钮。
- 空态：说明如何加入。
- 键盘可达：上下移按钮；拖拽手柄 `aria-label`；操作后 live region 提示。

## 6. 导出

### 6.1 文本

- 简洁：`GB/T 22239-2019 信息安全技术 …`
- 编号：`[1] …`
- 简化 GB/T 7714：`[1] GB/T 22239-2019 信息安全技术 …[S].`
- TSV：一行一条，字段制表符分隔
- Markdown 表格
- 自定义模板：`{index} {code} {title} {status} {level} {nature} {effective} {issued} {year} {spec} {tags} {owner} {ccs} {url}`
- 复制到剪贴板 + 下载 `.txt`；预览实时更新。
- 说明：bundle 无出版社/出版地，GB/T 7714 为简化版。

### 6.2 DOCX（列表）

- 新增 `docx` 依赖，导出时动态 import，不影响首屏。
- 版式：A4；标题、生成信息、筛选/范围摘要、编号列表、悬挂缩进；
  可选按专业分组（组内连续编号）。
- 选项：包含备注、包含适用范围、包含复核标记、标题文案。
- 宋体正文、黑体标题；页脚页码；缺字段留空并加说明。
- 中文用文本编号，不依赖 Word 自动编号，保证 WPS/Word 一致。

### 6.3 XLSX

- 复用 `exceljs`（已有，懒加载）。
- Sheet“引用清单”列：序号、标准号、中文标题、英文标题、状态、层级、性质、
  发布日期、实施日期、专业、标签、CCS、ICS、归口单位、页数、数据标记、备注。
- 冻结表头、自动筛选、列宽、标题/范围换行、标准号超链接到详情页。
- 可选 Sheet“统计”“说明”。
- 500 条内秒级；导出过程中显示进度，按钮禁用。

### 6.4 导出弹窗

- 范围：选中项 / 全部。
- 格式：文本 / Word / Excel。
- 各格式选项与实时预览（文本）。
- 文件名默认 `标准引用清单_YYYYMMDD_HHmm`，可编辑，非法字符清理。
- 导出完成 toast；失败给具体错误。

## 7. 代码与依赖

- 新功能集中在 `src/features/standards/`；路由改指向新页面。
- 删除旧 `src/api/standards.ts`、`src/composables/useStandardFilters.ts`、
  `src/views/pages/standards/*`（确认无引用后）。
- 保留 `/api/standards` 后端端点不删，其他调用不受影响。
- 新增依赖：`docx`（仅导出 chunk）。
- 复用：`vuedraggable`、`exceljs`、`downloadBlob`、`filenameTemplate`、
  `useToast`、`useSeo`。
- `vercel.json` 为 `/data/standards/*` 加长缓存；`meta.json` 单独 no-cache。

## 8. 测试与验收

### 8.1 单元测试

- `query`：每个维度、组合、同轴 OR/跨轴 AND、日期空值、复核、缺口。
- `facets`：排除当前维度计数、专业父子汇总。
- `sort`：自然标准号、日期空值最后、层级/状态顺序、稳定性。
- `cart`：去重、上限、备注、拖拽重排、localStorage、JSON 导入/导出、失效 id。
- `citation`：6 种文本格式、自定义模板、空标题/空标准号。
- `exportText`：顺序、编号、换行、TSV 转义。
- `exportXlsx`：表头/行数/单元格值（可行则加）。
- `exportDocx`：解压 zip，断言 document.xml 含编号/标题/备注。

### 8.2 e2e

- 静态数据加载，10,140 条可查。
- 搜索、标签、日期、复核筛选写 URL 并能还原。
- 加入引用篮、拖拽/上下移、多选、备注、刷新保留。
- 导出文本（clipboard 或下载）、XLSX、DOCX 文件下载成功。
- 375px 无横向溢出；移动端筛选抽屉/引用篮可用。
- 不再跳过“需要后端”；后端不可用也能跑。

### 8.3 命令门禁

```bash
npm run standards:verify
npm run type-check
npm run lint:check
npm run test:unit
npm run build
npx playwright test e2e/standards.spec.ts
```

### 8.4 验收清单

- [ ] 10,140 条加载成功，计数与 meta 一致。
- [ ] 任意 tag/日期/专业/状态组合筛选结果正确；分面计数不归零。
- [ ] 排序正确，空值最后。
- [ ] 引用篮刷新不丢、顺序持久化、上限 500、备注保存。
- [ ] JSON 导入/导出可用；失效 id 有提示。
- [ ] 文本/DOCX/XLSX 都能打开，中文正常。
- [ ] 复核数据可见、可筛、导出可选标记。
- [ ] 页面不依赖 `/api/standards`。
- [ ] type-check / lint / unit / build / e2e 通过。

## 9. 实施顺序

1. 构建脚本 + 生成数据 + verify（P0）
2. 类型/加载/搜索/筛选/分面/排序/URL + 单测（P1）
3. 列表页 + 筛选栏 + 表格/卡片 + 分页（P1）
4. 详情页 + 关系/复核（P1）
5. 引用篮 store + 抽屉 + 拖拽 + JSON（P2）
6. 文本/DOCX/XLSX + 导出弹窗（P2）
7. 移动端/a11y/e2e/门禁/清理/文档（P3）

预估 6–8 个工作日；实际以门禁通过为准。

## 10. 实施记录（2026-11-13）

### 10.1 实际产物

```text
public/data/standards/
  meta.json
  core.80efd2af.json                 10.24 MB / gzip 1547 KB
  taxonomy.80efd2af.json             21 KB / gzip 4.5 KB
  details/80efd2af/0..f.json         16 个分片 / 合计 gzip 1623 KB
```

- 全量 gzip 约 3.10 MB；首屏只加载 core + taxonomy（约 1.55 MB gzip）。
- 详情按 `source_id` 首字符分片，每片约 100 KB gzip；导出不需要详情分片。
- core 比最初估算略大（范围、标题、归口等字段都在 core），仍在 1.8 MB 预算内。

### 10.2 实际文件

```text
scripts/build-standards-data.mjs
src/features/standards/
  types.ts / constants.ts
  data/{loader,query,facets,sort,url,citation}.ts
  stores/cart.ts
  export/{text,docx,xlsx}.ts
  components/{FilterRail,StandardsTable,CartDrawer,ExportDialog,ReviewBadge,TagChip}.vue
  pages/{StandardsListPage,StandardDetailPage}.vue
  __tests__/{query,facets,sort,citation,url,cart,export}.spec.ts
e2e/standards.spec.ts
plan/2026-11-13-standards-library-plan.md
```

- 删除旧 `src/api/standards.ts`、`src/composables/useStandardFilters.ts`、
  `src/views/pages/standards/*`；路由改指向 feature 页面。
- 后端 `/api/standards` 保留不删，标准库页面不再调用。
- 新增依赖：`docx`（动态 import，独立 lazy chunk，首屏不加载）。
- `vercel.json`：`/data/standards/*` 长缓存，`meta.json` no-cache。

### 10.3 已实现交互

- 10,140 条本地加载；搜索、状态/层级/性质/领域/专业/6 轴标签/日期/复核/缺口/
  修改单筛选；相关度/标准号/日期/年份/标题/层级/状态排序。
- 分面计数排除当前维度；专业父子汇总。
- 引用篮：加入去重、上限 500、拖拽/上下移、多选、备注、localStorage 持久化、
  JSON 导入导出、失效 id 清理。
- 导出：文本（6 种模板）、DOCX（参考文献列表）、XLSX（清单+统计）+ 预览/进度。
- 移动端筛选抽屉、卡片列表、引用篮底部抽屉。

### 10.4 门禁结果

| 命令 | 结果 |
|---|---|
| `npm run standards:verify` | PASS（10,140 条 / 164 标签 / 33 专业 / 16 分片） |
| `npm run type-check` | PASS |
| `npm run lint:check` | 0 error（4 个既有 e2e warning） |
| `npx vitest run src/features/standards/__tests__` | 56 tests PASS |
| `npx playwright test e2e/standards.spec.ts` | 10 tests PASS（含拖拽、JSON 导入导出、类型顺序） |
| `npm run build-only` | PASS（列表页 chunk 约 163 KB / gzip 54 KB；docx chunk 214 KB 懒加载） |
| `npm run build` | PASS（lint / type-check / 1194 tests / build / prerender 32 路由） |
| 手工验证拖拽 | PASS（引用篮首项拖到末项，顺序持久化；取消一项后导出选中为 2 项） |

### 10.5 追加调整（2026-11-13 晚）

- 状态徽章改为独立的 `.std-status` 描边/底色框（现行、作废、被代替、未生效、废止、未知），
  不再依赖 DaisyUI badge 的透明背景，列表/详情/引用篮统一。
- 新增“标准类型”排序：国家标准（强制）/ 国家推荐标准 / 行业 / 团体 / 地方 /
  企业 / 国际 / 其他；支持列表排序、引用篮排序和引用篮内“类型顺序”自定义
  （上下移、恢复默认、localStorage 持久化）。
- 日期显示调整：列表表头与列改为“有效日期”并加粗；详情页顶部增加
  “有效日期 / 数据更新”两张强调卡；页头显示“数据更新 2026-11-13”。
  不再使用“数据时间”标签，也不出现“爬取日期”字样。

### 10.6 已知限制

- GB/T 7714 为简化版：bundle 不含出版社/出版地。
- 数据包更新需要重新运行 `standards:build` 并发版；引用篮按 `source_id` 校验失效项。
- 静态包约 20 MB（未压缩）随仓库提交；若后续频繁更新，可改为 CI 构建或对象存储。
- 详情页 SEO 标题在数据加载后仍使用路由初始值（与旧版行为一致），未做 10,140 条
  详情页预渲染。
