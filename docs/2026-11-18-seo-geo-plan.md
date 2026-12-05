# 全站 SEO / GEO 整改 Plan（可抓取性 → 事实层 → 语料资产）

> 日期：2026-11-18
> 状态：P0 已实施（2026-12-05，待线上部署复验）；P1–P3 待办（进度见第 11 节台账）
> 范围：可抓取性（软 404 / 预渲染 / sitemap / robots）、工具页内容事实层、AI 引擎入口
> （llms.txt / markdown 协商 / 结构化数据）、标准库长尾页、首屏性能、度量基线
> 决策来源：2026-11-18 线上探测（curl）＋ 仓库代码审计
> 口径：**先修"能不能被抓"，再修"抓到了写什么"，最后修"语料够不够厚"**，三档不混做

---

## 0. 已确认决策

| 项 | 决策 |
|---|---|
| 分期 | P0 可抓取性（2026-11-18 → 11-22）→ P1 事实层（11-24 → 12-05）→ P2 标准库长尾（12-08 → 12-19）→ P3 语料与实体（12-22 → 2027-01-16） |
| 软 404 | 必须返回 **HTTP 404 + noindex 页面**，不再用首页兜底 |
| 标准库生成方式 | **构建期 Node 直出 HTML**，不走 `scripts/prerender.mjs` 的浏览器渲染（10,140 页 × 浏览器 + 每页拉 10.7 MB core.json，必然超时） |
| 标准库上线节奏 | 先子集（现行 + 有标签 + 无线/传输/电源，约 1,200 页）验证收录，再全量 |
| 作废标准 | 保留页面，但页内必须显式标注状态与废止日期，不隐藏 |
| 内容改造方式 | `道` 保留原文作开篇，**在四篇文档之上追加事实块**，不推翻现有文风 |
| AI 入口 | `llms.txt` + `llms-full.txt` + `.md` 直出（`Accept` 协商），全部由构建脚本产出，不手写 |
| 新增依赖 | 无。全部用现有 Vite/Node/nginx 能力 |
| 度量 | 固定 20 条"探针提问"× 5 个引擎，四个时点跑（11-20 / 12-05 / 12-19 / 2027-01-16） |

---

## 1. 现状（实测证据）

线上快照 `2026-11-06 10:54`（nginx 直接服务静态文件，`HTTP/1.1`，gzip 开启）。

| # | 观测 | 证据 | 影响 |
|---|---|---|---|
| 1 | 任意不存在路径返回 200 + 首页 | `/tools/nonexistent-xyz` → `200`、`30358` B，与 `/` 完全一致 | 软 404 全覆盖，抓取预算被重复首页吃掉 |
| 2 | 标准库不可抓取 | `/standards` → `200`、`30358` B，页内 `标准库` 出现 0 次；`/standards/{hash}` → 同样 30,358 B | 10,140 条记录（现行 7,907 / 作废 2,039）零可抓页面 |
| 3 | 预渲染路由表不含标准库 | `scripts/prerender.mjs:253` | 与 #2 同因 |
| 4 | 工具详情页内链为 0 | `curl /tools/coord_convert` 后统计 `href="/tools/..."` → **0**；侧栏工具项为 JS 渲染，静态 HTML 只有 `/tools?prof=*` 六个入口 | 24 个工具页成孤岛，权重不传递 |
| 5 | 只有「道」进了 HTML | 工具页 HTML 命中"坐标转换的本质"＝1，`EPSG` ＝ **0** | 法/术/器三篇 tab 懒加载，AI 爬虫看不到技术事实 |
| 6 | `.md` 类型错误 | `/docs/coord_convert/tech.md` → `content-type: application/octet-stream` | 无法作为文本被解析/引用 |
| 7 | `llms.txt` 不存在 | `/llms.txt` → `200`，实为首页 HTML（被 SPA 兜底吞了） | AI 引擎无入口约定 |
| 8 | sitemap `lastmod` 冻结 | 28 条 URL 的 `lastmod` 全为 `2026-11-06` | 新鲜度信号失效 |
| 9 | robots 仓库与线上漂移 | 线上有 `Disallow: /api/`，`scripts/prerender.mjs:154-158` 写出的没有 | 部署产物来源不可复现 |
| 10 | 线上落后本地 6 个工具 | 线上 sitemap 22 个 id，`src/tools/toolData.ts` 28 个；缺 `battery_sizing` `cable_sizing` `dc_power_cabinet` `hvac_cooling` `room_layout` `sheet_template` | 新增内容未上线 |
| 11 | 首屏 preload 过重 | `echarts-DYgJHHCl.js` gzip **428 KB** 出现在无图表的坐标转换页 `modulepreload`；`geo-libs` 56 KB、`vue-ecosystem` 48 KB、`toolData` 20 KB | 首屏 ≈560 KB JS（gzip），LCP/INP 受损 |
| 12 | 内容偏薄且同构 | `public/docs/` 124 篇、平均 **1,069 字**；工具页 description 为同一模板 | 无事实可抽，页面彼此相似 |
| 13 | 结构化数据缺层 | 仅 `WebSite`/`Organization`/`SoftwareApplication`；无 `BreadcrumbList`/`FAQPage`/`Dataset`/`TechArticle`；全站共用一张 `public/brand/og-cover.png` | 富结果与实体信号缺失 |
| 14 | 重复 H1 | 工具页同时有 `<h1 class="text-3xl…">坐标转换</h1>` 与一个空 `<h1>` | 语义噪声 |
| 15 | 分类页被 canonical 合并 | `/tools?prof=*` 六个专业入口均 canonical 到 `/tools` | 放弃"通信电源设计工具"类长尾 |

