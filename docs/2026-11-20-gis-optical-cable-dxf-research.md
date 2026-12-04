# 2026-11-20 · 通信设施 GIS 标注 → 光缆生成 → DXF 施工图 技术调研

> 范围：只做调研，不落任何代码。
> 需求（粗）：在 GIS 页面上标注杆路、钢绞线、管道、桥架、槽道、直埋、墙钉路由等通信基础设施；
> 标记起终点生成光缆；结合 GIS 与高程信息，生成 DXF 详细光缆施工图。
>
> **2026-11-20 追加约束：项目无后端，纯前端。§4 的路线 B / C 作废，落地方式以 §7 为准。**

## 0. 结论先行

1. **没有可以直接拿来就用的端到端开源项目。** 这个需求在业内被拆成两件事：GIS 做"路由规划/资源管理"，CAD 做"施工图"。两侧各有成熟工具，中间那段"从 GIS 数据自动生成符合通信制图规范的 CAD 施工图"**没有开源实现**，国内这块基本是商业 CAD 插件（DXcad、DPCAD、春晨等）。
2. **最接近的两个参照物**：编辑侧是 **FiberQ**（QGIS 插件，GPL-3.0，对象模型和你的需求几乎一一对应，但不做 DXF）；出图侧是 **nVisual FiberMap**（浏览器内 GIS 录入 → 导出 DXF/Excel/PDF，但闭源、且不做杆路弧垂与断面）。
3. **本仓库已经有一半底座**，这决定了最优路径是"自研业务层 + 复用现成件"，而不是引入一个大系统：`leaflet` + `@turf/turf` + `proj4` + `gcoord`（坐标系纠偏）+ `@tarikjabiri/dxf`（DXF 写出）+ `sheet_template` 里已验证的"图框/标题栏 → BLOCK + INSERT"出图模式。**在纯前端约束下这条结论更强：只剩 `geotiff.js` 一个必加依赖（见 §7）。**
4. **真正难的三个点不是画图**：① 坐标系（CGCS2000 高斯投影 / WGS84 / GCJ-02 三者不能混）；② 高程（公开 DEM 是 DSM、30 m 级、且高程基准不一致，直接用来生成施工图会出错）；③ 规范（图例、图框、净距校验、"一图一表"工程量）。
5. **行业事实标准是"在 CAD 里画施工图"**，这恰好说明"GIS 直接出施工图"是差异化机会，也解释了为什么没有现成件可抄。

## 1. 需求拆解

| 段 | 要解决的问题 | 关键输出 | 技术难点 |
|---|---|---|---|
| A 设施建模与标注 | 杆、吊线、管道、桥架、槽道、直埋、墙钉路由的绘制、属性、连接关系 | 带拓扑的矢量图层 + 属性表 | 拓扑打断、同杆多缆/共沟多管的"层"模型、绘制交互（吸附/正交/里程） |
| B 光缆生成 | 选起终点 → 沿设施找路径 → 生成光缆段 | 光缆段、长度、程式、纤芯、接头 | 图上寻径（加权最短路）、长度换算（自然弯曲+预留）、跨段归属 |
| C 高程与断面 | 沿路由取地面高程、算杆位高程/埋深/净距/弧垂 | 纵断面、杆路图、净距校验 | DEM 精度与基准、DSM≠DTM、吊线弧垂计算 |
| D 施工图出图 | 图框/标题栏/图例/块库/标注/分幅 → DXF | A3 分幅图、杆路图、管道平面/断面图、光缆图 | 比例与字高换算、块库、中文字体、布局 |
| E 工程量 | 与图纸同源的 BOM/工程量表 | 材料表、工程量表 | 图元与定额/材料编码的绑定 |
| F 数据模型 | 存什么、怎么交换 | GeoPackage/PostGIS/JSON | 关系建模（缆-段-杆-管孔-纤芯） |

## 2. 现成项目盘点

### 2.1 FiberQ —— 编辑侧最接近（推荐精读）

- 形态：QGIS 插件（Python），GPL-3.0，NLnet 资助，v1.5.0（2026-09-17），支持 QGIS 3.22 LTR ~ QGIS 4/Qt6。
- 对象模型：`Route`（路由）、`Pole`（电杆）、`Manhole`（人孔）、`Duct`（管道）、`Aerial/Underground Cable`（架空/直埋光缆，分 backbone/distribution/drop）、`ODF/OTB/TB/TO/Patch Panel/Joint Closure/Cabinet`、`Reserve`（余长）、`Splice`（熔接）、`Connection`。
- 能力：基于拓扑自动生成 Cable/Reserve/Splice/Connection，自动出 BOM，光原理图（Optical Schematic），v1.5 增加了"交换包"（GeoPackage + 每类要素一个 GeoJSON，带 `fiberq_uuid` 跨工具身份）。
- 导出：GeoPackage / GPX / KML / KMZ / 交换包。**明确没有 DXF**，也没有高程/断面/弧垂。
- 结论：**不能直接用，但数据模型直接可抄**。它的"路由-杆-人孔-管道-光缆-接头-余长"就是你要的那套骨架。

### 2.2 nVisual FiberMap —— 出图侧最接近

- 形态：浏览器内运行的本地工具（前端原生 HTML/Canvas，后端 Node/Go 单文件），项目数据存本地 JSON，可离线内网部署。免费下载，**闭源**。
- 能力：在 GIS 地图上录入接头包、ODF、OLT、ONU、分光器、井、管段、光缆段、管孔敷设关系；GIS 图 / 纤芯图 / 管井图 / 路由图四视图；合规自检；一键导出 **Excel / PDF（矢量）/ PNG / DXF（分图层）**。
- 缺：不做杆路弧垂、不做地形断面、不做杆路图/管道断面图的参数化生成，没有施工图深度的净距校验。
- 结论：**"GIS 录入 → DXF 交付"这条链路的产品形态可以直接对标**，技术栈（无框架 + Canvas + 本地 JSON）对本仓库也有参考价值。

### 2.3 Kuwaiba —— 资源库存侧，偏重

- 开源（APLv2 / GPLv3 双许可），Java，Neo4j 图数据库；物理层含 OSP 模型（duct、pole、fiber、geographic assets），有地理地图视图（室内/室外节点与链路）。
- 结论：适合做"运营商级资源台账"，不适合做"施工图生成"；如果未来要做资源管理系统可以先看它的数据模型，但引入成本高。

### 2.4 QCT GIS2DXF Exporter —— QGIS→DXF 的现成导出器

- QGIS 插件，把任意矢量+栅格图层导出为 AutoCAD R2000 DXF，按裁剪框裁剪，点要素输出为**带属性的 BLOCK**，支持按字段赋 Z 值、符号颜色/线宽、栅格作为带地理参考的 IMAGE xref，无需第三方 Python 包。
- 结论：**"底图 + 点块"这一段可以白嫖**；但它是"导出现有图层"，不是"按规范参数化生成施工图"，图框、标注体系、杆路图仍要自己做。

### 2.5 国内 CAD 插件生态（重要，但不可复用）

- **DXcad**：通信线路工程设计/竣工图绘制软件，支持 AutoCAD/中望/浩辰，杆路、管道、缆线程式、自动标注段长、工作量统计。
- **DPCAD**（通信人家园，免费授权）：29+ 命令覆盖杆路/管道/地形/图块/统计，`ZDG` 批量杆路、`ZGD` 批量管道、`QD` 吊钉槽埋、`TJ` 光缆统计、`E2C` 表格插入，配套 `DPCAD_BLOCK` 图块库（杆块、管道、引上、拉线、盘留、光交面板）。
- **春晨 CAD 通信管线插件**：随机/单档连绘杆路管道、光缆程式、通用计算、排版打印导预算。
- 结论：这三个**验证了"施工图"要哪些命令和块**，是最好的交互/图块对标样本；但都是闭源 VLX/ARX，不可复用。

### 2.6 数据交换标准

- **Open Fibre Data Standard**（Open-Telecoms-Data）：用 node/span + 技术属性描述光纤网络，适合做对外交换格式参考。
- **FiberQ 交换包**：GeoPackage + 每类要素 GeoJSON + `fiberq_uuid`，带一致性清单，CC-BY-4.0 规范，可直接借鉴其"跨工具身份"设计。

