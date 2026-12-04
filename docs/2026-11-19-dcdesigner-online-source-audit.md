# 2026-11-19 · DC Designer 在线版源码复核：新发现 9 项，推翻/修正 8 项

> 触发：直接扒 <https://www.nvisual.com/dcdesigner/>（在线版，即官方"打开 DC Designer"的入口）。
> 结果：**拿到完整前端源码 —— 73 个 ES 模块、2,060,678 字节**（含 three.js）。此前所有结论都建立在厂商 CSDN/搜狐软文上（"设计意图可信、实现程度存疑"），现在升级为**一手源码**。
> 本文只做复核，不改我们自己的代码。配套文档：[工具 28 对标调研](2026-11-19-tool28-dcdesigner-interaction-benchmark.md)。

---

## 0. 一句话

**软文没撒谎，但过期了，而且漏了两条业务线。** 参数级细节（150ms / 8px / 100mm / 8192px / 4 步向导）逐条命中；但对象库多了**液冷管路**和**配电箱**，校核规则 21 条、DXF 图层 21 个、agent 指令 24 条（软文分别写 20 / 17 / 22）。最重要的是：**我之前"他们有空间迟滞"的判断是错的——他们没有迟滞，他们有逐轴分解**。这条错判直接改变了我们的补齐方案。

---

## 1. 复核方法（可复现）

```bash
# 1) 页面壳（SPA 骨架，直接可读）
curl -s https://www.nvisual.com/dcdesigner/ > dcd.html
# → script: js/main.js, js/agent.js, js/license.js；link: css/style.css, css/sidebar.css

# 2) 从 main.js 递归爬 import 图（Node 18+ 内置 fetch，无需依赖）
#    闭包结果：73 个模块 / 2.06 MB
```

| 证据等级 | 对象 | 说明 |
|---|---|---|
| **A（一手源码）** | 本篇全部结论 | 可直接 grep 常量、读算法、看注释 |
| B（厂商自述） | 前一篇对标报告 | CSDN/搜狐 10 篇，参数基本正确但版本过期 |
| C（官网营销） | 四步工作流、能力矩阵 | 与源码无冲突 |

**本地留证**：抓下来的 73 个模块在 `.tmp/dcd/`（文件名 `js__tools.js` 这种，`__` = 目录分隔），可直接 grep 复核本文任何一条引用。

**注**：在线版是 `dev`（明文）构建；`license.js` 注释说明另有 `secure`（资源加密）与 `licensed`（离线许可证）两种发布形态。源码里未见 `docs/加密与授权方案.md`，说明**仓库未公开**，我们拿到的是编译前的源码目录（连注释一起发布）。

---

## 2. 他们的真实模块地图（我们之前完全不知道的部分用 ★ 标）

| 领域 | 模块 | 体积 |
|---|---|---|
| 交互核心 | `tools.js`（54KB，命中测试/拖动/对齐吸附/通道手柄/直接距离输入/微调/格式刷/键位）· `main.js` · `ctxmenu.js` · `tooltip.js` · `panels.js` · `sidebar.js` | ~120KB |
| 几何 | `geo.js`（21KB：objOutline / pairClearance / wallClearances / rectOverlap / dist2seg）· `collision.js`（推挤）· `align.js`（六向对齐） | ~43KB |
| 布局自动化 | `wizard.js` · `naming.js` · `rowops.js` · `aislelink.js` · `cabinetcolor.js` | ~43KB |
| 校核 | `checks.js`（32KB，21 规则）· `checks-panel.js` · **★`livecheck.js`** | ~46KB |
| 渲染/导出 | `render.js`（65KB）· `dxf.js` · `csv.js` · `exportmenu.js` · `nvsubmit.js` + `nvsubmit_core.js` | ~150KB |
| **★液冷** | **`pipe-geometry.js` `pipe-tools.js` `pipe-props.js` `pipe-render.js` `pipe-checks.js` `pipe-export.js` `i18n/pipe.js`** | ~50KB |
| **★配电箱** | **`distribution-box.js`**（+ `3d/distribution-box3d.js`） | ~5KB |
| 3D | `3d/viewer3d.js` `builders3d.js`（34KB）`materials3d.js` `labels3d.js` `isolate3d.js` `merge3d.js` `pick3d.js` `orbit3d.js` `export3d.js` `renderer3d.js` `edges3d.js` `sweep3d.js` `pipes3d.js` **★`route-joints3d.js` `joint-controls3d.js` `tray-joints3d.js`** | ~180KB |
| AI | `ai/ai-panel.js`（32KB）`ai-orchestrator.js` `ai-rules.js` `ai-provider.js` `ai-attach.js` | ~76KB |
| 状态/持久化 | `state.js`（undo / lastProps / sanitize / draft）· `uistate.js` · `license.js` · `update.js` · `api-base.js` | ~29KB |
| 外部 | `lib/three/three.webgpu.min.js`（668KB）+ `three.core.min.js`（385KB） | 1.05MB |