**结论**：SEO 的瓶颈不在关键词，在**可抓取面**（28 个真实页 vs 10,140 条待发表数据）与**内容形态**（叙事多、事实少）。GEO 的瓶颈在两个：事实不在 HTML 里、品牌实体在语料里几乎不存在。

---

## 2. 目标与验收指标

| 指标 | 基线（2026-11-18） | P0 后（11-22） | P1 后（12-05） | P3 后（2027-01-16） |
|---|---|---|---|---|
| 真实可抓 HTML 页数 | 27 | 34（+4 文档子页 + 404 + llms） | 60+（+6 专业页 +3 指南页 +28 工具事实页） | 1,200 → 7,907+ |
| 软 404（未知路径返回 200） | 100% | 0 | 0 | 0 |
| 工具详情页内链 `/tools/{id}` | 0 | ≥ 12 | ≥ 28（侧栏全量 + 相关工具） | 同 |
| 工具页 HTML 内技术事实 | 法/术/器 缺失 | 4 篇全在 HTML | 4 篇 + 事实块 + FAQ | 同 |
| 首屏 preload JS（gzip） | ≈560 KB | 不变 | ≤ 90 KB | ≤ 90 KB |
| sitemap `lastmod` | 全部 = 构建日 | 按真实更新 | 按真实更新 | 分片索引，标准库独立 |
| `llms.txt` | 缺失 | 存在且 200 | 含事实页链接 | 含标准库入口 |
| 探针命中（20 条提问被引用/提及） | 未测（预计 0–1） | 测基线 | 2–4 | 6–10 |

---

## 3. 阶段日历

| 阶段 | 起 | 止 | 天数 | 主题 | 可独立上线 |
|---|---|---|---|---|---|
| P0 | 2026-11-18（三） | 2026-11-22（日） | 5 | 可抓取性修复 + 补齐 6 个未上线工具 | 是 |
| P1 | 2026-11-24（二） | 2026-12-05（六） | 10 | 事实层 / FAQ / 内链 / 性能 / 指南页 | 每项独立 |
| P2 | 2026-12-08（二） | 2026-12-19（六） | 10 | 标准库长尾页（构建期直出） | 子集先行 |
| P3 | 2026-12-22（二） | 2027-01-16（六） | 20 | 全量语料 + 实体建设 + 探针监测 | 是 |

度量时点：**11-20（基线）**、**12-05（A）**、**12-19（B）**、**2027-01-16（C）**。

