# 2026-11-19 · 工具 28 对标项实施记录（第一批）

> 依据：[对标调研](2026-11-19-tool28-dcdesigner-interaction-benchmark.md) + [源码复核](2026-11-19-dcdesigner-online-source-audit.md) + [校核逐条对比](2026-11-19-tool28-checks-vs-dcdesigner.md)。
> 本文只记录**已落地**的部分、**验证方式**，以及**明确不做的部分与原因**。

---

## 一、已落地（11 项）

### A. 校核层（对标"能不能交付"）

| # | 内容 | 文件 | 说明 |
|---|---|---|---|
| 1 | **逐条问题结构** `SceneIssue` + `SceneCheck.issues` / `category` | `model/types.ts` | 一条 = 一个可定位问题（level / category / actual / expect / 定位点）；汇总仍由 `SceneCheck` 承担，面板与旧调用零改动 |
| 2 | **自查报告导出**（Markdown + CSV） | `checksReport.ts`（新） | 概览（严重/警告/提示/通过项）+ 检查项表 + 问题明细（含 mm 定位）+ 免责声明；CSV 带 BOM |
| 3 | **修 `aisle` 假检查** | `engine/checks.ts` | 原实现 `required`/`actual` 同一变量、`pass` 硬编码 true。现改为**由行带位置反推通道净距**并逐对比较 |
| 4 | **柜前/柜后/柜侧净距** | 同上 + `model/clearance.ts`（新） | 走廊法：垂直朝向轴投影重叠 >1mm 才算遮挡；实体与同向墙面取小；非 90° 倍数跳过 |
| 5 | **空调检修面** | 同上 | 同一走廊法，阈值 900 |
| 6 | **疏散门** | 同上 | 净宽 <900 或 `side==='in'`（向房内开）各记一条 |
| 7 | **安全出口** | 同上 | 无门 → warning（模板态不误报 error）；面积 >100m² 且门 <2 → error |
| 8 | **净高** | 同上 | 层高 − 架空地板高 <2400 → warning |
| 9 | **冷量配比 / 功率密度** | 同上 | 制冷量 / 机柜发热 ≥1.0；>10kW/柜、>1.2kW/m² 给 info |
| 10 | **机柜属性穿透** | `model/doc.ts`、`engine/cabinets.ts` | 机柜原先在归一化时被丢掉 `props`（功率/发热/重量），现保留——否则冷量与密度校核永远拿不到数 |

阈值集中为 `CHECK_THRESHOLDS`（`engine/checks.ts`），页面与报告统一标注"经验参考值，不构成规范符合性结论"。

**与你上次选的方向一致**：没有把规范解读硬编码进判断，只保留"条文 → 范围 → 项目取值"中的**规则层**，条文层待后续与规范库对接。

### B. 吸附层（对标"手感"）

| # | 内容 | 文件 | 说明 |
|---|---|---|---|
| 11 | **逐轴独立吸附** `snapAxes` | `model/snap.ts` | X / Y 各自取最近对齐线，**未命中才回退 100mm 网格**；候选新增"其他对象的边线/中线"、房间水平/垂直墙段；保留旧 `snapPoint`（整点竞争）不动 |
| 12 | **动态对齐参考线** | `canvas/RoomCanvas.vue` | 命中时画贯穿画布的红色虚线（0.5px、`dash 6 4`）；指针抬起/Esc/离开即清 |
| 13 | **600 模数粗线** | 同上 | 网格粗线从"5×步长"改为"600 的整数倍"（机房地板模数语义） |

### C. 输入与操作