**观察**：真正的"手感"代码集中在 `tools.js` + `geo.js` + `collision.js` + `align.js` + `aislelink.js`（约 110KB，占应用逻辑六分之一）。这也说明**手感是独立的一层**，不是散落在业务代码里。

---

## 3. 新发现（软文与官网都没写，或我们上次漏了）

### 3.1 ★ 液冷管路：一整条业务线，8 个模块 + 3D 接头

- `pipe-geometry.js` 第一行就是唯一数据契约：**"液冷直管唯一数据契约与几何（mm，Z = 完成地面中心标高）"**。
- 默认参数：`nominalSize: 'DN50'`、`outsideDiameter: 60.3`、`wallThickness: 2`、`insulationThickness: 0`、`material: 'stainless-steel-304'`。
- 管路分**供水/回水**两类，DXF 里是独立图层 `IDC-PIPE-SUPPLY` / `IDC-PIPE-RETURN`。
- 有独立校核规则 `pipes`（进 21 条规则集），`pipe-checks.js` 自称"**液冷风险自检：保守外包，不是规范符合性、水力或连通性结论**"——口径纪律和他们其它模块一致。
- 3D 里 `pipes3d.js` + `sweep3d.js`（扫掠成型）+ `route-joints3d.js`（**管路接头**）+ `joint-controls3d.js` + 页面控件 `#btn-joints3d` / `#joints3d-panel` / `joints3d-enabled` / `joints3d-stats`（接头统计）与"**平滑接头**"开关。
- 绘制交互与墙/桥架共享同一套：`I` 键切换、链式逐段、Shift 正交、**键盘直接输长度**、`Tab` 在同位重叠管路间循环。

**对我们的含义**：机房正在液冷化，他们的第 3 步"记桥架"已经变成"记桥架 + 记液冷管"。我们 roadmap 的第 5 步（走线架）完全没给液冷留位置，第 6 步也没有。这不是"手感"问题，是**对象库缺一整类**。

### 3.2 ★ 配电箱是个独立对象（不是"电源家族的一个变体"）

`distribution-box.js` 独立 4KB + `3d/distribution-box3d.js` + 快捷键 `P` + DXF 图层 `IDC-DBOX`。说明他们的电源侧至少有：**配电箱 / 列头柜（PDU）/ UPS / 蓄电池**四类各自建模。

### 3.3 ★ 框架梁（beam）：端点附着柱子，柱动梁跟随

- `beam` 有 `col1` / `col2` 两个柱引用；梁端点求解"落在柱上→柱心并记柱引用；否则 100mm 网格自由点"。
- **柱移动或被推挤时梁端自动跟随**；拖动柱组时梁保持附着，单拖梁时端点固化并脱离（`col1=col2=null`）。
- DXF 里 `IDC-BEAM` 画双线 + 中线点划，标注编号截面；梁顶标高默认取两附着柱较高者。

### 3.4 ★ 实时检查 `livecheck.js`：900ms 防抖 + 徽章 + 增量提示

这是"事后报错"和"实时报错"之间的第三种设计，我们上次只看到"落定后复跑"这一句软文：

| 设计点 | 实现 |
|---|---|
| 触发 | 挂在 `markDirty` 的 `onDirty` 钩子，**防抖 900ms**（不是轮询、不占空转） |
| 规则子集 | **只跑 `overlap` / `outRoom` 两条 error 级**；其余（净距/电力/消防/承重）仍由面板手动跑——理由是"纯几何、误报少、避免常态告警造成**告警疲劳**" |
| 表现 | 问题对象**红框**（`drawLiveIssues`，导出 PNG/DXF 时自动抑制）+ 顶栏自检按钮**计数徽章**（>99 显示 99+） |
| 提示策略 | 与上一轮结果按 `rule + 对象 id 排序` 做**指纹 diff**：只有"新增问题"和"全部解决"才弹 toast，数量变化但无新增则静默 |
| 尊重用户 | 面板里被关掉的规则，实时检查同样跳过 |

### 3.5 ★ 六向对齐 `align.js`（整批一步撤销）

`left / hcenter / right / bottom / vcenter / top`，基准 = **选区联合包围盒**；**对齐组自身当互斥锚点**，把重叠的未选中邻居推开；组内互叠只提示残留。对齐后 `runtime.nudgeSig = null`，保证紧接着按方向键不会并进对齐那一步撤销。