### 2.7 商业对标（了解边界即可）

- **NetWorks Fixed Access**（Detecon）：FTTx OSP 规划/优化/文档，真比例施工图、**自动出图含文字定位**、DXF/KMZ/Shape 导出。
- **NET Engineering**（TKI）：基于 AutoCAD Map 3D + Oracle/PostgreSQL，做到管孔/纤芯级，出施工图与断面。
- **IT-SIMPLICITY NetDesign**：基于 AutoCAD，图元带扩展数据（300+ 变量），图元即工程量。
- **SPIDAcalc / PLS-CADD**：杆塔荷载、弧垂张力、限界校验的行业标杆。
- **Lux**：AI agent 做光纤设计 + DXF/Shapefile 导出（2026 年的新形态，值得关注但不可控）。

**汇总：**

| 项目 | 形态/许可 | 覆盖 A 标注 | B 光缆 | C 高程 | D DXF | 能直接用？ |
|---|---|:--:|:--:|:--:|:--:|---|
| FiberQ | QGIS 插件 / GPL-3.0 | ● | ● | ○ | ✕ | 否，模型可抄 |
| nVisual FiberMap | 浏览器工具 / 闭源免费 | ● | ● | ✕ | ● | 否，形态可对标 |
| Kuwaiba | Java 服务 / APLv2·GPLv3 | ○ | ○ | ✕ | ✕ | 否，太重 |
| QCT GIS2DXF | QGIS 插件 | ○ | ✕ | ✕ | ● | 部分（底图/点块） |
| DXcad/DPCAD/春晨 | CAD 插件 / 闭源 | ● | ● | ✕ | ●(DWG) | 否，但可对标命令与块库 |
| Open Fibre Data Std | 规范 | — | ○ | ✕ | ✕ | 仅数据模型 |

## 3. 库选型

> 本节按"能力"评估，不预设部署形态；**纯前端约束下的取舍（哪些候选直接出局）见 §7**。

### 3.1 地图与编辑

| 候选 | 说明 | 适配度 |
|---|---|---|
| **Leaflet 1.9**（已用） | 轻、生态大、上手快 | ★★★★ 现有底座，继续用 |
| **Terra Draw**（MIT，零依赖） | 一个 API 适配 MapLibre/Leaflet/OpenLayers/Mapbox/Google/ArcGIS；内置吸附、旋转缩放、撤销重做（v1.26） | ★★★★ 若要"专业绘制手感"（吸附/正交/撤销），优先它而不是自己写 |
| MapLibre GL JS | 矢量瓦片、性能好，适合大范围底图 | ★★★ 迁移成本高，可后置 |
| OpenLayers | GIS 能力最全（投影、WMS/WMTS、拓扑编辑） | ★★★ 偏重 |
| CesiumJS | 三维地形、剖面分析（`sampleTerrainMostDetailed`） | ★★★ 只在需要三维/实景时引入 |
| Leaflet-Geoman / mapbox-gl-draw | 老牌绘制插件 | ★★ 维护与吸附能力弱于 Terra Draw |

### 3.2 几何与坐标

| 候选 | 用途 | 备注 |
|---|---|---|
| **@turf/turf**（已用） | 缓冲、长度、最近点、点在线上、简化 | 直接可用 |
| **proj4**（已用） | WGS84 ↔ CGCS2000 高斯投影 | 出图坐标必用 |
| **gcoord**（已用） | WGS84/GCJ-02/BD-09 互转 | 只用于"底图对齐"，**不能用于出图坐标** |
| JSTS / shapely | 线段求交、打断（noding）、缓冲 | 拓扑打断需要 |
| PostGIS | 空间库 + 拓扑 + 寻径 | 数据量大时上 |

### 3.3 拓扑与寻径（起终点 → 光缆）

| 候选 | 说明 | 结论 |
|---|---|---|
| **pgRouting**（GPLv2） | PostGIS 扩展，`pgr_createTopology` + `pgr_dijkstra`/`pgr_ksp`/`pgr_drivingDistance` | 数据量大、多用户时首选；已有专利（CN114422885A）用它在 PostGIS 上做光缆路由搜索，路线成熟 |
| **networkx**（Python） | 小规模图算法、最短路、K 最短路 | 离线批处理/出图服务里够用 |
| 前端自建邻接表 + Dijkstra | 单项目、几千节点 | 最轻，无需后端；本仓库场景大概率够 |
| Turf `shortestPath` | 前端最短路 | 只适合简单线网，无权重/多约束 |

> 关键：**线要素必须在节点处打断**，否则"杆 A 到杆 C"永远搜不通。这是 GIS 做管网最常见的第一号坑。

### 3.4 高程 / DEM

| 候选 | 用途 | 结论 |
|---|---|---|
| **rasterio / rioxarray**（Python） | 沿线路采样 DEM、剖面、等值线 | 后端出图的标准做法；`rasterio.sample()` 批量采样比逐点快一个量级 |
| QGIS Profile Tool / QNEAT3 | 桌面查看剖面 | 验证用 |
| Cesium `sampleTerrainMostDetailed` | 三维场景取高程 | 三维形态用 |
| maplibre-gl-terradraw `computeElevation` | 前端从 terrain-RGB 瓦片取高程 | 纯前端方案的可行路径 |

**数据源**：SRTM 30 m、ASTER GDEM 30 m（地理空间数据云，免费）、ALOS 12.5 m、Copernicus GLO-30、天地图（数据下载已迁至 `cloudcenter.tianditu.gov.cn`）。**注意**：ALOS 12.5 m 是**大地高（椭球高）**，SRTM 是 EGM96 正高，混用会差十几到几十米；且这些都是 **DSM（含植被/建筑）**，不是 DTM。

### 3.5 弧垂 / 力学（杆路、吊线）

| 候选 | 说明 | 结论 |
|---|---|---|
| **OpenLine**（Python，PyPI） | 架空导线建模：阻抗/载流量（IEEE 738）/弧垂/张力，含导线与杆塔目录 | 电力导线模型，算法可借，参数与规范要换 |
| **OTLS Models**（C#，公有领域） | TransmissionLine / Sagging / SagTension / ThermalRating，含 EPE 电缆模型 | 参考实现，语言不匹配 |
| **ATLDP** | 开源输电线路设计程序（含平断面/排杆） | 结构与交互可参考 |
| CableCalc（Python） | 自承式光缆垂度/张力，按 PUE-7 算支架荷载 | 小工具，公式参考 |
| SPIDAcalc / PLS-CADD | 商业标杆 | 只做对标 |

> 通信吊线的机械计算（钢绞线 7/2.2、气象区、安全系数、临界杆距、临界温度、最大垂度）在行业规范与设计手册里有完整公式，可自研；不需要引入完整电力线路软件。

### 3.6 DXF 生成

| 候选 | 能力 | 结论 |
|---|---|---|
| **@tarikjabiri/dxf**（TS，MIT，**已用**） | AC1021+；图层/线型/文字/块/INSERT/多段线/圆/弧/样条/线性-对齐-半径-角度标注；浏览器内直接 `stringify()` | ★★★★★ 现有 `sheetDxf.ts` 已用它做"图框 + 标题栏 BLOCK + INSERT"，继续沿用；布局/视口/打印样式等高级特性支持有限 |
| **ezdxf**（Python，MIT） | R12–R2018 读写、paperspace/viewport/dimstyle/hatch/XDATA、drawing 插件可转 PNG/PDF/SVG、`odafc` 可读写 DWG | ★★★★★ 若要"真正的施工图版式"（布局、视口、标注样式、填充），后端用它 |
| QCT GIS2DXF | 从 QGIS 导底图/点块 | 底图段可用 |
| dxf-writer (js) | 轻量，实体少 | 不推荐 |
| LibreDWG（GPL）/ ODA File Converter（免费） | DWG 读写/转换 | 只在必须交付 DWG 时用 |

## 4. 落地路线

> **本节已被 §7 取代。** 项目确认无后端，路线 B（QGIS + Python 出图服务）与路线 C（前端编辑 + 后端出图）作废，仅保留路线 A 并展开为 §7。

### 路线 A：纯前端一体（最贴合本仓库）