---

## 4. P0：可抓取性（2026-11-18 → 11-22）

### 11-18（三）｜软 404 归零

- 新增 `deploy/nginx/conf.d/dls_site.conf`（站点 `server{}` 目前不在仓库，先入库，否则下面每一条都不可复现）：
  ```nginx
  location / {
    try_files $uri $uri/ $uri.html $uri/index.html /404.html =404;
  }
  error_page 404 /404.html;
  location = /404.html { internal; }
  ```
- `scripts/prerender.mjs` 增加 `/404` 路由预渲染 → `dist/404.html`（第 253 行路由数组）。
- `src/views/pages/404/NotFoundPage.vue:28` 的 `useSeo` 调用补 `robots: noindex`；`src/composables/useSeo.ts:24` 的 `useHead` 增加可选 `robots` 参数（当前不透传）。
- **验收**：
  ```bash
  curl -o /dev/null -w '%{http_code}\n' https://dlslab.cn/tools/nonexistent-xyz   # 期望 404
  curl -s https://dlslab.cn/tools/nonexistent-xyz | grep -c 'noindex'             # 期望 ≥1
  ```

### 11-19（四）｜robots / sitemap 对齐

- `scripts/prerender.mjs:154` `writeRobots()`：补 `Disallow: /api/`；显式列出 `GPTBot` / `ClaudeBot` / `PerplexityBot` / `Bytespider` / `Google-Extended` 五段 `Allow: /`，与线上现状合并（消除漂移，以脚本为唯一真源）。
- `scripts/prerender.mjs:133` `writeSitemap()`：
  - `lastmod` 改为**取真实更新**：优先 `git log -1 --format=%cs -- <源文件>`，回退 `stat.mtime`；
  - 输出改为 sitemap index：`sitemap.xml`（索引）→ `sitemap-pages.xml`（工具/静态）+ 预留 `sitemap-standards.xml`（P2 产出）。
- **验收**：`curl -s https://dlslab.cn/sitemap.xml | grep -c lastmod`；`curl -s https://dlslab.cn/robots.txt` 含 5 个 UA 段与 `Disallow: /api/`。

### 11-20（五）｜AI 入口 + 文本类型

- 新增 `scripts/build-llms.mjs`，接入 `package.json` 的 `build`（`run-s … prerender llms`）：
  - `dist/llms.txt`：站点一句话定位 + 数据版本（读 `public/data/standards/meta.json` 的 `bundleId`）+ 28 个工具各一行（名称 / 一句话能力 / 链接 / 关键限制）+ 标准库入口；
  - `dist/llms-full.txt`：`public/docs/**/*.md` 全量拼接（124 篇，约 13 万字），带分隔标记。
- nginx（`dls_site.conf`）：
  ```nginx
  types { text/markdown md; text/plain txt; }
  gzip on; gzip_types text/plain text/markdown application/json application/xml text/css application/javascript image/svg+xml;
  ```
- **验收**：
  ```bash
  curl -sI https://dlslab.cn/llms.txt | head -3      # 200 text/plain
  curl -sI https://dlslab.cn/docs/coord_convert/tech.md | grep -i content-type   # text/markdown
  ```

### 11-21（六）｜法/术/器 进 HTML

- 方案（按代价排序，取 a）：
  - **a. 四篇并列进 DOM**：`src/views/layouts/ToolDetailView.vue` 的文档区从"tab 切换渲染单篇"改为"四块都渲染、非激活块 `hidden`"，预渲染即抓到全文；tab 仍是视觉切换，无行为回归。
  - b.（备选）预渲染时在 `scripts/prerender.mjs:118` 逐个点击 tab 累积 HTML —— 依赖 UI 结构，脆。
  - c.（P2 再做）真实子路由 `/tools/{id}/{tab}`，作独立可索引页。
- **验收**：`curl -s https://dlslab.cn/tools/coord_convert | grep -c EPSG` ≥ 1；`grep -c 'proj4.defs'` ≥ 1。

### 11-22（日）｜部署 + 线上复验

