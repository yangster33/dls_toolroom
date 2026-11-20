# 2026-11-20 · 工具 28 对标第三阶段实施记录：选择层地基

- 方案：[`plan/2026-11-20-tool28-multiselect-plan.md`](../plan/2026-11-20-tool28-multiselect-plan.md)
- 对标依据：[对标调研](2026-11-19-tool28-dcdesigner-interaction-benchmark.md) §4 第 13 / 14 / 15 项
- 上游批次：[第一批/第二批记录](2026-11-19-tool28-benchmark-parity-implementation.md)

## 一、已落地

### A. 选择模型（不动调用点）

| # | 内容 | 文件 | 说明 |
|---|---|---|---|
| 1 | `selectionIds: string[]` + `selection` 兼容视图 | `RoomLayoutPage.vue` | `selection` 改成带 setter 的 computed：读 = 集合最后一个（主选中），写 = 单选替换。全页 40+ 处 `selection.value = id` 一行没改 |
| 2 | 集合维护纯函数 | `model/multiSelect.ts`（新） | `normalizeSelection` / `toggleInSelection`（Ctrl 去留）/ `addToSelection`（Shift 并入）；`#edge:` / `#vertex:` 零件一律退回单选 |
| 3 | 选中态自愈 | `RoomLayoutPage.vue` | `watch(scene)` 从"只校验主选中"改为逐个过滤；撤销/重做清空集合 |

### B. 画布交互

| # | 内容 | 说明 |
|---|---|---|
| 4 | Ctrl/⌘ 单击切换、Shift 单击并入 | 发出 `toggle-select` / `add-select`，不进入拖动 |
| 5 | 空白拖框 | `box` 拖拽 → 松手 `select-box`；位移 < 4px 视为"点空白清空"；命中口径为包围盒**相交**（crossing） |
| 6 | 整组拖动 | 点集合内任一图元进入 `group` 拖拽，虚线联合框跟随指针，松手一次 `commit-move-many` |
| 7 | 多选高亮 | 所有选中项画外接框（主选中实线加粗）；单选仍用跟随角度的姿态框 |
| 8 | 双选正交标尺 | 恰好 2 个矩形类选中时画「水平净距 / 垂直净距 / 中心距」三条，口径与校核共用 `pairGap` + `boxOf` |

### C. 批量动作

| # | 内容 | 文件 | 说明 |
|---|---|---|---|
| 9 | 批量平移 `moveItemsBy` | `model/multiSelect.ts` | 手工项原地平移；自动项转锁定副本（等同"拖动即固定"，属性/旋转一并带走）；门窗随墙跳过；走线架/铜管平移折线；辅助线平移端点 |
| 10 | 批量删除 | `RoomLayoutPage.vue` | 一次 `update()` = 一个撤销单元；自动机柜/行带转"手动空位"禁布；自动走线架跳过并提示 |
| 11 | 批量微调 | 同上 | 方向键对集合整体生效（1mm / Alt 10mm / Shift 100mm），1s 内同键合并一步撤销 |
| 12 | 六向对齐 | `alignSelection` | 左 / 水平居中 / 右 / 上 / 垂直居中 / 下，按联合包围盒一次提交 |
| 13 | 批量旋转 90° | `rotateSelection` | 只对设备类生效；行带、走线架、门窗跳过并提示 |
| 14 | 多值属性 | `multiSize` / `multiSizeChange` | 集合全为矩形类时给"宽 / 深"输入框，多值显示「—」，输入后统一下发；转 90° 的对象不参与（外接盒宽深互换） |

### D. 格式刷