`Leaflet + Terra Draw + Turf + proj4 + 自建拓扑 + @tarikjabiri/dxf + 现有图框模板`

- 优点：零后端、可离线、和 toolroom 其它工具一致（都是浏览器内出文件）、复用 `sheetDxf.ts`。
- 缺点：DEM 采样要靠 terrain-RGB 瓦片或预下载小范围 DEM；复杂版式（布局/视口）要手写。
- 适合：单项目、线路长度几十公里内、A3 分幅、图面以"杆路图 + 路由图"为主。

### 路线 B：QGIS / FiberQ + Python 出图服务

`QGIS(或 FiberQ) 编辑 → GeoPackage/PostGIS → Python(ezdxf + rasterio) 出图`

- 优点：数据模型和编辑体验直接白嫖 FiberQ；ezdxf 能力最强；DEM 采样、弧垂、净距校验都在 Python 里做，好测试。
- 缺点：要装 QGIS、要后端、部署重；和 toolroom 的"浏览器工具"形态不一致。
- 适合：设计院工作流、需要 PostGIS 协同、图纸要求高。

### 路线 C：混合（推荐给"详细施工图"）

`前端编辑/预览（现有栈） → 导出项目 JSON/GeoJSON → 后端 Python 出 DXF/PDF`

- 前端负责"看得见、点得准"；后端负责"算得对、画得规范"。
- DXF 用 ezdxf 出（布局、视口、标注样式、填充齐全），前端用 `@tarikjabiri/dxf` 出"快速预览版"。
- 代价：多一个服务；但把最难的部分（DEM、弧垂、版式）放到可测试的 Python 侧。

## 5. 关键坑（比选型更重要）

1. **坐标系三层混用**
   - 底图：天地图是 CGCS2000，高德/腾讯是 GCJ-02，百度是 BD-09；
   - 业务数据：勘察常用 WGS84 或 CGCS2000；
   - 出图：必须是 CGCS2000 高斯-克吕格（带号 + 中央子午线）或地方独立坐标系，单位米。
   - `gcoord` 只能把 GCJ-02 底图"摆正给你看"，**纠偏后的坐标不能写进施工图**。施工图坐标必须来自测绘成果。

2. **高程基准与 DSM**
   - 椭球高 vs 1985 国家高程基准，差的不是小数；
   - DSM 含树/房，城区管道路由的"地面高程"会偏高；
   - 30 m DEM 在 50 m 杆距上取杆位高程，误差可达米级 → **只能做初设/示意；施工图必须 1:500~1:2000 实测地形图、RTK 或无人机 LiDAR**。这是"根据高程信息生成施工图"最大的现实约束，建议在需求阶段就和甲方把这条钉死。

3. **拓扑打断与"层"模型**
   - 线要素不打断 → 寻径失败；
   - 同杆多缆、共沟多管、桥上/槽道/墙钉并存 → 需要"支撑物（support）"与"占用（occupancy）"两层，而不是一条线一个属性。

4. **比例、图幅与字高**
   - A3 1:500 一张图约覆盖 200 m × 140 m，2 km 线路就是十几张；必须做分幅（按里程桩号或网格）与批量出图；
   - 字高按比例换算（2.5/3/3.5，宽高比 0.7 是行业常见做法），标注不能"图上好看、打印糊成一团"。

5. **中文字体**
   - DXF 里用 TrueType（宋体/仿宋）文字样式，避免 SHX 字体缺失导致乱码/问号；跨机器打开要保证字体存在。

6. **规范内容**
   - 制图：**YD/T 5015-2015《通信工程制图与图形符号规定》**（现行，2016-01-01 实施，代替 2007 版）——图框、图例、符号、画法。
   - 设计：**GB 51158-2015《通信线路工程设计规范》**（现行）——6.4.8 条明确杆路与其它设施的最小水平净距、架空光缆架设高度、交越垂直净距，这些正是施工图要校验的。
   - 图纸组成（招标文件口径）：光/电缆图（含纤序）、管孔占用图、杆路图、管道平面图、管道断面图；设计文件口径还要路由图、布放图、配盘图、纤芯图、色谱表、成端图。
   - **"一图一表"**：工程量表必须跟图同源，不能图算一遍、表抄一遍。

7. **性能**
   - 一张图几千个图元、几百张图连续生成 → DXF 体积与 CAD 打开速度会成为体验瓶颈；用 BLOCK 复用（一根杆一个块、一个图例一个块）而不是逐图元堆。

## 6. 建议的 PoC（只验证，不实施）

| # | 验证什么 | 做法 | 通过标准 |
|---|---|---|---|
| P1 | 数据模型够不够 | 装 FiberQ，用一段真实杆路跑"画路由→放电杆→生成光缆→出 BOM" | 字段能映射到你的杆路/管道/光缆台账，缺的字段不超过 20% |
| P2 | DXF 能不能达标 | 用现有 `sheet_template` 的出图能力，画一张 A3 杆路图（10 根杆 + 吊线弧垂 + 杆号/杆距 + 图例 + 工程量表） | 在 AutoCAD/中望/浩辰打开无乱码、比例正确、块可编辑 |
| P3 | 高程误差有多大 | 取 2 km 线路，对比 30 m DEM 与 1:2000 地形图的纵断面 | 量化出"哪些图能用 DEM、哪些必须实测"的界线 |

**三个决策点**：① 前端出图还是后端 ezdxf；② 要不要 PostGIS/pgRouting；③ 产品形态是"Web 工具"还是"QGIS 插件 / CAD 插件"。

## 7. 纯前端约束下的修订（2026-11-20 追加）

> 确认：项目无后端，纯前端；部署是静态站点。§4 的路线 B / C 作废。
> 本章是按纯前端重做的落地方式，**替代 §4 和 §6**。

### 7.1 结论：纯前端能闭环，且不缺关键件

四段全部可以在浏览器内完成：

| 段 | 纯前端实现 |
|---|---|
| A 标注/编辑 | Leaflet（已用）+ Terra Draw（可选）+ Turf（已用） |
| B 光缆生成 | 内存邻接表 + Dijkstra（~80 行 TS） |
| C 高程/断面 | Open-Meteo（已在用，90 m）+ `geotiff.js` 读用户上传的实测 DEM |
| D 施工图 DXF | `@tarikjabiri/dxf` 2.10（已装，能力见 7.3） |

**唯一必须新增的依赖是 `geotiff.js`（MIT）**，其余都能用现有栈。原来"必须上后端"的三个理由——DEM 采样、拓扑寻径、DXF 版式——在前端都有等价解法。

### 7.2 后端能力 → 前端替代

| 原方案（后端） | 纯前端替代 | 可行性 |
|---|---|---|
| rasterio / `rasterio.sample()` 采 DEM | `geotiff.js` 读本地 GeoTIFF + 双线性采样 | ✅ 文件由 `<input type=file>` 选，不走网络，无 CORS |
| PostGIS 存空间数据 | GeoJSON + IndexedDB；需要落盘就导 GeoPackage（`sql.js` + wasm，可选） | ✅ 项目级数据量足够 |
| pgRouting 寻径 | 内存邻接表 + 二叉堆 Dijkstra；或 `ngraph.path` / `graphology` | ✅ 千级节点毫秒级 |
| PostGIS 拓扑打断（noding） | Turf `lineIntersect` + `lineSplit`，配网格/四叉树索引只测邻近线段 | ✅ 万级段以内可接受 |
| ezdxf 出图 | `@tarikjabiri/dxf` 2.10 | ✅ 见 7.3，够用 |
| Python 算吊线弧垂/张力 | 闭式悬链线（或抛物线近似），纯 TS | ✅ 公式不长，几十行 |
| 服务端批量渲染 | Web Worker + 分幅 + BLOCK 复用 + JSZip 打包 | ✅ 已装 jszip |

### 7.3 现有 DXF 库能力清单（实测已装 v2.10.0）

查 `node_modules/@tarikjabiri/dxf/lib/index.d.ts`，v2.10.0 已具备：

