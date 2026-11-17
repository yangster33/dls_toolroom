# 2026-11-17 · 工具 28 · 版式与入口收敛 Plan（第 3 轮，4 项）

- 上游：[`2026-11-17-tool28-canvas-ux-round2-plan.md`](./2026-11-17-tool28-canvas-ux-round2-plan.md)
- 状态：已实施（回填见 §5）
- 目标：把上一轮改坏的画布高度还回去，右栏回到与左栏同构，删掉与左栏重复的绘制工具行，并把左栏操作分类、参数面板贴到所选操作下方
- 非目标：页面整体固定工作台、图签改版、多选

## 0. 四项与默认口径

| # | 项 | 默认口径 |
|---|---|---|
| 1 | 预览窗高度 | `.rl-main` 高度 `calc(100dvh - 5.25rem)`：sticky 吸顶后画布底边贴视口底，不再为页头扣高度 |
| 2 | 右侧信息栏 | 与左栏同构：普通流、随页面滚动；不再 fixed / 不再实测定位 |
| 3 | 画布上方工具行 | 删除整行绘制工具，绘制入口只保留左栏「操作」卡 |
| 4 | 左下操作 | 按 toolSpecs 的 group 分组显示；「放置参数」卡移到操作卡之后 |

## 1. 画布高度（问题 1）

上一轮为让状态栏进入视口，把 `.rl-main` 压成 `clamp(360px, 100dvh - 14.5rem, 1000px)`，900 高视口下画布只剩 536 px。恢复 `calc(100dvh - 5.25rem)`：sticky（top 4.5rem）吸顶后，画布 + 状态栏正好铺到视口底部。

## 2. 右栏同构（问题 2）

删除第 2 轮引入的 fixed 方案（`rightRef` / `rightPanelStyle` / `rightPanelHidden` / `measureRightPanel` / `syncRightPanel` / scroll+resize 监听），模板去掉 `:style/:class` 绑定；`.rl-right-inner` 改为 `display: contents`，让右栏卡片直接参与栏内 flex 排布，与左栏完全一致。

## 3. 删掉重复的绘制工具行（问题 3）

`CanvasToolbar` 只保留「选择 | 手型」模式组 + 图层开关；画墙 / 合并面 / 挖洞 / 辅助线 / 柱 / 禁布 / 楼梯 / 门 / 窗 / 外墙洞的唯一入口是左栏「操作」卡。e2e 相应改为从 `.stage-actions .btn` 取这些工具。

## 4. 左栏分类与参数面板位置（问题 4）

- 按 `toolSpecs` 的 `group` 归成四组并加组标题：轮廓 / 辅助、构件、门窗、清理 / 预设；
- 「放置参数」卡从楼层卡之后移到操作卡之后 —— 选完操作，参数就在手指下方。

## 5. 实施回填

### 5.1 四项落地

| # | 落地 | 主要文件 | commit |
|---|---|---|---|
| 1 | `.rl-main` 高度恢复 `calc(100dvh - 5.25rem)` | [RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue) | `9db60a2` |
| 2 | 右栏回到普通流（`display: contents`），删除 fixed 与实测逻辑 | RoomLayoutPage.vue | `1a14250` |
| 3 | 删除工具栏绘制行；工具只走左栏操作卡；e2e 选择器改用 `.stage-actions .btn` | [CanvasToolbar.vue](src/tools/room_layout/ui/CanvasToolbar.vue)、[room-layout.spec.ts](e2e/room-layout.spec.ts) | `a07433b` |
| 4 | 操作分组 + 参数卡下移 | RoomLayoutPage.vue | `57a0be4` |
| — | e2e 拖拽前等两帧，消除偶发 | room-layout.spec.ts | `c7d8b5e` |

### 5.2 与计划的偏差

1. 分组标题用的是 `toolSpecs` 已有的 `group` 字段（`room` / `structure` / `opening`），没有再引入新分类；「辅助线」按现有 group 归到"轮廓 / 辅助"一组。
2. 参数卡最初被误插到右栏的「本步自检」之前（同名 `step-finish` 锚点），已修正为左栏操作卡之后（`place-panel` 现在 y≈863 > 操作卡 y≈580）。
3. 工具栏删行后 `CanvasToolbar` 只剩一行，样式未删（`tool-group-tools` 相关规则保留，模板不再渲染；e2e 用它断言"不存在"）。
4. e2e 曾出现拖拽预览偶发失败（同提交 3 次里 2 次），定位为画完墙后布局未走完一帧，改为等两帧后连跑 3 次稳定。

### 5.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `oxlint .` | ✅ 0 warning / 0 error |
| `eslint .` | ✅ 0 error（2 条历史 warning） |
| `vue-tsc --build` | ✅ |
| `vitest run` | ✅ 119 文件 / 1311 用例（room_layout 13 文件 / 107 例） |
| `vite build` | ✅ |
| `playwright test e2e/room-layout.spec.ts` | ✅ 连跑 3 次通过（7.5 / 7.1 / 7.6 s） |

### 5.4 浏览器实测（1500×900）

- 画布：`.rl-main` 816 px，画布 692 px（比上一版高 156 px），吸顶后画布 142→835、状态栏 861–884；
- 右栏：`.rl-right-inner` 不产生盒子（`display: contents`），卡片随页面滚动，与左栏一致；
- 工具栏：只剩「选择 | 手型」+ 图层开关；`.tool-group-tools` 数量 0；
- 左栏：操作卡 y≈580，分组标题依次为 轮廓 / 辅助 → 构件 → 门窗 → 清理 / 预设；参数卡 y≈863 位于操作卡下方。