### 3.6 ★ 机柜"规格键"：`G` = 600、`B` = 800，且同步成后续默认

`case 'g': notePropEdit('cabinet','w',600); setTool('cabinet')` —— 按键不只切工具，**顺手把规格写进"上次设置"注册表**，下一台就跟着变。这类"按键即参数"的设计比工具栏下拉快一档。

### 3.7 ★ Esc 取消拖动 = 回滚到拖动前

`runtime.drag` 开始时压的撤销快照就是"拖动前状态"，Esc 直接 `revertLastUndo()` 并 `markDirty({dirty:false})`——**被推开的邻居、Ctrl 拖出的副本一并消失**，且不额外标脏。

### 3.8 ★ 授权分层：`features` 位 + 水印进落款

`license.js` 三种发布形态：`dev`（明文）/ `secure`（资源加密）/ `licensed`（加密 + 离线许可）。功能位 `3d / ai / dxf / csv / png / check` 未授权则隐藏按钮；三项导出全关时整组隐藏。**水印写进导出落款用于溯源**（`window.IDC2D_LICENSE`）。这解释了我上次"未见落款机制"的疑问——落款有，只是与授权绑定。

### 3.9 其它零碎

- `#props-grip`：属性面板宽度可拖拽，宽度存 `idc2d_props_w_v1`。
- `#sidebar-tabs`：右栏分 tab（属性 / AI），不是同屏堆叠。
- `update.js`：启动查版本。
- `tooltip.js`：统一提示层。
- 坐标状态栏按 **m** 显示（`X 0.00 m`），内部建模全 mm——界面口径与数据口径刻意分离。
- 4 语言：中 / EN / 阿（RTL）/ 西，`exportmenu` 明确处理 RTL 菜单对齐。

---

## 4. 推翻 / 修正（逐条）

| # | 我上次的判断 | 源码事实 | 影响 |
|---|---|---|---|
| **1** | "他们有**空间迟滞/吸住不放**（进入阈值 X、脱离阈值 1.8X），我们没有 → ▼▼" | **错。他们没有迟滞。** `matchGuide(cur, cand, 8/scale)` 每帧独立比对、取最近，无任何 sticky 状态 | **最重要的修正**：差距不在"迟滞"，在下面第 2 条 |
| **2** | "网格只是最低优先级候选之一（我们这样做了）" | 他们是**逐轴独立合成**：`ox = g.ox ?? 网格修正`、`oy = g.oy ?? 网格修正`——**X 方向可以吸在 A 物体的左边缘上，Y 方向同时吸在 B 物体的中线上**；某个轴没命中对齐线才回退 100mm 网格。我们做的是"整点竞争"（所有候选点排队取最近），**网格会抢走顶点吸附，且不可能 X/Y 分别对齐** | 我们 S 档方案要改写：不是"加迟滞"，是"把吸附从**整点**改成**逐轴**，网格降级为逐轴兜底" |
| 3 | "校核 20 条规则 / 7 大类" | **21 条**，新增 `pipes`（液冷管路），其余：`overlap outRoom cabFront cabRear cabSideWall aisleW acFront trayH pwrCap upsLoad cabAB pduCap coolCap density enclosed doorW exits extCover floorLoad height` | 数量级不变，但"7 大类"里有**液冷**这一类 |
| 4 | "DXF 17 个图层" | **21 个**：新增 `IDC-DBOX`（配电箱）、`IDC-PIPE-SUPPLY`、`IDC-PIPE-RETURN`；`IDC-AISLE` 冷蓝热红 DASHED 属实 | 交付物的专业分工比我们记的更细 |
| 5 | "全部毫米、零换算" | 建模全 mm，但状态栏坐标**按 m 显示**（`coord.pos` 取整后带 m） | 界面口径 ≠ 数据口径，是刻意设计；我们若抄"零换算"叙述需注明 |
| 6 | "草稿无'与文件一致'状态"（我写"无基线"） | **有**：`idc2d_draft_saved_v1` + `isDraftSaved()`，打开时若草稿==已保存内容则**静默恢复不误报"未保存"**（`main.js:565`） | 我们缺这一层，属 ▼ |
| 7 | "150ms 停留判定靠 move 事件" | **不是**。有 `dragTick` 定时轮询（`dragCollideTick`）：鼠标停住不再产生 move 事件时，**仍推进停留计时/推挤/回弹**并重绘 | 实现细节；说明"静止时也要出帧"是必须的 |
| 8 | "agent 22 条指令" | **24 条**（新增 `project.untitled` 等） | 契约规模略大 |

