# 竞品格局与对标报告（DLS Toolroom）

> 调研时间：2026-11-19　方法：MCP 网络检索 + 仓库实读
> 检索口径：浏览器端工具箱、GIS/坐标、文档模板批量生成、工程（电力/机房）计算、机房图纸与甘特图、中文工具站流量盘

---

## 一、我们的真实坐标

仓库实读结论（不是 README 自述）：

| 事实 | 证据 |
| --- | --- |
| 28 个工具，4 条产品线 | `src/tools/toolData.ts`：坐标/GIS(9)、文档模板(5)、工程计算(4)、公开数据(5)、图形(5) |
| 纯静态、零后端 | `vercel.json` + `dist/` 纯静态 + 构建期预渲染 `scripts/prerender.mjs` |
| 大文件走 Worker | `src/workers/filePipeline.worker.ts` |
| 每个工具 4 篇文档（方法/道/技/器） | `public/docs/{tool_id}/{method,tao,tech,tool}.md` |
| **规范条文库**（检索/筛选/引用/合集/导出 docx/xlsx） | `src/features/standards/**`（37 个文件、8 个测试套件、`scripts/build-standards-data.mjs`） |
| 境外数据源同源代理 | `src/utils/apiProxy.ts` + `deploy/nginx/` |
| 无 Service Worker / 无 manifest / 无 i18n | 全仓检索无命中（`serviceWorker`、`vite-plugin-pwa`、`i18n`、`locale`） |
| 无对外 API / CLI / MCP 入口 | 无相关目录或脚本 |

一句话：**我们不是「工具箱」，而是「垂直工程领域的本地计算 + 规范依据」平台，工具只是它的落地样例。**

---

## 二、竞品地图（六类）

### A. 通用浏览器端工具箱（数量与分发维度）