- **实体**：`addLine` / `addLWPolyline`（顶点支持 `bulge`，可画圆弧段，还有 `bulge(fillet)` 辅助函数）/ `addPolyline3D` / `addCircle` / `addArc` / `addEllipse` / `addSpline` / `addPoint` / `addText` / `addMText` / `addHatch`（填充，断面与图例可用）
- **块**：`addBlock` / `addInsert` / `addAttrib`（块属性）——杆号、图签、图例可以直接做成属性块，CAD 里用 ATTEXT/数据提取批量取数
- **标注**：`addLinearDim` / `addAlignedDim` / `addRadialDim` / `addDiameterDim` / `addAngularLinesDim` / `addAngularPointsDim`
- **表**：图层、线型、文字样式（现有代码已用 `simhei.ttf` + cap-height 0.6875 校准中文文字高度，直接复用）

缺/弱的部分：

| 缺口 | 影响 | 结论 |
|---|---|---|
| paperspace 布局与视口 | 想用"布局出图"的团队会不习惯 | 不影响：`sheetDxf.ts` 已在 model space 用 BLOCK+INSERT 出图框，通信施工图通常也不需要布局 |
| 打印样式 CTB/STB | 线宽靠图层色号近似 | 可接受；真要打印样式让用户在 CAD 里套模板 |
| DWG 直出 | 不能直接给 .dwg | 用 ODA File Converter（免费）转，或用户在 CAD 里另存 |
| 图像 xref / 光栅底图 | 卫星影像当底图不行 | 底图另出（PNG/PDF），或后续补 IMAGE 实体 |

**结论：这个库足够出通信线路施工图，不需要后端 ezdxf。**

### 7.4 纯前端的高程方案（分三级）

| 级别 | 数据源 | 精度 | 适用 | 实现 |
|---|---|---|---|---|
| **L0 预览/初设** | Open-Meteo `/v1/elevation`（**仓库已在用**） | Copernicus DEM GLO-90：90 m，**DSM**（含建筑/植被），高程在 **EGM2008** 大地水准面之上，官方标称绝对误差 < 4 m（90% 线性误差，全球平均） | 走向示意、纵断面草图、杆高初判 | 100 点/请求，约 600 次/分；2 km 按 10 m 采样 = 200 点 = 2 次请求 |
| **L1 施工图** | 用户上传的 GeoTIFF / ASC（1:2000 实测、无人机 DSM/DTM、RTK 点） | 取决于测绘成果 | 真正的施工图断面、杆位高程、埋深、净距 | `geotiff.js`：`fromBlob(file)` → `readRasters({ bbox, resampleMethod: 'bilinear' })`，全本地 |
| **L2 可选** | 构建期把 terrain-RGB 瓦片缓存进 `public/`（沿用 `scripts/build-*.mjs` 的做法） | 30~90 m | 离线演示、内网无外网 | 构建时下载，运行时 Canvas 解 RGB → 高程 |

三条必须写进 UI 的约束：

1. **GLO-90 是 DSM**，城区含建筑树冠，管道路由的"地面高程"会偏高；只能做初设。
2. **EGM2008 ≠ 1985 国家高程基准**，差分米~米级；界面必须让用户选基准，禁止默认混用。
3. 若用户上传的 DEM 是**椭球高**（如 ALOS 12.5 m 产品），必须先做高程异常改正，否则整体偏移十几米以上。

### 7.5 纯前端的新增风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 大 DEM 解析卡主线程 | 几百 MB GeoTIFF 会冻 UI | Web Worker + `geotiff.js` 的 Pool + 按 bbox 只读需要的窗口，不整幅读 |
| DXF stringify 阻塞 | 上百张图批量导出时页面假死 | 分张生成 + Worker + 进度条 + JSZip 流式打包 |
| 内存峰值 | 图形 + DEM + 多图幅同时驻留 | 图幅按需生成、用完释放；大 DEM 只保留窗口切片 |
| 拓扑打断 O(n²) | 上万段线会明显变慢 | 网格/四叉树索引，只测邻近线段；打断放到 Worker |
| CORS | 只能直连带 `*` 的接口 | 沿用 `docs/2026-10-18-api-research-cors-china.md` 的白名单；新接口先验 CORS |

### 7.6 修订后的 PoC（替代 §6）

| # | 验证什么 | 做法 | 通过标准 |
|---|---|---|---|
| P1 | DXF 能不能达标 | 用 `@tarikjabiri/dxf` 2.10 画一张 A3 杆路图：图框块 + 10 根杆（属性块）+ 吊线（LWPolyline 拟合弧垂）+ 杆号/杆距标注 + 图例块 + 工程量表 | AutoCAD/中望/浩辰打开无乱码、比例正确、块可编辑、ATTEXT 能提取杆号 |
| P2 | 本地 DEM 能不能用 | `geotiff.js` 读一份 1:2000 DEM，沿 2 km 路由按 5 m 采样出纵断面 | 与 GIS 软件在同一 DEM、同采样下的断面一致；浏览器不卡 |
| P3 | 90 m 够不够 | 同一路由，Open-Meteo GLO-90 与 P2 实测 DEM 对比 | 量化出"哪些图能用 90 m、哪些必须实测"，形成分级规则写进 UI |

### 7.7 依赖增减建议

- **必加**：`geotiff`（读 DEM；MIT）
- **建议**：`terra-draw` + `terra-draw-leaflet-adapter`（吸附/正交/撤销这些绘制手感，自己写要不少代码）
- **可选**：`ngraph.path` 或 `graphology`（不想手写 Dijkstra 时）
- **不加**：任何 Python 后端、PostGIS、pgRouting、ezdxf、需要服务端的 GIS 组件

### 7.8 绘制层选型（渲染 + 交互）

**两条路线，按"投影是不是硬需求"二选一：新工具首选 OpenLayers；若坚持复用现有 Leaflet，则 Leaflet + Terra Draw。**

| 维度 | Leaflet + Terra Draw | OpenLayers |
|---|---|---|
| 投影 | 内建只有 4326/3857；CGCS2000 高斯要 Proj4Leaflet + 自建瓦片网格 | 任意投影是一等公民：`proj4.defs` + `ol/proj/proj4.register` 即可；地图坐标直接是投影米 |
| 绘制/编辑 | 要引 Terra Draw | 内置 `Draw` / `Modify` / `Select` / `Translate` / `Snap` |
| 吸附 | Terra Draw 内置（store 内） | `Snap` 作用于 source，多层就挂多个 |
| 撤销栈 | Terra Draw 自带 | **没有**，要自建命令栈 |
| 大数据量 | 默认 SVG，>2k 切 canvas | Canvas 默认，`VectorImage` 再降开销，可选 `WebGLVector` |
| 图层 z 序 | `map.createPane()` | `layer.setZIndex()` |
| 体积/学习曲线 | 小、平缓 | 大一档、GIS 概念多 |
| 与现有代码 | `kml_viewer` 已在用 | 需新写或迁移 |

**判据**：施工图的坐标必须和地图上的坐标同源（量出来的长度要能写进图纸），这条把 OpenLayers 推成更合理的选择——OL 里 `view.getProjection()` 直接是 EPSG:4547，`map.getCoordinateFromPixel` 拿到的就是米；Leaflet 内核是 3857 的像素/缩放模型，CGCS2000 高斯要靠 `Proj4Leaflet` + 自建瓦片网格，且"图上量距"和"出图坐标"之间要来回转，容易产生偏差。

如果走 OpenLayers，Terra Draw 建议**不要**：它的价值在"一套 API 适配多个地图库"，只用一家时这个价值为零，反而多一层事件模型和 OL 原生 `Draw/Modify` 打架。撤销栈自己写（要素增删改的命令栈，几十行）。

**坐标系有个必踩的坑**：CGCS2000 高斯 3 度带分"带号"和"不带号"两套——
`EPSG:4526`（CM 114E，带号，false easting 38500000）vs `EPSG:4547`（CM 114E，不带号，false easting 500000）。
选错，X 坐标差 3800 万米。界面必须让用户显式选"中央子午线 + 是否带号"。