- 部署 6 个未上线工具（`battery_sizing` `cable_sizing` `dc_power_cabinet` `hvac_cooling` `room_layout` `sheet_template`），本地 28 = 线上 28。
- 一键复验：
  ```bash
  for u in / /tools /about /donate /standards /llms.txt /sitemap.xml /tools/coord_convert /tools/room_layout; do
    printf '%s %s\n' "$(curl -s -o /dev/null -w '%{http_code} %{size_download}' https://dlslab.cn$u)" "$u"; done
  curl -o /dev/null -w '%{http_code}\n' https://dlslab.cn/no-such-page    # 404
  ```
- P0 收尾记录写入第 11 节台账。

---

## 5. P1：事实层与内链（2026-11-24 → 12-05）

### 11-24（二）→ 11-25（三）｜工具页六段式事实块

新增 `src/components/tool/ToolFactBlock.vue` + 数据源 `public/docs/{id}/facts.md`（front-matter 承载表格），六段固定：

| 段 | 要求 | 示例（`coord_convert`） |
|---|---|---|
| 一句话答案 | 首段 40–60 字，含"做什么 + 数据去哪" | 浏览器内完成 WGS84 / GCJ-02 / BD-09 / CGCS2000 互转，文件不上传、结果不落库 |
| 支持范围表 | 坐标系代号（EPSG:4326 / 4490 / 3857）、投影、带号 | 两列表格，代号 + 用途 |
| 参数与公式 | 中央经线、比例因子、单位、精度量级 | 6° 带 `L0 = 6×带号 − 3`，3° 带 `L0 = 3×带号`，平面精度厘米级 |
| 边界与不适用 | 明确"不做什么" | 不做高程异常/大地水准面精化；GCJ-02 仅境内偏移 |
| 常见问题 | 6–10 条，问句用用户原话 | "WGS84 转 GCJ-02 偏多少米？" |
| 引用格式 | 可复制引用串 + 数据版本 | 大龙山工具间《坐标转换》，2026-11-18，URL |

- 首批 8 个：`coord_convert` `coords_convert` `distance_sensor` `get_add` `get_lonlat` `table2kml_point` `gis2excel` `shp2excel`。
- **验收**：单个工具页 HTML 去标签正文字数 ≥ 2,500；含 ≥1 个 `<table>` 与 ≥6 个 `<h3>` 问句。

### 11-26（四）｜FAQPage + BreadcrumbList

- `src/composables/useSeo.ts` 增加 `useFaqSchema(items)`、`useBreadcrumbSchema(trail)`；`useToolSeo()` 内串起来（当前 `useToolSeo` 只发 `SoftwareApplication`，见 `useSeo.ts:47-82`）。
- **验收**：Rich Results 测试中 `FAQPage`、`BreadcrumbList` 均有效。

### 11-27（五）｜每工具 OG 图

- 扩展 `scripts/build-brand-assets.mjs`（或新增 `scripts/build-og-images.mjs`）：用现有 `design/logo/og-cover.html` 模板批量出 28 张 `public/brand/og/{id}.png`（1200×630）。
- `useToolSeo` 的 `image` 传 `/brand/og/{id}.png`。
- **验收**：`curl -sI https://dlslab.cn/brand/og/coord_convert.png` → 200 png。

### 11-28（六）｜内链：侧栏输出真实链接

- `src/tools/createToolNavItems.ts` / `src/components/layout/DlsSidebar.vue`：工具项由 JS 列表驱动改为 `<RouterLink to="/tools/{id}">`，确保静态 HTML 有 `<a href>`；折叠态也保留 DOM（仅视觉隐藏）。
- 工具详情页底部新增"相关工具"（同 `profession` 取 3–4 个）。
- **验收**：`curl -s https://dlslab.cn/tools/coord_convert | grep -o 'href="/tools/[a-z0-9_]*"' | sort -u | wc -l` ≥ 12。

### 12-01（二）｜六个专业落地页

