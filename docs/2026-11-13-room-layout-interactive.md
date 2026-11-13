# 2026-11-13 · 工具 28 机房平面图交互式改造实施记录

> 计划：[`plan/2026-11-13-tool28-interactive-layout-plan.md`](../plan/2026-11-13-tool28-interactive-layout-plan.md)
> 分支：`feat/tool28-interactive`
> 状态：已实施

## 一、改造内容

从「参数 → 一次性 Top 3」改为「可编辑布局文档 → 全量确定性重算 → 手工项锁定」：

- **手动生成（默认）**：编辑只改当前文档，点“生成本步/生成全部”后才更新自动项；已生成项在编辑后保持不动并半透明标记“待更新”；另提供“自动接力”开关。
- 任意多边形房间：画墙（默认正交，Shift 自由角度）、拖顶点、双击顶点删除、双击墙边插点、矩形预设、加柱/禁布；
- 尺寸标注：每段墙长度、当前段长度/角度、总宽/总深、比例尺；右侧“房间顶点/边长”可精确改 X/Y、加/删顶点；
- 六阶段工作流：房间 → 机柜列 → 机柜 → 配套 → 走线架 → 线缆/校核；
- 机柜槽位：手工柜锁定占槽，自动柜补足目标数；中间插入时自动柜顺移；
- 配套设备沿墙扫描，预留电源/电池侧区与馈线窗位置；
- 走线架：自动主干/分支 + 手工主干；分支连接手工主干时使用其实际 y；
- 线缆：机柜 → 分支 → 主干 → 馈线窗，曼哈顿长度；
- 撤销/重做、diff 变更高亮、浏览器本地自动保存、JSON 导入导出；
- 删除自动项生成“手动空位”禁布；固化本阶段把自动项转手工；
- “优化未锁定”对 auto 配置做小规模 SA，手工项不动。

## 二、代码结构

```text
src/tools/room_layout/
├─ model/types.ts        LayoutDoc / LayoutItem / LayoutScene / StageKey
├─ model/doc.ts          create/normalize/clone/ID/label
├─ model/geom.ts         任意多边形、自交、包含、矩形重叠、行带矩形
├─ model/diff.ts         场景 diff
├─ engine/room.ts        多边形扫描跨度、柱/禁布
├─ engine/rows.ts        手工行带 + 自动行带（预留侧区）
├─ engine/cabinets.ts    槽位、锁定、补足
├─ engine/support.ts     电源/电池/空调/馈线窗
├─ engine/trays.ts       主干/分支
├─ engine/cables.ts      线缆
├─ engine/checks.ts      校核
├─ engine/compute.ts     编排 + guard（不抛异常）
├─ engine/optimizer.ts   未锁定项 SA
├─ canvas/RoomCanvas.vue 原生 SVG 画布（缩放/平移/拖拽/画墙/画走线）
├─ ui/StageRail.vue      六阶段轨
├─ ui/CanvasToolbar.vue  工具栏/图层
├─ ui/CheckPanel.vue     校核/问题
├─ useRoomLayoutDoc.ts   文档/历史/diff/持久化
├─ export.ts             场景导出 SVG
└─ RoomLayoutPage.vue    页面壳
```

旧文件保留：

- `generator.ts` / `simulatedAnnealing.ts` 作为旧版一键方案与测试基线；
- `planSvg.ts` 保留旧数据导出；
- `types.ts` / `rules.ts` 的 `Point/Rect/LayoutRules/DEFAULT_RULES` 继续复用。

## 三、关键语义

1. **手工即锁定**：手工放置/拖动的项写入 `LayoutDoc.items`，算法只读、不覆盖。
2. **自动项不落盘**：自动行带/机柜/走线架由 `compute(doc)` 派生；固定时复制成新的手工 ID。
3. **永不阻断**：每个阶段 guard；越界/重叠只标红 + issue，下游继续计算。
4. **删除自动项**：在画布上加 `keepout`（手动空位），避免下次重算补回。
5. **重算范围**：手动模式下编辑只改文档，自动项保持上一次生成结果；点生成才重算。自动接力模式下编辑即全量重算。拖动只改本地 draft，pointerup 才提交一次。
6. **预留侧区**：电源默认左侧、电池默认右侧，行带自动避让；馈线窗在右上角预留 300×300。
7. **阶段推进**：`through` 记录已生成到第几个阶段；未生成阶段的自动项不显示，阶段轨显示“待生成/待更新”。

## 四、测试

- `interactiveLayout.spec.ts`：默认场景、任意多边形、锁定不动、插入顺移、自交不抛、越界保留、diff、优化不移动手工项；手动生成只显示已生成阶段、改房间不移动已生成行带、手工项覆盖自动项。
- `roomLayout.spec.ts`：旧生成器基线继续通过。
- e2e：手动模式初始 0/22、先生成机柜列再生成机柜、画布缩放/画墙/拖顶点、正交约束、自动接力切换、JSON 导出。
- 全量门禁：`type-check`、`lint:check`、`test:unit`、`build-only`。
- 画图库调研：[`2026-11-13-room-layout-drawing-library-research.md`](./2026-11-13-room-layout-drawing-library-research.md)。

## 五、已知边界

- 自动行带只做横向；竖向行带留给二期。
- 斜边墙上的配套设备仍按轴对齐，可能贴边不完美。
- 走线架碰撞只做基础避让；未做 A* 绕柱。
- 自动项删除用禁布占位，不是“抑制列表”；禁布也会影响配套/行带。
- 旧 Top 3 不再是主流程；“优化未锁定”是单方案 SA。

## 六、后续可做

- 底图描图（上传平面图、标比例、描墙）；
- 竖向行带与任意角度行带；
- 走线架 A* 绕柱、线缆沿走线架图的最短路；
- 方案快照/对比（A/B/C）；
- DXF 导出。