| # | 内容 | 文件 | 说明 |
|---|---|---|---|
| 14 | **方向键微调** | `model/nudge.ts`（新）+ `useRoomLayoutDoc.nudge` + 页面键盘 | 1mm / `Alt` 10mm / `Shift` 100mm；矩形类、行带、走线架、管路整体平移；门窗随墙不参与 |
| 15 | **连续微调合并撤销** | `useRoomLayoutDoc.commit({ coalesce })` | 同 key 且间隔 ≤1s 只压一次撤销栈；撤销/重做/其它编辑会打断合并 |
| 16 | **直接距离输入** | `canvas/RoomCanvas.vue` | 画墙/走线架时敲数字（含小数点）→ 光标旁显示 `mm · 回车落点` → 回车按实测长度落点；`Backspace` 退格；正交开启时吸主轴 |

### D. 体验层

| # | 内容 | 文件 |
|---|---|---|
| 17 | **刷新回原步** | 页面 `activeStep` 读写 `dls.room_layout.step.v1` |
| 18 | **单键切工具** | `v/h/m/w/g/c/d/n/t/r/b/p/a`，且只切当前步骤允许的工具 |
| 19 | **导出合并入口** | 顶栏 `导出 ▾`：SVG / PNG / JSON / 自查报告 MD / 自查报告 CSV，执行后自动收起 |
| 20 | **面板逐条问题** | `ui/CheckPanel.vue`：每个检查项展开后逐条列出，点击即按该条 `elementIds` 定位 |

---

## 二、验证

| 门禁 | 结果 | 说明 |
|---|---|---|
| `vue-tsc`（等价类型检查） | **通过** | 本机 `node_modules/.tmp` 不可写，`--build` 会 EPERM；改用 `.tmp/tsconfig.check.json`（`composite:false, noEmit:true`）等价检查 |
| `eslint src/tools/room_layout` | **通过** | 无告警 |
| `vitest` | **195 passed / 18 files** | 原 179 项全绿 + 新增 16 项 |
| 新增测试 | `__tests__/benchmarkParity.spec.ts` | 净距走廊法/墙距回退、柜前净距、门宽朝内、无门只提醒、净高、冷量配比、通道反推、逐轴吸附（含两轴命中不同对象）、网格兜底、微调（矩形/走线架/门窗不支持） |

**测试运行方式（本机沙箱限制）**：vitest 默认 `bundle` 加载配置会 `spawn EPERM`，fork 池同样被拒。可用：

```bash
npx vitest run --configLoader native --config .tmp/vitest.min.config.mjs --pool=threads --no-file-parallelism
```

`.tmp/vitest.min.config.mjs` 只是把 alias 与 include 写成原生 ESM，不改仓库内 `vitest.config.ts`。

---

## 三、明确没做（及原因）

| 项 | 为什么这次不做 |
|---|---|
| **多选 / 框选** | `selection: string` 是单值，全页 15+ 处调用；改造要连带改高亮、属性面板多值态、删除、撤销校验。它是格式刷/正交标尺/批量对齐的**地基**，必须单独一批做 |
| **重叠自动推挤（150ms 驻留 + 回弹）** | 要在对象层做，且与现有 `checks` 重叠判定并存（一个防发生、一个复核）；等第 4 步机柜列落地才有意义 |
| **格式刷** | 依赖多选 |
| **通道带对象 + 宽度手柄联动** | 我们目前把"通道"表达为两排间距（几何推导）；要做"拖手柄改宽、整排跟随"，先得有一等对象 |
| **双选正交标尺** | 依赖多选 |
| **长按 500ms 尺寸气泡 / 微调后 1s 隐标尺** | ✅ 已实施（见下节） |
| **右键菜单** | 目前画布 `@contextmenu.prevent` 屏蔽；菜单内容（删除/替换/隔离）多数依赖多选与对象替换能力 |
| **液冷管路 / 配电箱对象** | 属对象库扩容，不在本轮"对标手感"范围 |
| **e2e（Playwright）** | 本机同样受 spawn 限制，未执行；新增交互建议下次在可运行环境补一条"画墙敲长度 → 回车落点"的用例 |

---

## 四、下一步建议顺序（第一批之后更新）