- 新增路由 `/tools/prof/:key`（`src/router/index.ts`），页面含：200 字专业说明 + 该专业工具列表 + 2–3 条 FAQ + 自引用 canonical；原 `/tools?prof=*` 301 → 新路径。
- **验收**：`/tools/prof/power` 返回独立 title（非"全部工具"）。

### 12-02（三）｜首屏减重

- 目标：`echarts` / `leaflet` 不进 `modulepreload`。手段：
  - `vite.config.ts:100` 的 `manualChunks` 保留分包，但用 `build.modulePreload.resolveDependencies` 过滤掉 `echarts|zrender|leaflet|geo-libs`；
  - 图表按需 `import()`（`useECharts` 内部动态引入）。
- **验收**：`curl -s https://dlslab.cn/tools/coord_convert | grep -o 'modulepreload[^>]*echarts' | wc -l` → 0；preload gzip 合计 ≤ 90 KB。

### 12-03（四）｜标题与描述去模板化

- 28 条 `title` / `description` 手写（`src/tools/toolData.ts` 的 `name` + `description` 为源）；改 `批量转换`→`批量坐标转换`、`点位KML生成`→`表格转 KML 点位`、`空间分析`→`Turf.js 空间分析`。
- `useToolSeo` 的 description 模板（`useSeo.ts:50`）改为"工具自有描述优先，缺省才拼模板"。
- **验收**：任意两个工具页 description 相似度 < 60%。

### 12-04（五）｜三篇"引用诱饵"页

新增 `/guides/:slug`（内容放 `src/content/guides/*.md`）：
1. `coordinate-offset-troubleshoot`：坐标偏差排查对照表（点落海里 / 六位数 / 0,0 / 整体偏几百米 → 病因 → 处理）；
2. `kml-shp-geojson-compare`：格式能力对照表（字段、坐标系、体积、可编辑性、适用工具）；
3. `tia-598-fiber-color-code`：TIA-598 12 色纤序（现埋在 `/about#fiber-colors`，独立成页 + 表格 + `DefinedTerm` schema）。
- **验收**：三页均被 sitemap 收录，HTML 含 ≥1 个对照表。

### 12-05（六）｜度量 A + 阶段复盘

按第 8 节探针集跑一轮，结果填台账。

---

## 6. P2：标准库长尾（2026-12-08 → 12-19）

### 12-08（二）→ 12-10（四）｜构建期直出脚本

- 新增 `scripts/build-standards-pages.mjs`：
  1. 读 `public/data/standards/core.80efd2af.json`（10,140 条）与 `meta.json`；
  2. 每条生成 `dist/standards/{slug}/index.html`，模板字段：标准号 / 中英文标题 / 状态（现行·作废·被代替）/ 发布·实施·废止日期 / 级别·性质·领域 / CCS·ICS / 代替与被代替 / 引用关系 / 数据包版本 / 复核提示；
  3. 页内 JSON-LD：`TechArticle` + `BreadcrumbList`；总览页另发 `Dataset`（记录数、更新日期、许可）；
  4. 单页体积目标 ≤ 60 KB（不内联全量数据）。
- 复用 `toolData` 与 `standard` 的样式变量即可，不引新依赖。

### 12-11（五）｜URL 策略

- slug = 标准号规范化：`YD/T 5120-2019` → `/standards/yd-t-5120-2019`；重号（同号不同 kind）追加 `-2`。
- 旧路由 `/standards/{32位hash}` 保留为 301 → slug（`src/router/index.ts:56` 已有该路由）。
- **验收**：随机 20 条 slug 200；旧 hash 301 到 slug。

### 12-12（六）｜子集上线

- 筛选：`status === '现行'` 且 `tags.length > 0` 且 `primarySpec ∈ {无线, 传输, 电源}` → 约 1,200 页，`sitemap-standards.xml` 单独一份。
- `/standards` 列表页纳入 `scripts/prerender.mjs:253` 路由（注意：该页拉 10.7 MB JSON，预渲染超时风险 → 给 `ROUTE_TIMEOUT` 单独放宽或让它走静态壳 + 后续注入）。

### 12-15（二）→ 12-16（三）｜抓取预算与分页