| 职责 | 用什么 | 说明 |
|---|---|---|
| 底图 | `L.tileLayer`（天地图影像/矢量 + 地形晕渲） | 与 `kml_viewer` 现有加载方式一致 |
| 业务矢量渲染 | `L.LayerGroup` + `L.polyline` / `L.polygon` / `L.circleMarker` | 已有 `kmlLayerBuilder.ts` 可直接复用 |
| 绘制/编辑 | `terra-draw` + `terra-draw-leaflet-adapter`（MIT，v1.3.0，零依赖） | `new TerraDrawLeafletAdapter({ map, lib: L })`；内置吸附、顶点编辑、撤销/重做 |
| 大量点/标注 | Canvas 渲染（`preferCanvas: true`）或自绘 overlay | DOM marker/tooltip 上千个就卡 |
| 图层叠放 | `map.createPane()` + `zIndex` | Leaflet 的 pane 是唯一稳定的 z 序手段 |

若走 Leaflet 路线，不选其它方案的理由：

- **Leaflet.draw / Leaflet-Geoman**：编辑模型建立在 DOM marker 上，杆位上量后性能差；吸附/正交要再拼 `leaflet-snap`、`leaflet-geometryutil`，拼出来的交互不成体系。
- **mapbox-gl-draw**：绑定 Mapbox/MapLibre，配 Leaflet 要换渲染栈。
- **完全自绘**（像 `room_layout` 那样手写 pointer events）：机房平面是"正交 + 网格吸附"的局部坐标系，这么做是对的；地图是经纬度 + 测地线 + 跨图层吸附 + 撤销栈，自绘成本高一个量级，不值得。

Terra Draw 不负责、必须自研的部分（这些才是业务）：

- 沿杆路按档距**自动布杆**、杆号自动编号；
- **里程桩号**标注与沿线等距标注；
- 跨**不同业务图层**的吸附（内置吸附主要在 store 内，跨层要自定义）；
- 属性表单、程式选择、纤芯分配。

### 7.9 业务图层表（一份注册表同时驱动地图与 DXF）

DXF 的图层**没有 z 序**，只有图元先后顺序；地图有 pane zIndex。要避免两套命名漂移，用同一份图层注册表，出图时按表顺序 emit 图元。

| 顺序 | 中文名 | 几何 | DXF 图层 | 地图 zIndex（OL `setZIndex` / Leaflet pane） |
|---:|---|---|---|---:|
| 1 | 影像底图 | tile | `BASE-IMG` | 100 |
| 2 | 地形晕渲 | tile | `BASE-TOPO` | 110 |
| 3 | 道路/参照 | line | `REF-ROAD` | 200 |
| 4 | 管道段 / 桥架 / 槽道 / 直埋 / 墙钉 | line | `GD-DUCT` / `GD-TRAY` / `GD-CHANNEL` / `GD-DIRECT` / `GD-WALL` | 300 |
| 5 | 杆 / 拉线 | point / line | `JD-POLE` / `JD-STAY` | 310 |
| 6 | 人孔 / 手孔 | point | `GD-MANHOLE` | 320 |
| 7 | 光缆段 | line | `GL-CABLE` | 400 |
| 8 | 接头盒 / 成端 | point | `GL-JOINT` / `GL-ODF` | 410 |
| 9 | 标注 / 里程 / 尺寸 | text / dim | `ANNO-TEXT` / `ANNO-DIM` | 500 |
| 10 | 图框 / 图签 / 图例 | block | `SHEET-FRAME` / `SHEET-TITLE` / `LEGEND` | 900 |

命名继续沿用 `sheetDxf.ts` 的**大写-短横线**风格（`SHEET-FRAME` / `SHEET-TITLE`），不另起一套。

### 7.10 性能分界线

- **≤ 2 000 个矢量要素**：Leaflet 默认 SVG、OL 默认 Canvas 都完全够；
- **2 000 ~ 10 000**：Leaflet 开 `preferCanvas: true`；OL 用 `VectorImage`（只读图层）+ `declutter` 处理标注；
- **> 10 000**：OL 可上 `WebGLVector`；Leaflet 到这就该换了；
- **需要三维**：再评估 Cesium / MapLibre GL，**现在不迁**。

### 7.11 国内底图源（2026-11-20 本机实测）

测法：`curl -H "Origin: https://dlslab.cn"`，看 HTTP 状态 + `Access-Control-Allow-Origin` + `Content-Type`，北京 z12/x3372/y1552 单瓦片。

| 源 | 瓦片地址 | 实测 | 免 key | 坐标系 |
|---|---|---|---|---|
| **高德 矢量** | `https://webrd0{1-4}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}` | **200 / CORS `*` / png 19 KB** | ✅ | GCJ-02 |
| **高德 影像** | `https://webst0{1-4}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}` | **200 / CORS `*` / jpeg 34 KB** | ✅ | GCJ-02 |
| **高德 路网注记** | `https://wprd0{1-4}.is.autonavi.com/appmaptile?x={x}&y={y}&z={z}&lang=zh_cn&size=1&scl=1&style=8` | **200 / CORS `*` / png 64 KB** | ✅ | GCJ-02 |
| **Esri World Imagery** | `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}` | **200 / CORS `*` / jpeg 21 KB** | ✅ | WGS84 |
| 腾讯 影像 | `https://p{0-3}.map.gtimg.com/sateTiles/{z}/{sx}/{sy}/{x}_{y1}.jpg` | 200 / CORS `*`，但 5.1 s 且网格特殊 | ✅ | GCJ-02 |
| 腾讯 矢量 | `https://rt{0-3}.map.gtimg.com/realtimerender?...&y={-y}` | **400 / 返回 169 B 非图片** | ✅ | — |
| 天地图 影像 `_c` | `https://t0.tianditu.gov.cn/img_c/wmts?...&tk=KEY` | 无 tk → **418** | ❌ 需免费 tk | CGCS2000 |
| GeoQ 智图 | `https://map.geoq.cn/ArcGIS/rest/services/ChinaOnlineCommunity/MapServer/tile/{z}/{y}/{x}` | **连接失败（21 s 超时）** | — | — |
| OSM | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | **连接失败（21 s 超时）** | — | — |

**结论：免 key 且现在就能用的只有高德（矢量/影像/注记）和 Esri World Imagery。GeoQ 已挂、OSM 不可达、腾讯矢量不可用。**

#### 推荐组合

1. **作业底图：天地图 `_c`（CGCS2000，免费 tk）** —— 坐标最正、国内最快、影像权威。tk 申请时应用类型选「浏览器端」并配域名白名单；`_c` 是 CGCS2000 经纬度，`_w` 是球面墨卡托。
2. **免 key 兜底：高德** —— 快、稳、样式全；但 **GCJ-02**。
3. **影像补充：Esri World Imagery** —— 无 key、无偏移，天地图没高分辨率的地方用它。

#### GCJ-02 怎么处理（这是本节的重点）

高德/腾讯的瓦片是 GCJ-02 加密坐标，偏移量级几十米到几百米。**施工图绝对不能在这上面量距或取点。**

- 业务数据**只存 CGCS2000/WGS84**，GCJ-02 只存在于"显示"这一层。
- 不要试图给瓦片做反向 warp（逐瓦片重投影成本高、接缝错位），也不要把纠偏后的坐标存回数据库。
- 可行做法：**低缩放用高德"找地方"，进入作业级别（z ≥ 16）自动切天地图 `_c` / Esri 影像**；若必须同屏叠高德，则用 `gcoord` 把**显示图层**转 GCJ 对齐，并在界面明示"参考底图，量算以坐标为准"。
- 服务条款：高德 `appmaptile`、腾讯 `gtimg` 这些端点不是公开授权 API，内部工具/演示可用，对外交付建议天地图或自采影像。

#### OpenLayers 配置要点

- `view.projection` 用 **EPSG:4547**（或项目所在带的对应码），平面距离在 3° 带内误差 ~1/10000，量距可直接写进图纸。
- 底图源（4326 或 3857）与 view 投影不一致时，OL 会自动重投影，结果正确但有 CPU 开销、高缩放下略糊；能接受，不建议为此把 view 退回 3857。
- 高德用 `ol.source.XYZ`，URL 里的 `{1-4}` 由 OL 展开成子域；腾讯影像因为是 `{sx}/{sy}/{y1}` 自定义网格，要用 `tileUrlFunction` 或自定义 `TileGrid`，不值得为它折腾。

### 7.12 为什么"把 GCJ-02 转一下"解决不了底图偏移

