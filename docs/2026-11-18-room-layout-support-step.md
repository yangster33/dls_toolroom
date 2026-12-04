# 2026-11-18 · 工具 28 第 3 步「配套设备」实施记录

- 方案：[`plan/2026-11-18-tool28-step3-support-plan.md`](../plan/2026-11-18-tool28-step3-support-plan.md)
- 代码：`model/support.ts`、`engine/support.ts`、`engine/acpipes.ts`、`engine/compute.ts`

## 一、做了什么

| 项 | 实现 |
|---|---|
| 家族 | `power` + `family: rectifier / distribution / column-head`；新增 `generator`、`ground-bar` 两个 kind |
| 安装方式 | `props.mount: floor / wall`；挂墙有 `wallHeight`，落地有 `baseHeight` |
| 属性 | 容量 kW、功率 kW、发热 kW、重量 kg、服务列、端子（默认端子见下） |
| 顺序倒置 | `compute`：`room → floor → support → rows → cabinets → trays → cables`；机柜/行带把配套当障碍 |
| 自动布置 | 沿真实墙段（净空外环每条边，按长度降序）排布；落地内缩 100、间隙 200；挂墙贴墙；配电→整流→电池→空调→油机 |
| 标高 | `elevation = floorElevation + (wall ? wallHeight : baseHeight)` |
| 不铺区 | 落地设备不落在不铺区（自动跳过 / 手工 warning）；挂墙不受限 |
| 馈线窗 | **删掉 `feeder` 设备类型**，改为第 1 步外墙洞（`feeder-window`）；面板显示洞口数量 |
| 空调铜管 | 新图元 `ac-pipe`（折线），`draw-ac-pipe` 工具；长度 = 折线 + 两端垂直段；冷媒追加 = 液管米数 × 0.06 kg/m；超 30 m / 高差 15 m → warning |
| 冷凝水管 | **不做**（2026-11-18 决议：意义不大） |

## 二、默认值与标签

| kind / family | 默认尺寸 | 安装 | 默认重量 | 标签前缀 |
|---|---|---|---|---|
| power / rectifier | 800×600 | 落地 | 300 kg | `P` |
| power / distribution | 800×600（窄体自动 `APX`） | 落地 | 150 kg | `AP` / `APX` |
| power / column-head | 600×1200 | 落地 | 250 kg | `CH` |
| battery | 600×800 | 落地 | 800 kg | `B` |
| ac | 800×800 | 落地 | 200 kg | `AC` |
| generator | 3000×1200 | 落地 | 3000 kg | `G` |
| ground-bar | 2000×40 | 挂墙 300 | 20 kg | `PE` |

端子：配电柜 `ac-in/ac-out`，整流柜 `ac-in/dc-out/ground`，列头柜 `dc-in/dc-out`，电池 `battery×2`，油机 `ac-in/ground`，接地排 `ground`。

## 三、校核

`support-count`（整流/配电/电池/空调/油机分项）、`support-out`（error）、`support-overlap`（error）、`support-wall`（挂墙离墙 >80 mm）、`support-floor`（落地在不铺区）、`support-floor-load`（重量/面积 vs 地板承载档 600/800/1000 kg/m²）、`support-served-rows`（列头柜没服务列）、`support-short-*`（空间不足）、`ac-pipe-length` / `ac-pipe-start` / `ac-pipe-freeend` / `ac-pipe-outside`。

完成判据（`finishSupportStep`）：没有电源类 → warning；挂墙没高度 → warning；列头柜没服务列 → warning；有空调但没铜管 → warning。判据读的是**派生场景**（`scene.equipment` / `scene.acPipes`），所以自动布置的设备也算数。

## 四、迁移

`schema` 仍为 3。`normalizeDoc` 给旧配套补 `props`（power → `rectifier` / 落地），旧的 `feeder` 设备读出来会被忽略（类型已不存在）；旧 `goals` 自动补 `distributionCount: 1`、`generatorCount: 0`。