- `/standards?page=n` 的 canonical 指向自身；筛选参数组合不生成可索引页（`noindex,follow`）。
- 列表页 HTML 直接输出前 50 条 `<a>`（不依赖 JS 表格）——这是爬虫进入长尾的入口。

### 12-17（四）→ 12-18（五）｜全量上线

- 放开到 `现行` 7,907 条（作废 2,039 条随后一批，页内显式标注）。
- 记录构建耗时与 `dist` 体积（预估：7,907 × ~40 KB ≈ 320 MB，可接受；若超限改分片目录）。

### 12-19（六）｜度量 B + 复盘

---

## 7. P3：语料与实体（2026-12-22 → 2027-01-16）

| 日期 | 任务 |
|---|---|
| 12-22 → 12-25 | 全量作废标准页 + 状态横幅；`llms-full.txt` 纳入标准摘要（每页 2 行） |
| 12-28 → 12-31 | 实体：`Person`（DLS Rango / 大龙山兰戈）+ `sameAs`（GitHub / Gitee）+ `Organization` 补 `foundingDate` / `areaServed`；全站名称统一为"大龙山工具间" |
| 2027-01-04 → 01-08 | 外部语料 5 篇"答案版"（知乎 / CSDN / 公众号各 1–2 篇），同题精简、答案优先、带数字、回链主站 |
| 01-11 → 01-15 | `scripts/geo-probe.mjs`：维护 20 条探针，人工在 5 个引擎跑，输出 CSV（日期 / 引擎 / 是否提及 / 是否引用 / 引用段落） |
| 2027-01-16（六） | 度量 C + 总复盘 |

---

## 8. 探针集（固定 20 条，四个时点各跑一遍）

1. 基站坐标怎么转 CGCS2000
2. WGS84 转 GCJ-02 偏移多少米
3. 表格批量转 KML 用什么工具
4. KML 怎么批量转 Excel
5. 通信工程标准 YD/T 5120 现行吗
6. 通信工程标准库 在线查询
7. 在线坐标转换 不上传文件
8. 距离测算 两点 通信 基站
9. 经纬度转地址 高德 百度 接口
10. SHP 转 KML 在线
11. 通信工程 甘特图 工期倒排 工具
12. 光缆 12 色纤序 顺序
13. TIA-598 色序 标准
14. 高程查询 批量 在线
15. 历史天气 查询 批量 表格
16. 通信电源 负荷计算 工具
17. 机房 机架 U 位 排布 工具
18. 地震 数据 查询 接口 在线
19. Docx 模板 批量 导出 在线
20. 纯前端 数据 不上传 工具 推荐

记录字段：`日期 / 引擎 / 探针# / 是否提及"大龙山工具间" / 是否引用 URL / 引用段落摘要 / 竞品被引`。

---

## 9. 风险与回滚

| 风险 | 触发条件 | 应对 |
|---|---|---|
| 预渲染超时 | 标准库页进 `prerender.mjs` 后超 30 s（`ROUTE_TIMEOUT`） | 标准库一律走 `build-standards-pages.mjs` 的纯 Node 直出，浏览器只渲 `/standards` 壳 |
| 404 改造误伤 SPA 路由 | `try_files` 未包含 `$uri/index.html` | 上线前用 P0 的 9 条 URL 清单逐条验；保留上一版 nginx conf 备份 |
| 全量标准页撑爆 `dist` | 构建产物 > 500 MB 或部署超时 | 分片目录 + 分批部署；先 1,200 页 |
| 标准数据准确性反噬 | 作废/被代替条目未标注 | 状态徽章强制渲染，`review` 非空条目加"数据待复核"提示（现有组件 `ReviewBadge` 可复用） |
| SEO 建议过载导致内容失真 | 事实块被写成营销文案 | 事实块只允许"数字 + 单位 + 边界"，禁形容词；评审时按此卡 |
| 线上与仓库继续漂移 | 站点 `server{}` 不在仓库 | P0-11-18 第一条就是把它入库，之后所有 nginx 改动走 PR |

---

## 10. 明确不做