坐标转换本身确实是一行 `gcoord` 的事。问题不在转换函数，而在**你转的是哪一层**：

| 转什么 | 难度 | 结果 |
|---|---|---|
| 转业务数据（WGS84 → GCJ-02） | 一行 `gcoord` | 视觉完美对齐，但整条链路进入 GCJ 空间：拾取到的点、量出的距、写进 DXF 的坐标全是偏移值 |
| 转瓦片像素（GCJ-02 → WGS84 warp） | 难 | 偏移是非线性逐像素的，一块瓦片要网格重采样（如 8×8 控制点）；糊、接缝、每屏几百块瓦片的 CPU 开销；缓存/改写瓦片的条款风险更大 |
| 只平移瓦片网格原点 | 中 | Cesium 生态里 AMap 的做法：把墨卡托瓦片网格按参考点的偏移整体刚性平移。城市尺度近似可用，几十公里外开始偏 |

关键事实：

1. **GCJ-02 不是投影**，是一层加密偏移。`proj4` 里没有定义，`proj.defs` 写不出来。
2. OL 可以用 `addCoordinateTransforms` 给一个"GCJ02 投影"挂上 gcoord 的正反算——**但这不会让高德瓦片变正**。瓦片是按 3857 网格切的、内容本身是偏移的；把 view 改成"GCJ02 投影"只是让 OL 认为你的坐标已经是 GCJ，瓦片内容一个像素都没动。
3. 偏移量随位置变化，**绝对位置错几十到几百米**。局部长度受影响很小，所以"图上量着挺合理"，这正是它危险的地方。
4. 施工图要交付 CGCS2000 成果。GCJ-02 是互联网地图的偏移层，不是测绘基准，**不能作为成果坐标放样**。
5. 最现实的坑是"漏转一层"：导入的 SHP、手输坐标、RTK 点、DXF 底图，只要有一处没转，图上就是几百米的错位，而且看起来毫无异常。

**结论**：原型/选线阶段用 `gcoord` 偷懒完全可行；一旦要出施工图，底图必须换成坐标正确的源（天地图 `_c` / Esri World Imagery）。写一套瓦片 warp 的工作量，比申请一个免费天地图 tk 大一个量级。

### 7.13 绘制 / 追踪 / 吸附：现成的与要自己写的

#### 原生就有的

| 能力 | 组件 | 关键点 |
|---|---|---|
| 点 / 线 / 面绘制 | `ol/interaction/Draw` | `type: 'Point' \| 'LineString' \| 'Polygon' \| 'Circle'`；矩形、正多边形用 `geometryFunction` |
| 顶点编辑 | `ol/interaction/Modify` | 拖顶点、`insertVertexCondition` 控制插点 |
| 选择 / 平移 | `Select` + `Translate` | |
| **沿边追踪** | `Draw` 的 `trace` + `traceSource`（OL 7.1+） | 点第一下边开始追踪，点第二下边结束；不传 `traceSource` 则追自己的 source |
| **吸附** | `ol/interaction/Snap` | `vertex` / `edge`、`pixelTolerance`（默认 10 px）、`source` 或 `features` |
| 沿线文字 | `ol/style/Text` 的 `placement: 'line'` | 光缆程式、道路名沿曲线排 |
| 测距 / 测面 | `ol/sphere` | 但 4547 投影下用平面距离更准，见 §7.11 |

**两个必踩的坑**：

1. **`Snap` 必须最后 add**。它靠改写 `mapBrowserEvent.coordinate` 生效，后加的交互先拿到 `pointermove`，才有机会改坐标。写在 `Draw`/`Modify` 之前等于没加。
2. `Draw` 自己的 `snapTolerance`（默认 12 px）是"点回起点/结束绘制"的吸附，和 `Snap` 交互不是一回事，别混。

#### ol-ext 补的

- **`ol.interaction.SnapGuides`**：极轴/参考线吸附（仿 CAD 的正交追踪），`pixelTolerance` 10 px，可 `setDrawInteraction` / `setModifyInteraction` 联动，`addOrthoGuide` 加正交引导线。
- `ol.interaction.Transform`：旋转/缩放（拉线角度、机柜朝向这类）。
- `ol.interaction.Split` / `Delete`：线要素打断、批量删。

#### OL 没有、必须自己写的

| 需求 | 为什么没有 | 做法 |
|---|---|---|
| 中点 / 垂足 / 交点 / 延长线吸附 | `Snap` 只认顶点和边 | 把中点、交点预先算好放进一个隐藏 `VectorSource`，再挂一个 `Snap` 上去（虚拟吸附点） |
| 任意角度约束（30°/45°/90°） | SnapGuides 只有正交 | 自定义 `Draw.condition` + 实时改 sketch 坐标 |
| 按档距自动布杆 | 不是绘制问题 | 画完线后 `geometry.getCoordinateAt(f)` 等距取点 |
| 里程桩号 | 同上 | 累计距离 + `Text` 标注 |
| 跨图层寻径生成光缆 | 是图算法不是交互 | 见 §7.2 |
| 撤销 / 重做 | OL 无命令栈 | 自建（add/remove/modify 三类命令） |
| 吸附指示（小方块 + 提示） | 无内置 UI | 监听 `Snap` 的 `snap` 事件，用 `Overlay` 画 |

#### 一个能落地的交互配方

- **画杆路**：`Draw{type:'LineString', trace:true, traceSource:既有杆路源}` + `Snap{source:既有杆路源}` —— 既能沿既有杆路续画，又能保证端点落在既有杆上。
- **拓扑在画的时候保证**：`drawend` 里检查首尾端点与其他线端点的距离（容差 1 cm），不重合就提示。比事后跑 O(n²) noding 便宜得多。
- **布杆是后处理**：线画完 → 按档距插点 → 生成 `JD-POLE` 要素 → 自动编号。
- **吸附分层**：杆路一个 `Snap`、管道一个 `Snap`，各自带 `filter`，避免"想吸杆却吸到光缆"。

### 7.14 工程文件：zod 校验 + JSON 导入导出，DXF 只出不进

#### 7.14.1 边界先定死

| 内容 | 进 JSON | 说明 |
|---|:--:|---|
| 项目元信息 / 坐标系 / 图层注册表 | ✅ | 图层表见 §7.9 |
| 设施要素（杆、拉线、管道、桥架、槽道、直埋、墙钉、井） | ✅ | 几何 + 属性 |
| 光缆（段、接头、成端、纤芯、预留） | ✅ | |
| 出图设置（图幅、比例、分幅规则、图框模板 id） | ✅ | 模板本体仍在 `sheet_template` |
| DEM 采样结果（每桩号的高程 + 来源级别） | ✅ | 只存结果与来源，见 §7.4 |
| DEM 原始栅格 / 底图瓦片 | ❌ | 只存引用（文件名 + sha256）或重采样后的点集 |
| **DXF** | ❌ **只导出** | 见 7.14.7 |

理由：DXF 不带坐标系声明、不带拓扑、不带业务属性，图层只靠名字约定——往返一次必然丢东西。JSON 是唯一真源。

#### 7.14.2 顶层结构

```jsonc
{
  "format": "dls.optical-route",
  "version": "1.0.0",
  "meta":   { "id": "", "name": "", "createdAt": "", "updatedAt": "", "appVersion": "", "remark": "" },
  "crs":    { "epsg": 4547, "centralMeridian": 114, "zonePrefixed": false, "verticalDatum": "1985" },
  "layers": [ /* 图层注册表：id、DXF 名、顺序、可见、样式 */ ],
  "features": [ /* 设施要素 */ ],
  "cables":   [ /* 光缆 */ ],
  "sheets":   { /* 出图设置与分幅结果 */ },
  "dem":      { "mode": "none|geotiff|open-meteo", "ref": null, "samples": [ /* 桩号/高程 */ ] }
}
```

#### 7.14.3 几何与 ID 约定

- 坐标一律**项目 CRS（米）**，`[x, y]`，**不带 z**。
- 高程单独字段（`groundZ` / `poleZ` / `depth`），因为"这个高程是哪来的、精度多少"必须可追溯（L0/L1 分级，见 §7.4）。
- 线用 `LineString`（首尾不闭环），面用 `Polygon`（环首尾重复）。
- 每个要素必须有稳定 `id`（nanoid/uuid）。**禁止拿杆号当主键**——杆号会改、会重、会断号。