| 竞品 | 体量 | 打法 | 对我们的意义 |
| --- | --- | --- | --- |
| [IT-Tools](https://it-tools.tech) | 70+ 工具，GitHub 41k★，Vue，GPL-3.0，Docker 自托管 | "开发者瑞士军刀"，社区+star 引流 | 同技术栈同形态，是"规模模板" |
| [ATools](https://atools.tech) | 95+ 工具，Next.js + PWA，中英双语，Chrome 扩展 | 隐私叙事 + PWA 离线 + 扩展三件套 | 我们缺的三件事它都有 |
| [gottrix](https://gottrix.app) | 500+ 工具，WASM，CSP 硬约束 | "不需要信任"：CSP 禁外连 + 飞行模式自证 | **最强隐私话术范本** |
| [OnlyFiles](https://onlyfiles.in) | 19 个文件工具，pdf-lib/Canvas/WebCrypto | 100% 本地 + 离线 | 文件类工具的深度参考 |
| [CyberChef](https://gchq.github.io/CyberChef/) | 300+ 操作，可编排 recipe | 管道式组合 | 我们无"组合/流水线"能力 |
| [OmniTools](https://github.com/iib0011/omni-tools) | 自托管、静态、含媒体处理 | 自托管替代 iLoveIMG | MCP 化已在路上 |
| [I ❤ MEP](https://www.producthunt.com/p/i-love-mep) | 40+ MEP 工具（电缆/压降/冷负荷/桥架/消防电池/CCTV 存储） | 面向 MEP 工程师，免登录 | **与我们工程线的正面重叠** |

### B. GIS / 坐标（与我们产品线 1 最直接冲突）

| 竞品 | 关键事实 | 判定 |
| --- | --- | --- |
| [坤舆 ky-gis.com](https://ky-gis.com/zh) | 18 款 GIS 工具，WASM+Proj4js+Turf.js+MapLibre，明确"替代 epsg.io / geojson.io / mapshaper 的碎片化" | **单域上比我们更聚焦、叙事更锋利** |
| [mapshaper](https://mapshaper.org) | 拓扑简化、裁剪、dissolve、GeoTIFF、SVG 出图，CLI 与 Web 同一套命令 | 专业深度碾压，且开源 |
| [geojson.io](https://geojson.io) | 极简编辑/查看/分享 | 分享体验比我们好 |
| [geoprocesamiento.online](https://geoprocesamiento.online/en/) | GIS 格式转换 + **GIS→Excel 导出** + 额度制（1 次免费/日，之后走 credits） | 与我们 gis2excel 重叠，且已跑通付费 |
| [XRTech Free GIS Tools](https://xrtechgroup.com/free-gis-tools/) | KML/SHP/GeoJSON 查看、坐标 DD/DMS/UTM 批量互转 | 长尾 SEO 覆盖密集 |

### C. 文档模板批量生成（产品线 2）

| 竞品 | 关键事实 | 判定 |
| --- | --- | --- |
| [Veidne](https://alternativeto.net/software/veidne/about/) | 纯浏览器邮件合并，点选字段即占位符，AGPL | 交互比我们"模板打花括号"更友好 |
| [Documentero](https://documentero.com) / ActiveMerge / Docupilot / APITemplate | 模板 + 表单 + API + 电子签 + 定时投递，SaaS 按量计费 | 交付闭环（签/发/批）我们完全没有 |
| [docxtemplater](https://docxtemplater.com) | 我们用的库，官方生态含 PDF 转换、模块市场 | 上游生态就是竞品苗圃 |

### D. 工程计算（产品线 3）

| 竞品 | 关键事实 | 判定 |
| --- | --- | --- |
| [ElecCalc.site](https://eleccalc.site/) | 44 个电气计算器，IEC 60364/GB 16895/NEC 依据，试用版 + **离线完整版 + 报告模板** | 商业模式与"计算依据公开"打法可抄 |
| [机房百科 jifangbaike.com/tools](https://www.jifangbaike.com/tools) | UPS/电池/冷负荷/PUE/电缆/冗余一条龙 | 与我们 4 个工具几乎同题 |
| [NetEngineerLab](https://netengineerlab.com/tools/datacenter-power-calculators/zh/) | 专题化计算器 + **强内容解释**（为什么 PoE 和 PUE 放一起） | 内容 SEO 范本 |
| [EngCal](https://engcal.online/) | 电气/后备电源/暖通 计算器矩阵 | 结构化导航范本 |
| [IDC 设施运维 App](https://apps.apple.com/us/app/idc%E8%AE%BE%E6%96%BD%E8%BF%90%E7%BB%B4/id6744644168) | 焓湿图、短路电流、UPS 电池、断路器整定，工具编号可检索 | 移动端形态我们缺 |
| 浩辰 CAD 电力 / elec calc / Caneco / LOGOS | 单线图联动 + **Word 计算书（依据/条件/过程/校验）** + 厂商选型库 + BIM | 专业闭环的行业基准 |

### E. 图纸与进度（产品线 4）

| 竞品 | 关键事实 | 判定 |
| --- | --- | --- |
| [nVisual DC Designer](https://www.nvisual.com/dcdesigner/) | 四步工勘向导、毫米建模、冷热通道自动判定、DXF/CSV/PNG 导出、**AI 一句话出图**、单文件离线版 | **机房图这条线被全面超越** |
| [InfraToolbox](https://alternativeto.net/software/infratoolbox/about/) | 浏览器画机柜立面，按 U 位放置，自动维护一致性 | 机柜级细节比我们细 |
| [draw.io](https://www.drawio.com) | 免费开源、离线桌面版、机柜/网络图库 | 我们的替代品就是它 |
| [StarGantt 星甘](http://stargantt.cn) | 甘特图：`.mpp` 双向读写、基线对比、资源负荷、AI 生成（DeepSeek）、微信提醒 | **我们的甘特图只是"工期倒排"** |

### F. 中文工具站流量盘（分发维度）

[tool.lu](https://tool.lu)（~1.4M 访问/月）、[蛙蛙工具](https://www.iamwawa.cn)、[菜鸟工具](https://c.runoob.com)、sojson/bejson、uu 在线工具 —— 共同点：**长尾关键词覆盖 + 单工具单页 + 极简 UI**。它们功能远比我们浅，但分发远强。

---

## 三、逐维对标（★=领先，○=持平，▼=落后）

| 维度 | 我们 | 最强对手 | 判定 |
| --- | --- | --- | --- |
| 领域纵深（规范依据 + 计算过程） | 规范库 + GB 依据 + 四篇文档 | 浩辰/elec calc（软件内，不免费） | ★ |
| 跨域整合（GIS+电力+文档+图纸同站） | 4 条线在一个静态站 | 无同类（都只做一域） | ★ |
| 隐私结构性成立 | 无上传通道 | gottrix（CSP 硬约束） | ○（话术与证明弱） |
| 零后端成本 / 部署 | 纯静态 + 预渲染 + sitemap | IT-Tools/OmniTools 同级 | ★ |
| 工具数量与生态 | 28 | ATools 95+ / gottrix 500+ / CyberChef 300+ | ▼ |
| 离线 / PWA / 安装 | 无 SW、无 manifest | ATools、gottrix、OnlyFiles、nVisual | ▼ |
| 多语言 | 仅中文 | ATools、IT-Tools、坤舆、ElecCalc | ▼ |
| 机器接口（API/CLI/MCP） | 无 | OmniTools（FastMCP）、246-utility-MCP、geoprocesamiento | ▼ |
| AI 入口 | 无 | StarGantt 3.0、nVisual、Documentero | ▼ |
| 分享 / 协作 | 无状态化 | draw.io、osir 双链接、坤舆 | ▼ |
| 计算书 / 交付物 | 模板导出（docx/xlsx） | 浩辰/elec calc/LOGOS（Word 计算书） | ▼（半档） |
| 组合编排（流水线） | 无 | CyberChef recipe、DataChain | ▼ |
| 内容资产 | 每工具 4 篇文档（罕见） | NetEngineerLab / 机房百科（更强 SEO 结构） | ○ |
| 品牌与发布运营 | 无对外发布痕迹（域名 2026-06 注册） | Product Hunt / HN Show / 系列软文 | ▼ |

---

## 四、被"全面超越"的 7 项（必须补，按威胁度）

1. **工具规模与长尾覆盖**：28 → 目标 80。对手用数量吃搜索长尾，我们单工具质量高但入口太少。
2. **PWA + 真离线**：README 说"可离线"，但仓库里没有 Service Worker —— 这是**文档与实现不一致**，需修正（补 SW）或改口径。
3. **隐私可验证**：gottrix 用 CSP `connect-src` 白名单把"不上传"变成机器可验证事实；transformpipe 教用户开 Network 面板。我们只有一句声明。
4. **机器接口**：MCP/HTTP API/CLI 三入口已成工具箱标配（OmniTools 已接 FastMCP），我们零。
5. **AI 生成式入口**：nVisual"一句话出机房图"、StarGantt"一句话出甘特图"已落地；我们的 room_layout / gantt_chart 还停在表单交互。
6. **交付闭环**：计算书（依据+公式+中间量+结论）与图纸（DXF/1:1 毫米/图层）—— 浩辰与 elec calc 的护城河，nVisual 已用 DXF 打通。
7. **分享态**：无链接即无传播；对手普遍支持"只读链接 + 可编辑链接"。

## 五、我们"全面超越"的 6 项（要打出去，不是留着）

1. **规范条文库 × 工具的绑定**：任何竞品都没有"查到条文 → 用对应工具算 → 导出引用该条文的计算书"这条链。这是唯一不可复制的组合。
2. **四层文档体系**（方法/道/技/器）：IT-Tools、ATools、gottrix 的工具页都只有一句说明。
3. **跨域同站**：GIS 转换与电缆选型出现在同一导航下，服务的是同一类"通信/机房工程"用户，竞品全是单域。
4. **零后端 + 预渲染 SEO + 同源代理**：既有静态的成本结构，又能直连境外公开数据（竞品要么上后端，要么放弃 API 类工具）。
5. **MIT + 可 fork + 单命令内网部署**：比 GPL 的 IT-Tools、AGPL 的 Veidne 更适合企业内网落地。
6. **工具级测试与质量闸门**：`build` = lint + 类型 + 单测 + 预渲染，工程规范类工具箱极少做到。

---

## 六、可学习清单（按 ROI 排序）

### P0（1–2 周，直接补短板）

1. **PWA + 离线**：`vite-plugin-pwa`，precache `dist/`，工具页离线可用；加 `/offline` 说明页。对标 ATools、gottrix。
2. **隐私验证页 `/verify`**：给出 DevTools Network 自证步骤 + 设置 CSP（`connect-src 'self' https://<proxy-domain>`），把"结构性无上传"变成可检验的响应头。对标 gottrix 的 proof 页。
3. **修正 README 口径**：在 SW 落地前，把"可离线"改成"静态资源可缓存，在线查询类工具需网络"。
4. **URL 状态化 + 分享**：room_layout / gantt / sheet_template / 计算类工具把参数压进 URL（lz-string + fragment），生成只读链接。对标 draw.io / 坤舆。

### P1（1–2 月，建护城河）

5. **计算书导出**：`cable_sizing / battery_sizing / dc_power_cabinet / hvac_cooling` 输出 docx/pdf「计算书」：依据条文（直接引用规范库 ID）+ 公式 + 中间量 + 结论 + 校验。对标浩辰/electric calc/LOGOS，但我们是唯一能自动带条文引用的。
6. **规范库独立 SEO 面**：每条条文一个可索引页（`/standards/{code}/{article}`），与工具页双向互链；工具页显式标注"依据 GB xxxx 第 x 条"。对标 NetEngineerLab 的专题结构。
7. **AI 参数生成（BYOK）**：一句话 → LLM 产出结构化参数 JSON → 本地计算。先做 room_layout（"35×20 米、6 排冷热通道、20 台 600 宽机柜"）与 gantt_chart（工期倒排）。对标 nVisual / StarGantt，且我们保持"计算在本机"。
8. **机器接口薄壳**：Cloudflare Pages Functions / Worker 暴露 `/api/tools/{id}`（纯函数入参出参，不落文件），再发一个 MCP server（`dls-toolroom-mcp`）+ `npx dls-toolroom` CLI。对标 OmniTools FastMCP。
9. **补齐高价值邻接工具（+20 个）**：SHP↔GeoJSON↔GPX↔DXF 互转、KML 批量、Excel 拆分/合并/去重、PDF 合并/压缩（pdf-lib）、图片压缩 + EXIF 清除（canvas）、二维码批量、坐标文件批量（已有基础）、机房清单 → BOM。

### P2（季度级，做增长）

10. **i18n（中/英）**：GIS + 工程计算两类先做，吃海外长尾。对标 IT-Tools/坤舆。
11. **发布运营**：Product Hunt + HN Show + 掘金/CSDN 系列软文（题目学 nVisual："机房还在用 CAD 手画？"）。域名 2026-06 才注册，品牌资产为零。
12. **商业模式**：免费工具 + 企业内网部署包（MIT 允许）+ 定制工具开发；计算器加"报告模板/无水印离线版"分层（对标 ElecCalc 试用版、geoprocesamiento 的 credits）。
13. **移动端形态**：PWA 安装 + 大按钮表单（对标 IDC 设施运维 App 的工具编号可检索）。

---

## 七、风险与判断

- **数量军备竞赛陷阱**：ATools 95+、gottrix 500+ —— 追数量永远追不上，且会稀释"垂直 + 规范"的唯一性。**补数量只补与本域相邻的长尾**（GIS/机房/文档），不做 JSON 格式化这类红海。
- **薄后端 vs 隐私边界**：API/协作/AI 都需要服务端，一旦引入就必须守住"文件不上传"，只传参数与结构化状态。这是可以同时成立的设计，但要在架构文档里写死。
- **文档与实现一致性**是一类系统性风险（离线口径已出现一例）：凡是 README 承诺的能力，都应在 CI 里有对应检查（Lighthouse/PWA 审计、CSP 头断言、外连域名白名单扫描）。

## 八、一句话结论

> 竞品在"工具数量、离线、多语言、AI 入口、机器接口、交付闭环"六个面上全面超越我们；我们在"规范依据 × 计算 × 文档 × 跨域同站"上无人可及。**策略不是把 28 做到 500，而是把"规范—工具—计算书"这条链做成闭环，再用 PWA、分享态、MCP 三个低成本接口把闭环分发出去。**