## 五、测试与门禁

- 单测新增 `__tests__/support.spec.ts` 15 例：默认目标（整流 4 + 配电 1 + 电池 4 + 空调 4）、机柜不压配套、标高（落地 / 挂墙）、挂墙离墙 warning、不铺区 warning、铜管长度/冷媒/超长/自由端/起点缺失、端子、标签、迁移、完成判据；
- 全仓 `vitest`：**1369 passed / 123 files**；
- `playwright room-layout`：**4 passed**（新增「配套设备：自动布置、家族、铜管算量」）；
- `vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 六、修复记录（2026-11-18：「看不到设备」）

**问题**：第 3 步画布上看不到任何设备框，也没有设备图例。原因是画布的图层开关还挂在旧的 `showDownstream`（=`?allSteps=1`）上：

```html
:show-equipment="showDownstream"   <!-- 正式入口 → false -->
```

**修复**：

1. 新增 `stepLayers` 计算属性，按步骤给图层：基础/地板 → 全关；配套 → 只开设备；机柜 → 设备 + 行带 + 机柜；走线架 → + 走线；线缆 → + 线缆；
2. 画布新增 `showCabinets` 属性：配套步骤只看配套，机柜步骤才显示机柜；
3. 图例扩成「地板 + 设备 + 铜管」三段：`ui/equipmentColors.ts` 统一填色（整流/配电/列头三档区分），画布与图例共用同一份；
4. 配套卡片加「布放规则」说明文字（沿墙段、距墙 100、柜间 200、放置顺序、不铺区禁放）；
5. 设备清单限高滚动，避免 13 行把卡片撑爆。

**顺带修正的布放质量**：按设备类型挑墙——电源（配电/整流）走左右短墙、电池走对侧短墙、空调走**底部**长墙（行带生成本来就给空调留了 acZone，放顶部会把第一排机柜从 12 槽截到 9 槽，目标 22 台掉到 21 台）。改完容量恢复 22 槽，`interactiveLayout.spec` 的 4 条基线断言回到原值。

门禁：`vitest` 1369 passed / `playwright room-layout` 4 passed / `vue-tsc` / `oxlint` / `eslint` / `vite build` 全过。

## 七、布放规则重做（2026-11-18 晚：不再「随意堆砌」）

**问题**：自动布置把所有设备沿最长的一面墙依次填，既不分组、也不避门口，看起来就是堆砌。

**依据（检索结果）**

| 来源 | 口径 |
|---|---|
| GB 50174-2017 §5.1 设备布置 | 搬运通道 ≥1.5 m；面对面 ≥1.2 m；背对背 ≥0.8 m；侧面/后面维修距墙 ≥1.0 m；成列 >6 m 两端设通道、通道 ≥1 m |
| 通信电源规范（QB-J-017-2013 表 5.1） | 立放电池组间走道 ≥800；侧面与墙次通道 ≥600（单层单列沿墙可 100）；**一端靠近出入口主通道 ≥1500**；电池正面与配电屏/ICT 正面 ≥1200；侧面与设备侧/背 ≥800 |
| DL/T 5044 §8.1 | 直流柜宜靠近蓄电池室；直流分电柜布置在负荷中心附近 |
| 精密空调安装要求（英维克/海悟） | 不置于凹处/窄房间末端；两台不紧靠（气流交叉）；室内机前方 ≥850；正上方不装设备 |

**实现**

1. **门口禁布**：`doorKeepoutRects()` 从第 1 步的门类开口生成「门洞前 1.5 m、沿墙门宽 +2×300」的禁区，朝房间内侧；支撑设备、机柜、行带都避让；手工把设备放进去 → `support-door` warning；
2. **按组选墙**：电源（配电 + 整流）一面短墙、电池**对面**短墙（缩短直流电缆、集中承重）、空调长墙、油机另一面长墙；分组不再混排；
3. **贴角成组**：从墙段两端 200 起排，同组连续、柜间 200；
4. **空调拉开**：空调之间 ≥1000（避免气流交叉），前方 ≥850；
5. **维护面禁布**：每台落地设备朝房间中心预留 1500（整流/配电/空调）、1000（电池）净距，后续设备、机柜、行带都不得侵入 —— 机柜再也不会贴在配电柜正面；
6. 重叠检查改为普通相交判定，避免相邻设备被误报。

**新增单测**（`support.spec.ts` 15 → 20 例）：门口 1.5 m 内不布设备、手工放门口告警、电源/电池分居两侧、空调净距 ≥1000、机柜不占维护面。

**门禁**：`vitest` **1374 passed / 123 files**、`playwright room-layout` 4 passed、`vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 八、交互补齐（2026-11-18 晚）