1. 多选 → 格式刷 → 双选正交标尺（一批，动 `selection` 层）
2. 第 4 步机柜列 → 推挤（150ms + 回弹）→ 编号模板
3. 通道带对象 → 联动 + `aisleW`/`enclosed` 两条校核自然转正
4. 校核 B 批（`pwrCap` 机房容量、`floorLoad` 承重、`trayH` 桥架高度字段）
5. 条文层：现在只到「标准号 + 主题」，写到条款级需先把规范库元数据与条号映射建起来

---

# 第二批（2026-11-20）：校核可配 + 条文出处 + 实时徽章 + 清单三段式 + 时间粘滞

> 目标：把「校核链」做成可交付闭环，不动 `selection` 地基。

## 五、本轮已落地（6 项）

| # | 内容 | 入口 | 说明 |
|---|---|---|---|
| 1 | **校核阈值可配 + 规则开关 + localStorage** | `model/checkConfig.ts`（新）· `engine/checks.ts`（`runChecks(input, config)`）· `useRoomLayoutDoc`（`checkConfig` / `setCheckConfig`） | 12 个阈值带合法区间夹取；21 条规则可逐条关闭；配置存 `dls.room_layout.checkcfg.v1`，改后即时重算 scene，不进撤销栈 |
| 2 | **条文出处** | `CHECK_CLAUSES` + `SceneIssue.clause` / `SceneCheck.clause` | 每条问题带「GB 50174-2017《数据中心设计规范》· 设备布置与维护通道」；**不写条号**（条号需与规范库逐条对照后才写），面板与报告统一标注为参考 |
| 3 | **报告带依据列** | `checksReport.ts` | 检查项表与问题明细都多一列「依据」；CSV 同步 |
| 4 | **实时检查徽章 + 增量提示** | 页面 `watch(scene.checks)` 防抖 900ms | 只盯 `overlap` / `inside` 两条 error 级；徽章计数 + 只在「新增问题 / 全部解决」时 toast，避免告警疲劳 |
| 5 | **设备清单 CSV 三段式** | `exportEquipmentList()` | 项目信息（名称/时间/合计）→ 类别汇总（名称×规格 聚合台数与重量）→ 设备明细 → 空调铜管；UTF-8 BOM |
| 6 | **时间粘滞** | `canvas/RoomCanvas.vue` | 长按 500ms（未拖动 >4px）显示「名称｜宽×深｜最近净距」气泡；方向键微调后 1s 内显示同一气泡（`flashNudge`），到点自动隐去 |

## 六、验证

| 门禁 | 结果 |
|---|---|
| `vue-tsc --build`（真实配置） | **通过** |
| `eslint src/tools/room_layout` | **通过** |
| `vitest run`（全仓） | **1407 passed / 125 files**（room_layout 203 项） |
| `vite build` | **通过**（5.5s） |
| 新增测试 | `__tests__/checkConfig.spec.ts` 8 项：配置夹取/未知键忽略/关闭列表过滤、放宽阈值后问题消失、关闭规则后检查项消失、条文出处出现在面板与 MD/CSV 报告、概览统计与逐条一致 |

## 七、仍未做

- ~~**多选地基**（`selection` 单值 → 数组）~~ → **2026-11-20 第三批已落地**（见 [选择层地基实施记录](2026-11-20-room-layout-multiselect-step.md)）：多选/框选、整组拖动、批量删除/微调/对齐/旋转、多值尺寸、格式刷、双选正交标尺；
- **推挤 / 通道带 / 编号模板**：等第 4 步机柜列与一等「通道带」对象；
- **校核 B 批**（机房容量、楼板承重、桥架高度字段）与 **C 批**（UPS/RPDU/列头柜/灭火器/液冷）；
- **条文号**：要写到条款级，需先把 `src/features/standards` 的元数据与条号映射建起来；
- **e2e**：建议在可运行环境补「改阈值 → 问题消失」「长按出气泡」两条。