### 被源码**证实**的部分（可以放心引用）

| 参数 | 源码位置 | 值 |
|---|---|---|
| 对齐吸附容差 | `tools.js:756` | `8 / state.view.scale`（**8px 屏幕**） |
| 对齐线构成 | `objGuideLines` | 矩形=旋转后 AABB 的 4 边 + 2 中线；墙/桥架/管路=两端点+中点；门窗=沿墙中心 |
| 对齐参考线样式 | `render.js:218` | 警示红、`lineWidth 0.5`、`dash [6,4]`、**贯穿整个画布**（0..W / 0..H），只画命中的那 1 竖 1 横 |
| 网格 | `render.js:19` | `minor #e9edf3` / `major #d6dde5`——**600 模数粗线**确实存在 |
| 拖动网格兜底 | `moveObject` | 未命中方向回退 `snapVal`（100mm） |
| 推挤停留 | `collision.js:23` | `DWELL_MS = 150` |
| 推挤搜索 | `collision.js:18-21` | 100mm 步进、上限 `MAX_STEPS=30`（3m）、空间哈希 `CELL=1200`、`MAX_ROUNDS=30` |
| 回弹 | `springBack` | 仅当原位空出才复位，多轮 fixpoint |
| 微调 | `tools.js:1320` | 1mm / `Alt` 10mm |
| 微调合并撤销 | `tools.js:502` | 同选中集签名 + **间隔 ≤1s** → 一步撤销 |
| 长按墙距标尺 | `tools.js:482` | `setTimeout(..., 500)`，select 且未开始拖动时 |
| 微调后隐标尺 | `tools.js:528` | 1000ms |
| 通道带手柄 | `aisleHandles` | 4 边中点、命中 `8/scale`、100mm 捕捉（Alt 关）、`≥100` 夹紧、拖长边联动整排 |
| 通道联动锚定 | `aislelink.js` | 近侧边锚定、通道带中心平 `Δ/2`、远侧整排平 `Δ`、多排级联、并列通道带同步 ±Δ、`EDGE_TOL=300` |
| 直接距离输入 | `commitTypedWall` | 数字/`.`/Backspace 累积 → Enter 提交；`pushUndo` 后按输入长度拾取 |
| 长边导出 | `export3d.js:24` | `BASE = 8192`，瓦片 ≤4096 |

---

## 5. 对我们 tool28 的三条改写

1. **S 档"吸附补丁"重写**：不是"加迟滞"，而是
   - `snapPoint` 拆成 `snapAxisX` / `snapAxisY`（各自独立取最近候选）；
   - 候选集补 **其他对象的边线与中线**（现在只有角点）；
   - **网格降级为逐轴兜底**（某个轴没命中才用网格），不再参与"整点竞争"；
   - 渲染命中的那 1 竖 1 横参考线（红虚线、0.5px、贯穿画布）。
   这四项全在 `model/snap.ts` + 一个渲染分支里，**比"加迟滞"更简单、更准**。
2. **"空间粘滞"这一对标项作废**：他们没有迟滞，我们不应把"没有迟滞"算成落后。真正的落后是**逐轴分解**。
3. **新增两个业务面对标**（都不属于"手感"）：
   - **实时检查**：我们从 `compute()` 得到 issue，但没有"徽章计数 + 指纹增量提示 + 只跑 2 条高价值规则"这套克制设计；我们一次报全部，容易告警疲劳。
   - **液冷管路 + 配电箱**：对象库缺一整类，且 roadmap 第 5/6 步没有它们的座位。

---

## 6. 未验证 / 风险

- `docs/加密与授权方案.md` 未公开，`secure`/`licensed` 两种形态的实际行为只能从 `license.js` 推断。
- 后端（`/api/license`、`/api/ai/chat`、`/api/agent/*`）未见源码，只见到前端调用点；服务端行为全部来自软文。
- 我们抓的是**在线 dev 构建**，与 `idc-2d-modeler.exe` 发布版是否同一 commit 未知（页面无 `version.json`，`update.js` 查的是外部地址）。
- 液冷管的水力/连通性算法未见（`pipe-checks.js` 明说"不是水力结论"），只有几何外包距离。

---

## 附：一句话

> **他们的手感不是"算法聪明"，是"每个轴、每一帧、每一毫米都有确定答案"**：X 对齐线 + Y 网格 + 150ms 停留 + 100mm 步进 + 1mm 微调 + 500ms 长按。我们缺的从来不是"迟滞"，是**把二维吸附拆成两个一维问题**这件事。