| 反馈 | 处理 |
|---|---|
| 铜管画了无法选中修改 | 画布加 `.ac-pipe-hit` 透明粗线（14 px，`pointer-events: stroke`）作命中层，可见线 `pointer-events: none`；选中后高亮橙色；右侧「选中项」新增铜管面板：液管 φ / 气管 φ / 保温 / 路由高度 / 起点室内机 / 终点（室外机或外墙洞）/ 长度与冷媒只读；改管径自动更新标签 `Φ12.7-1` 并重算材料表 |
| 没有空调外机 | 新增 `SupportKind = 'ac-outdoor'`：默认 1000×800、落地、120 kg；工具「加室外机」；**允许放在房间外**（不判越界、不查门口/不铺区），不参与楼面承重；铜管画到它附近自动绑定 `toEquipmentId`，不再提示“自由端” |
| 选择配套没有样式配置/选择 | ①「放置参数」面板从“仅基础步”放开到所有可放置工具（宽/深/角度/恢复默认，配套步骤现在可用）；② 右侧选中设备新增「配套属性」：家族（电源）/安装方式/安装高度/重量/容量 + 标高/端子读数 |
| 操作里选中操作没有提示 | 操作卡保留 `当前工具` 与提示文案，并让放置参数面板随工具出现；工具按钮高亮 `is-active` |

门禁：`vitest` **1377 passed / 123 files**、`playwright room-layout` 4 passed（新增铜管选中改管径、室外机放在房间外两条断言）、`vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 九、设备参数与设备清单（2026-11-18 晚）

**参数补齐**（`SupportProps`，缺省值见 `model/support.ts`）：

| 设备 | 参数 |
|---|---|
| 整流柜 | 型号、额定电压 48V、额定电流 200A、回路数 20、容量 12kW、重量 300kg、外形 800×600×2000 |
| 配电柜 | 型号、380V、400A、12 回路、外形 800×600×2000 |
| 列头柜 | 型号、48V、400A、8 回路、服务列 |
| 电池 | 型号、48V、组数 1、每组 24 只、单只 500Ah、重量 800kg |
| 空调（室内/室外） | 型号、制冷量 12.5kW、风量 3000m³/h、冷媒 R410A、外形高 |
| 油机 | 型号、200kW、油箱 500L、燃料 |
| 接地排 | 规格（铜排 40×4） |

右侧「选中项 → 配套属性」可逐台改：家族 / 安装 / 安装高度 / 重量 / 容量 / 型号 / 电压 / 电流 / 回路 / 组数 / 只数 / Ah / 制冷量 / 风量 / 冷媒 / 外形高 / 备注，下面实时显示「规格摘要」（如 `48V / 200A / 20 回路 / 12kW`）。

**设备清单**（第 3 步卡片内，`equipmentListRows()`）：

- 设备表：序号 / 编号 / 名称 / **规格参数** / 安装 / 标高 / 外形 宽×深×高 / 重量，机柜与配套一起列（默认 36 台）；
- 铜管表：序号 / 编号 / 规格（液管 φ / 气管 φ / 保温）/ 长度 / 冷媒追加 / 起点 / 终点；
- 合计行：设备台数、落地总重、铜管总长、冷媒总量；
- 「导出设备清单 CSV」：带 BOM 的 CSV（Excel 直接打开），先设备表、空行、再铜管表。

门禁：`vitest` **1380 passed / 123 files**（新增 3 例清单/CSV）、`playwright room-layout` 4 passed（新增清单断言 + CSV 下载）、`vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 十、重置 / 随机新方案（2026-11-18 晚）