#### 7.14.4 zod 分层

| 层 | 内容 | 要点 |
|---|---|---|
| 原子 | `coord`、`id`、`LayerId` | `LayerId` 用 `z.enum`，不要 `z.string()` 后期 if |
| 要素 | `z.discriminatedUnion('kind', [...])` | `kind` = pole / stay / duct / tray / channel / direct / wall / manhole / closure / odf |
| 光缆 | `cableSchema`、`fiberSchema` | 光缆引 `segmentIds`，纤芯引 `cableId` |
| 顶层 | `projectSchema` | `format` 用 `z.literal`，`version` 用正则 |

写法要点：

- `.strict()` 拒绝未知字段，但**放行 `x-` 前缀扩展键**（`catchall` 里判断），避免小版本加字段就把旧文件判死。
- 数值一律 `.finite()`（挡 `NaN` / `Infinity`），再加业务范围：杆距 1~200 m、埋深 0~5 m、纤芯数 1~288。
- 枚举、单位、量纲写进 schema，别留给运行时 if。

#### 7.14.5 校验跑两遍

1. **形状**：`safeParse`，一次收齐 `issues`，映射成"第 3 条光缆的 fiberCount 不是整数"这种可读消息（不要只报第一条）。
2. **引用**：zod 管不了跨表关系，第二遍查
   - `cable.segmentIds ⊂ features.id`
   - `closure.cableIds ⊂ cables.id`
   - 杆的挂缆列表与光缆的杆引用互为反向
   - 孤儿引用 → 报错并列 id；环（光缆经接头回自身）→ 警告

#### 7.14.6 版本与迁移

- `version` 走 semver；**major 不同直接拒绝**，提示"该文件由更新版本创建"。
- minor/patch 走 `migrations: Record<string, (raw: unknown) => unknown>` 链式升级到当前版本，再 `parse`。
- 迁移只做**结构变换**，不做业务修正；业务修正交给导入后的"修复向导"。
- 每个迁移配一个 fixture：`v1 fixture → 当前版本 → parse 通过`。

#### 7.14.7 导入 / 导出流程

**导出**

1. `projectSchema.parse(obj)` 自校验——不合法就不产出文件。
2. 坐标 round 到 3 位小数（毫米级），去掉浮点噪声。
3. `JSON.stringify(obj, null, 2)`（2 空格，工程文件常进 git，要能 diff）。
4. 文件名 `<项目名>-<yyyyMMdd-HHmm>.json`。

**导入**

1. 大小上限（如 20 MB）。
2. `JSON.parse` 包 try/catch。
3. `format` 必须匹配；`version` 决定迁移链。
4. 迁移 → `safeParse` → 引用校验。
5. 失败处理：**结构错误整体拒绝**（给出行号级别的 issues）；**引用错误可修复**（列孤儿清单，一键删除或重挂）。

#### 7.14.8 DXF 只出不进

- 管线单向：`project` → `dxf`，没有反方向。
- 代码里**不出现** `parseDxf` / `importDxf` / `dxfToProject` 这类命名，避免后人顺手加。
- 以后若要"改图回灌"，走 JSON 往返，不走 DXF。
- 导出前同样先 `parse`，保证出图数据合法。
- 技术上想读 DXF 也不是不行（`@tarikjabiri/dxf` 有解析器、ezdxf 也能读），但读回来的是"没有语义的线和字"，价值远小于成本。

#### 7.14.9 与仓库现状的衔接

- 仓库已有 `ajv`（`Ajv2020`），只用在 `sheet_template` 的 JSON Schema 导出校验；新工具上 zod，**两套短期并存，边界写清**。
- 想统一的话：zod v4 有 `z.toJSONSchema()`，那时再把 `sheet_template` 切过来。
- `room_layout/model/doc.ts` 的 `normalizeDoc` / `normalizeFloor` / `normalizeRing` 是手写归一化、无版本字段——正是 zod 要取代的形态，可当迁移样板。

#### 7.14.10 测试清单

- 每个 schema：最小合法 / 缺字段 / 多字段 / 错类型 / `NaN` / 越界各一例。
- 往返：`export → import → deepEqual`。
- 迁移：旧 fixture 能升到当前版本。
- 引用：孤儿、悬空、环各一例。

## 8. 「契图」可借鉴清单

> 源：`F:\PPT\契图`（Python + shapely + networkx + ezdxf，212 个测试全过）。
> 定性：**领域模型和算法已经想清楚了，缺的正好是浏览器这层壳**——和本工具互补，不是重复。

### 8.1 直接搬（按价值排序）

| # | 借鉴物 | 位置 | 搬过来做什么 |
|---:|---|---|---|
| 1 | **`CableSegment`：光缆按基础设施变化切段** | `domain/model/cable_segment.py` | 每段带 `infra_ref`（挂哪条设施）、`infra_type`、`station`（里程）。**最值钱的设计**：光缆不是一个 LineString，是一串段 |
| 2 | **`SegmentBasis` 四种分段依据** | `domain/types.py` | `INFRA_CHANGE`（设施类型变）/ `GEOM_BREAK`（方向突变）/ `MANUAL`（手插）/ `STATION`（等里程） |
| 3 | **`RouteMethod` 四策略 + 权重** | `services/routing.py` | `SHORTEST`=length；`LEAST_OCCUPIED`=length×(1+占用率×10)；`LEAST_CONSTRUCTION`=已有×0.5、光缆边=∞；`MANUAL` |
| 4 | **Cable First / Infra First 双向** | `services/infra_gen.py`、ARCH §6 | "标起终点生成光缆"= Infra First；另留 Cable First（先画光缆线，再自动匹配或新建设施） |
| 5 | **Command 模式 undo/redo** | ARCH §7 | 正好补 OL 没有的撤销栈；`description` 用于 UI 显示"创建光缆 GYTA-24B1" |
| 6 | **图层映射表** | `infrastructure/cad/layer_mapping.py` | 10 种设施 + 5 种节点 → 中文图层名 + ACI 色 + 线型（杆路黄虚线、直埋红虚线、水底蓝双点划线） |
| 7 | **DXF 出图结构** | `infrastructure/cad/ezdxf_exporter.py` | 节点块（人井=方框+对角线、电杆=圆）、LWPolyline 走线、标注独立图层、光缆段标 `infra_type.label` |
| 8 | **枚举全集** | `domain/types.py` | 除你列的六类，还补 `SHAFT`（竖井）、`UNDERWATER`、`SUBMARINE`、`VIRTUAL`（计算用虚拟点） |
| 9 | **里程 `Station` 值对象** | `domain/model/specs.py` | 光缆里程的加减/比较/格式化，出图和杆号都靠它 |

### 8.2 不要搬

- DDD 四层 + 端口/适配器 + CLI —— 一个人的 demo 用不上，只会拖慢。
- GeoJSON 目录存储 —— 你要的是单文件 JSON + zod（§7.14）。
- shapely / networkx 依赖 —— 前端用 Turf + 自写 Dijkstra + rbush。
- 它的 CRS 策略（文档里还标着"待定"）—— 已定 4547（§7.11）。

### 8.3 它代码里已有的坑，别一起搬

| 坑 | 表现 | 前端怎么办 |
|---|---|---|
| 全表扫描 | `_find_matching_infra`、`_ensure_node_at_point` 都是 O(段数×设施数) | 上 rbush 空间索引，2000 杆以上否则必卡 |
| 粗匹配 | `buffer(5m) + distance + overlap_ratio>0.5`，设施未打断时也不准 | 匹配前先 noding，或用"距离 + 方向 + 端点邻近"三条件 |
| 系数拍脑袋 | 0.5 / 10.0 无来源 | 按实际造价与占用策略重定，写进配置而不是硬编码 |
| 静默占位 | `_nodes_to_edges` 找不到边插 `UNK` | 前端直接抛错，静默占位会污染数据 |
| 无预留 | 分段长度不含接头预留/盘留/自然弯曲 | 工程量要单独加，否则光缆长度偏短 |