| # | 内容 | 文件 | 说明 |
|---|---|---|---|
| 15 | 新工具 `format-brush` | `model/types.ts` · `ui/toolSpecs.ts` · `ui/CanvasToolbar.vue` | 模式类工具，全步骤可用；`S` 切换、`Esc` 退出；工具栏有按钮 |
| 16 | 拾取 / 套用 | `model/formatBrush.ts`（新） | 只复制规格，不复制 id / 名称 / 坐标 / 所属行带；自动项套用时转锁定副本 |
| 17 | 同族校验 | 同上 | 机柜↔机柜、电源↔电源、门↔门、窗↔窗、柱/禁布/楼梯互刷；跨族直接拒绝并给原因，不静默改 |
| 18 | 行带内机柜 | 同上 | 只套旋转与属性，**不动槽位尺寸**（宽深由行带决定） |
| 19 | 页面入口 | `RoomLayoutPage.vue` | 右栏刷子状态条（源名称 + 退出）；多选卡里可「用主选中当格式源」 |

## 二、交互口径（写给使用者）

1. **加选**：`Ctrl/⌘` 单击切换；`Shift` 单击只加不减。
2. **框选**：选择工具下在空白处按住拖框，松手选中框内（含压线）对象。
3. **整组拖动**：先框选/加选，再按住其中任一图元拖；自动项会转成固定项（提示几个）。
4. **对齐 / 旋转 / 删除 / 改宽深**：右栏「选中项」卡在多选时变成多选卡。
5. **格式刷**：按 `S` 或点工具栏「格式刷」→ 点源图元 → 逐个点同类目标；`Esc` 退出。
6. **双选标尺**：只选两个矩形类对象，尺寸标注打开时会画净距与中心距。

## 三、验证

| 门禁 | 结果 |
|---|---|
| `vue-tsc`（等价检查 `.tmp/tsconfig.check.json`） | **通过** |
| `eslint src/tools/room_layout` | **通过**（0 error） |
| `vite build` | **通过**（5.8s） |
| 纯函数单测 | **228 passed / 21 files**（原 203 + 新增 25） |
| 组件级（jsdom） | **7 passed / 2 files**：Ctrl/Shift/普通点击发射事件、多选外接框数量、格式刷 `brush-target`、页面多选卡出现、框选批量选入 |

新增测试：

- `__tests__/multiSelect.spec.ts`（15 项）：集合维护、框选（相交/旋转外接盒/门窗点位）、包围盒、批量平移（手工/自动转固定/零位移/门窗跳过）、六向对齐、批量旋转、拖动预览；
- `__tests__/formatBrush.spec.ts`（10 项）：拾取（设备/门窗/柱/零件拒绝）、套用（手工/自动转固定/行带内不撞槽位/跨类型拒绝/门窗跨族拒绝/柱禁布同族/走线架宽度）；
- `__tests__/dom/multiSelectDom.spec.ts`（5 项）+ `__tests__/dom/pageMultiSelect.spec.ts`（2 项）。

运行方式（本机 `spawn` 受限，沿用前两批的等价配置）：

```bash
npx vitest run --configLoader native --config .tmp/vitest.min.config.mjs --pool=threads --no-file-parallelism
npx vitest run --configLoader native --config .tmp/vitest.dom.config.mjs --pool=threads --no-file-parallelism
```

## 四、明确没做

| 项 | 原因 |
|---|---|
| 多选下的**逐字段**属性面板 | 只做宽/深/旋转的"多值统一下发"；逐字段要按图元类型分叉，等机柜列（第 4 步）稳定后一起做 |
| Ctrl 拖拽复制、右键菜单、原位替换 | 依赖"复制/替换"语义与行带槽位，属下一批（右键盘点已能复用） |
| 推挤、编号模板、通道带 | 等第 4 步机柜列；与本批无耦合 |
| e2e（Playwright） | 本机 spawn 限制未执行；建议在可运行环境补「Ctrl 加选 → 整组拖动 → 六向对齐」与「格式刷套 10 台」两条 |

## 五、下一步

1. 第 4 步机柜列 → 推挤（150ms 驻留 + 回弹）→ 编号模板；
2. 右键菜单壳（删除 / 隔离 / 原位替换）+ Ctrl 拖拽复制；
3. 校核 B 批 / C 批与条例级条号（依赖规范库元数据）；
4. e2e 补齐本批两条用例。