第 3 步卡片顶部多了一条**方案条 + 两个按钮**：

```
方案 #20261118 · 电源靠左 · 空调靠上 · 空调间距 800    [随机新方案] [重置本步]
```

- **种子化方案**：`doc.auto.supportSeed` 决定「电源靠哪面短墙 / 电池走对侧 / 空调贴哪面长墙 / 贴角内缩 / 柜间距 / 空调间距」，`supportPlanOf(doc)` 纯函数解析，**同种子必得同一套**（可复现、可写进 JSON）；
- **随机新方案**：换种子（并先清掉本步手工配套与铜管，避免挡住新方案），手动生成模式下自动 `generateTo('support')`，提示里直接报出新方案的四个关键参数；
- **重置本步**：清空第 3 步的手工配套 + 铜管 + 手工空位不受影响，目标恢复默认（整流 4 / 配电 1 / 电池 4 / 空调 4 / 油机 0），种子回 `20261118`；
- 墙段排序改成**按几何位置**（左→右、上→下），方案里的「左/右、上/下」与实际布放一致；
- 布放规则提示改成读方案值（距墙/柜间/空调间距不再写死 100/200）。

门禁：`vitest` **1383 passed / 123 files**（新增 3 例：同种子可复现且换种子会变、方案电源侧真的决定柜子在哪边、手工指定电源侧不被随机覆盖）、`playwright room-layout` 4 passed（新增随机方案号变化 + 重置回默认种子）、`vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 十一、放置参数也能配设备参数（2026-11-18 晚）

「放置参数」面板从「只有宽/深/角度」扩成两段：

1. **尺寸**：宽 / 深 / 角度（门窗是洞宽，楼梯是梯宽）——原有行为不变；
2. **设备参数（放置时套用）**：按设备类型裁剪字段
   - 电源：家族 / 安装 / 安装高度（挂墙）/ 重量 / 容量 / 型号 / 额定电压 / 额定电流 / 回路数 / 外形高 / 备注
   - 电池：安装 / 重量 / 型号 / 额定电压 / 组数 / 每组只数 / 单只 Ah / 外形高 / 备注
   - 空调（室内/室外）：安装 / 重量 / 容量 / 型号 / 制冷量 / 风量（室内）/ 冷媒 / 外形高 / 备注
   - 油机：安装 / 重量 / 容量 / 型号 / 油箱 / 燃料 / 外形高 / 备注
   - 接地排：安装 / 重量 / 型号（规格）/ 外形高 / 备注

实现：

- `usePlacementPrefs` 增加 `propPrefs`（按图元种类记忆，存 `dls.room_layout.place.props.v1`），`propFor / setProp / resetProps`；
- 字段清单由 `supportParamFields(kind, mount)` 生成，挂墙时才出现「安装高度」；
- 放置时 `placeSupport` 合并 `supportDefault()` + 记住的参数 → 新设备直接带这些值，设备清单同步显示；
- 「清空设备参数」一键回到默认值；电源家族下拉与配套卡片里的「新建电源家族」共用同一个值。

门禁：`vitest` **1383 passed / 123 files**、`playwright room-layout` 4 passed（新增：放置参数里把电池改成 800Ah → 放出来的电池在设备清单里显示 `800Ah`）、`vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 十二、图例强化显示（2026-11-18 晚）