### 8.4 它的"待定问题"已被今天的决定回答

| 它的待定项 | 结论 |
|---|---|
| CRS 策略（单 CRS / 多 CRS） | 一个工程一个 CRS（EPSG:4547 或所在带），见 §7.11 |
| 分段粒度 | `INFRA_CHANGE` 自动 + `MANUAL` 允许插点 |
| 是否需要 DXF 导入 | 不需要，DXF 只导出，见 §7.14.8 |
| 性能目标 | demo 阶段不管；序列化与出图留 Worker 口子 |

### 8.5 最短落地路径

把 `DATA-MODEL.md` 第 1~4 节（标识符 / 枚举 / 值对象 / 实体）**1:1 翻成 zod schema**，`serializers.py` 的 GeoJSON 字段名直接沿用，`tests/infrastructure/persistence/test_serializers.py` 的往返用例翻成 vitest fixture。这一步做完，数据层就立住了，剩下的都是交互和出图。

## 9. 实施缺口清单（research → 能开工）

### 9.0 规模假设修正

10 万要素不可能达到，目标定 **5k~20k 要素**。因此以下可以先不做：

- Worker 里做序列化、`CompressionStream` gzip
- `VectorImage` / `WebGLVector` 图层
- 分幅性能优化、空间索引（几千要素数组遍历也够，但**接口留好**，别写死成 O(n²) 的双重循环）

### 9.1 阻塞项（不定就写不了第一行代码）

| # | 缺什么 | 为什么阻塞 | 建议默认值 |
|---:|---|---|---|
| 1 | 项目坐标带 / 中央子午线 | 所有坐标与 DXF 都依赖 | EPSG:4547（CM 114E 不带号），UI 可改 |
| 2 | 一张图覆盖多少米、怎么分幅 | 出图入口 | 1:500、A3、按里程每 200 m 一幅 |
| 3 | MVP 出哪几张图 | 决定 DXF 生成器复杂度 | 只做「路由平面图 + 杆路图」，断面后置 |
| 4 | 光缆分段触发条件 | 决定 `CableSegment` 生成 | 设施类型变 / 方向突变 >15° / 手动 / 每 50 m |
| 5 | **钢绞线是不是独立实体** | 影响图层、弧垂、出图 | 作为杆路的属性（吊线规格），不独立建层 |

### 9.2 出图缺口（最大的一块）

| # | 缺什么 | 现状 |
|---:|---|---|
| 1 | **块库**：杆、井、接头盒、拉线、引上、光交、标石、井盖…… | **零**。至少要 12 个块，这是施工图的灵魂 |
| 2 | 图签字段 | 未定：工程名 / 图名 / 图号 / 比例 / 设计 / 审核 / 日期 / 版次 |
| 3 | 图例表 | 未定：按 YD/T 5015 挑，至少 15 项 |
| 4 | 标注规则 | 未定：杆号在杆旁 0.5 m、杆距在档中、光缆程式在线上、里程桩每 50 m |
| 5 | 线型 pattern | 有初值（契图给了 DASHED/DASHDOT/DASHDOT2），未校核 |
| 6 | 字高分级 | 未定：2.5 注释 / 3 标注 / 3.5 图名 / 5 图签 |
| 7 | 工程量表形式 | 未定：TEXT 排版（简单可靠）vs TABLE 实体（可编辑但兼容差）→ 建议 TEXT |
| 8 | 多图框输出方式 | 未定：一个 DXF 多图框并排（现有 `sheetToDxfMulti`）还是每图一文件 → demo 用并排 |

### 9.3 计算缺口（要查规范，不能拍）

| # | 缺什么 | 出处 |
|---:|---|---|
| 1 | 吊线弧垂参数：钢绞线规格、气象区（冰厚/风速/温度）、安全系数、临界杆距、垂度 | 设计规范 + 设计手册 |
| 2 | 光缆长度：自然弯曲系数、接头预留、盘留、引上预留 | 规范/定额 |
| 3 | 净距校验表：杆路与道路/电力/建筑的水平净距、架设高度、交越垂直净距 | GB 51158-2015 表 6.4.8-1~3 |

### 9.4 交互缺口

1. 工具栏与状态机：选点 / 画线 / 布杆 / 画管 / 标注 / 删除，各自的进入-退出-取消。
2. 布杆规则：定档距 50 m；转角、跨越处手动加点；杆号 = 前缀 + 序号（可手改）。
3. 吸附优先级：端点 > 杆 > 管线边 > 网格。
4. 撤销粒度：一次拖拽 = 一条命令。

### 9.5 建议顺序与验收标准

| 阶段 | 做什么 | 验收 |
|---|---|---|
| **M0 数据层** | zod schema + 空工程 + JSON 往返 | 往返 `deepEqual`；旧 fixture 能迁移 |
| **M1 地图与画线** | OL + 底图 + Draw/Snap + 图层 | 画一条 10 杆杆路，端点吸附，撤销可用 |
| **M2 光缆生成** | 分段 + 寻径 + 属性 | 选两根杆，生成光缆，段数/长度正确 |
| **M3 出图** | 块库 + 一张 A3 图 | CAD 打开无乱码、比例对、要素齐 |
| **M4 高程/断面**（后置） | DEM 采样 + 纵断面 | 与 GIS 软件同数据出图一致 |

### 9.6 最重要的一件事

**找一张真实的通信光缆施工图**（哪怕是别人做的），把图上的每个元素列成清单，作为 M3 的验收标准。

本文档里所有"施工图长什么样"都是从规范条文和二手资料推断的，那张纸才是真值。块库、标注规则、图签字段、图例——全部以它为准，不要以本文档为准。

## 10. 参考

- FiberQ（QGIS 插件）：https://plugins.qgis.org/plugins/fiberq/ ・ https://github.com/vukovicvl/fiberq ・ https://nlnet.nl/project/FiberQ/
- nVisual FiberMap：https://www.nvisual.com/pages/tool.html
- Kuwaiba：https://kuwaiba.org/faq/ ・ https://www.neotropic.co/kuwaiba-en.html
- QCT GIS2DXF：https://plugins.qgis.org/plugins/QCT_GIS2DXF/
- DPCAD（通信人家园）：https://www.txrjy.com/forum.php?mod=viewthread&tid=1442466
- DXcad：https://www.bilibili.com/video/BV1xjyZYWE3s/
- 春晨 CAD 通信管线插件：https://www.bilibili.com/video/BV1CvcUeTEwD/
- Terra Draw：https://github.com/JamesLMilner/terra-draw ・ https://terradraw.io
- @tarikjabiri/dxf：https://www.npmjs.com/package/@tarikjabiri/dxf
- ezdxf：https://ezdxf.mozman.at/docs/
- pgRouting：https://osgeo.cn/osgeo-live/overview/pgrouting_overview.html
- OpenLine：https://pypi.org/project/openline/
- OTLS Models：https://github.com/OverheadTransmissionLineSoftware/Models
- Cesium 剖面：https://github.com/jiawanlong/Cesium-Examples
- Open Fibre Data Standard：https://github.com/Open-Telecoms-Data/open-fibre-data-standard
- YD/T 5015-2015：https://std.samr.gov.cn/hb/search/stdHBDetailed?id=8B1827F252D9BB19E05397BE0A0AB44A
- GB 51158-2015：http://ebook.chinabuilding.com.cn/zbooklib/book/detail/show?SiteID=1&bookID=60273
- DEM 数据源：https://www.gscloud.cn/sources/index?pid=302&rootid=1 ・ https://cloudcenter.tianditu.gov.cn/dataSource
- Open-Meteo Elevation API（GLO-90，100 点/请求）：https://open-meteo.com/en/docs/elevation-api
- geotiff.js（浏览器内读 GeoTIFF，MIT）：https://geotiffjs.github.io/geotiff.js/
- 天地图服务与 tk 申请：http://lbs.tianditu.gov.cn/server/MapService.html
- 高德瓦片参数整理：https://segmentfault.com/a/1190000045693404
- 专利 CN114422885A（pgRouting 光缆路由搜索）：https://patents.google.com/patent/CN114422885A/zh
- 专利 CN104008252B（管线平断面图自动生成）：https://patents.google.com/patent/CN104008252B/zh