- 不引入 SSR 框架（Nuxt/Astro）：现有 Vite 预渲染 + 构建期直出够用，改造成本不成比例。
- 不做多语言 / hreflang：单语站点，先做中文语料密度。
- 不给筛选组合参数生成可索引页（`/standards?spec=…&status=…`）：只会制造重复内容。
- 不改 `道` 的文风，不删现有叙事段落。
- 不为 SEO 加关键词堆砌的隐藏文本（会被判定作弊，且对 GEO 无效）。

---

## 11. 进度台账（实施时填写）

| 日期 | 阶段 | 任务 | 状态 | 备注 / 偏差 |
|---|---|---|---|---|
| 2026-11-18 | P0 | 站点 `server{}` 入库 + 软 404 归零 | 已实施 | `deploy/nginx/conf.d/dls_site.conf`；`/404` 预渲染为 `dist/404.html`，页面带 `noindex,follow`。**偏差**：`/standards/{hash}` 详情页在 P2 直出前保留 SPA 兜底，否则旧链接会断 |
| 2026-11-19 | P0 | robots / sitemap 对齐 | 已实施 | robots 补 `Disallow: /api/` 与 5 个 AI 引擎 UA；sitemap 改索引 + `sitemap-pages.xml`，`lastmod` 取 `git log -1 --format=%cs` 真实提交日（实测已分布到 10-13 / 10-15 / 11-09，不再是构建日） |
| 2026-11-20 | P0 | `llms.txt` + `.md` MIME | 已实施 | 新增 `scripts/build-llms.mjs`（接入 `npm run build`）：`llms.txt` 28 工具 48 行 + 标准库版本号，`llms-full.txt` 125 篇 / 159k 字；`.md`/`.txt`/`.xml` MIME 在 nginx 与预渲染静态服务两侧都补了 |
| 2026-11-21 | P0 | 法/术/器 进 HTML | 已实施 | `DlsMainLayout` 文档区改「四篇全渲染 + 非激活 `hidden`」，tab 仍是视觉切换。实测 `/tools/coord_convert` 产物：`EPSG` ×2、`proj4` ×4 |
| 2026-11-22 | P0 | 部署 6 工具 + 线上复验 | 已上线 | 2026-12-05 发布：34 条预渲染路由、标准库入口、`llms.txt`/`llms-full.txt`、真 404、`.md` → `text/markdown`；线上无 `.env` 的构建产物已复验。详见 `docs/2026-12-05-production-deploy.md` |
| 2026-11-24 | P1 | 六段式事实块（首批 8 工具） | 待办 | |
| 2026-11-26 | P1 | FAQ / Breadcrumb schema | 待办 | |
| 2026-11-27 | P1 | 28 张 OG 图 | 待办 | |
| 2026-11-28 | P1 | 侧栏内链 | 待办 | |
| 2026-12-01 | P1 | 六专业落地页 | 待办 | |
| 2026-12-02 | P1 | 首屏减重 | 待办 | |
| 2026-12-03 | P1 | 标题描述去模板化 | 待办 | |
| 2026-12-04 | P1 | 三篇指南页 | 待办 | |
| 2026-12-05 | P1 | 度量 A | 待办 | |
| 2026-12-08 | P2 | 标准库直出脚本 | 待办 | |
| 2026-12-11 | P2 | slug 策略 + 旧路由 301 | 待办 | |
| 2026-12-12 | P2 | 子集 1,200 页上线 | 待办 | |
| 2026-12-15 | P2 | 列表分页可抓 | 待办 | |
| 2026-12-17 | P2 | 全量 7,907 页 | 待办 | |
| 2026-12-19 | P2 | 度量 B | 待办 | |
| 2026-12-22 | P3 | 作废页 + llms 扩展 | 待办 | |
| 2026-12-28 | P3 | 实体 schema | 待办 | |
| 2027-01-04 | P3 | 外部答案版 5 篇 | 待办 | |
| 2027-01-11 | P3 | 探针脚本 + 手动跑 | 待办 | |
| 2027-01-16 | P3 | 度量 C + 复盘 | 待办 | |