画布右上角的图例现在**每项都是按钮**，点一下对应图元**闪烁两下**（380 ms × 2，透明度 1 → 0.12 → 1）：

| 点图例项 | 闪烁什么 |
|---|---|
| 铺静电地板 / 不铺静电地板 | `#layer-floor` 的地板填充 / 不铺区虚线框 |
| 机柜 | `#layer-equipment` 里 kind=cabinet 的全部机柜 |
| 整流柜 / 配电柜·箱 / 列头柜 | power 家族对应那一档（`data-legend` = family） |
| 电池 / 空调 / 空调室外机 / 油机 / 接地排 | 对应 kind 的设备 |
| 冷媒液管 / 冷媒气管 | 对应铜管线（液管/气管分开闪） |

实现：

- 画布给每个图元打 `data-legend`（设备按 kind，power 按 family；地板/铜管单独标记）；
- 图例点击 → `legendFlash = { key, nonce }` 传给画布，`watch` 命中 `[data-legend="key"]` 后加 `.is-flashing` 类，`getBoundingClientRect()` 强制 reflow 保证连点也重播，1 s 后移除；
- 动画 `@keyframes legend-blink`，`animation: 380ms ease-in-out 2`；
- 顺带修了一个老问题：图例容器原来是 `pointer-events: none`（纯展示），点不到；现在改 `auto` 并加 `z-index: 3`，同时整块图例变成可交互面板。

**收起图例**：标题「图例 ▾」本身就是开关，点一下收成「图例 ▸」小条（只留标题，不挡画布），状态存 `dls.room_layout.view.v1` 的 `legendCollapsed`，下次打开沿用。

门禁：`vitest` **1383 passed / 123 files**、`playwright room-layout` 4 passed（新增：点「整流柜」→ 设备层出现 `.is-flashing`；点「图例」→ 收起后图例项消失、再点恢复）、`vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 十三、清单只列本步设备（2026-11-18 晚）

**问题**：第 3 步画布上不显示机柜（机柜属于第 4 步），但设备清单里却把 22 台机柜一起列了，口径不一致。

**处理**：清单的取值口径改成「画布上真的显示了什么就列什么」——

- `equipmentRows` 用 `showCabinetsLayer` 判断：机柜图层没开时把机柜过滤掉；
- 卡片标题改成「设备清单 · N 台（本步）」；
- 机柜不藏死，给一行摘要：「另有 22 台机柜不计入本步清单——机柜要到「④ 机柜」步骤才上图，届时会自动列进来」；
- CSV 导出用同一份 rows，所以导出的也不含机柜（口径一致，不会出现“屏幕没有、CSV 有”）。

第 4 步做完后机柜图层打开，机柜行会自动回到清单里，不用改代码。

门禁：`vitest` **1383 passed / 123 files**、`playwright room-layout` 4 passed（新增：第 3 步清单里 `tbody tr` 不含「机柜」、且出现「台机柜不计入本步清单」）、`vue-tsc` / `oxlint` 0 error / `eslint` 0 error / `vite build` 全过。

## 十四、未做 / 下一步


- 列头柜按机柜列自动补 + `servedRowIds` 回填 → 第 4 步；
- 端子图形符号、设备到设备线缆 → 第 7 步；
- 铜管与走线架避让、保温剖面、管卡、穿墙套管详图 → 后补；
- 冷凝水管 → 不做（2026-11-18 决议）；
- 设备清单目前导出 CSV，图签/图框里的正式材料表归第 8 步（可复用工具 27 `sheet_template`）。



- 列头柜按机柜列自动补 + `servedRowIds` 回填 → 第 4 步；
- 端子图形符号、设备到设备线缆 → 第 7 步；
- 铜管与走线架避让、保温剖面、管卡、穿墙套管详图 → 后补；
- 冷凝水管 → 不做（2026-11-18 决议）。

