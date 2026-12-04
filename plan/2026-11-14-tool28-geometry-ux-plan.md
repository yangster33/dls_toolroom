# 2026-11-14 · 工具 28 · 几何与出图交互升级 Plan（9 项）

- 上游：[`2026-11-14-tool28-editing-ux-plan.md`](./2026-11-14-tool28-editing-ux-plan.md)
- 状态：已实施（回填见 §8）
- 目标：把房间从“单多边形”升级为“带洞轮廓 + 墙厚净空”，并补齐辅助线、吸附、角度标注、预览窗与放置标注
- 非目标：墙体实体（逐墙厚度、墙段接头）、触屏手势、框选/多选、3D

## 0. 九项与默认口径

| # | 项 | 默认口径 |
|---|---|---|
| 1 | 预览窗智能大小 | 填满容器剩余高度；`ResizeObserver` + fit；缩放退出 fit、平移不退出；「适应」回到 fit |
| 2 | 提示窗压标尺 | 提示条移到画布外状态行；标尺留左下 |
| 3 | 辅助线 | 仅两点线段；按层；参与导出与图层开关；只做吸附目标，不参与正交 |
| 4 | 预览距离标注 | 门窗：到左右墙角 + 到相邻洞口；楼梯/设备：到最近墙净距；按净空线 |
| 5 | 外墙洞线型 | 所有虚线改为屏幕恒定节距（随缩放换算） |
| 6 | 画墙模式 | 保留「替换」为默认，新增「合并」「挖洞」（QGIS 语义：union / difference）；只对当前层生效；拒绝不连通结果 |
| 7 | 吸附 | 全局开关（默认开）；Alt 临时关闭；Shift 语义不变；优先级：辅助线端点/交点 > 房间顶点 > 图元角点/端点 > 垂足/中点 > 边最近点 > 网格；拖动图元也吸附 |
| 8 | 角度标注 | 相对水平方位角，选中边显示内角；全局开关；0.1° |
| 9 | 墙厚视觉 | 内偏移双线（外=结构边线，内=净空线），洞按外扩成环；墙厚参与净空判定；面积显示建筑/净两面；墙厚 < 2 px 退化单线；门窗符号覆盖白底、不打断墙线 |

## 1. 数据与几何

### 1.1 类型

- `Level.voids` 复用为**房间洞环**（楼板洞/井道/永久障碍），面积扣减、设备禁入；
- `GuideItem { id, kind:'guide', levelId, points:[Point,Point], label, locked }`，新增 `LayoutDoc.guides?`；
- `ToolMode` 增加 `draw-room-merge`、`draw-room-cut`、`draw-guide`；
- `SceneLevel` 增加 `holes`、`innerOutline`、`innerHoles`、`grossArea`、`netArea`；
- `LayoutScene` 增加 `guides`、`holes`、`innerOutline`、`innerHoles`、`netArea`。

`area` 保持“外轮廓 − 洞”的建筑口径，`netArea` 为扣墙厚后的净使用面积。

### 1.2 `model/polygons.ts`（新增）

- `mergeWithRing(outer, holes, ring)`：`union`，结果必须是单外环；不连通 → `{ok:false}`；
- `cutRing(outer, holes, ring)`：`difference`，结果必须是单外环（可带洞）；洞不在房间内 → `{ok:false}`；
- `offsetRing(ring, delta)`：miter 内偏移，退化/自交时回退原环并标 `ok:false`；
- `usableRings(outer, holes, wallThickness)`：外环内偏、洞外扩，得到净空环；
- 布尔运算使用已安装的 `@turf/turf`（`polyclip-ts` 内核，坐标与 mm 无关）。

### 1.3 校验

- 洞：必须在外环内、不碰外边界、洞之间不相交、不允许洞中岛；
- 墙厚：净空环面积为正；墙厚过大导致净空退化 → warning；
- 合并/挖洞失败：toast 提示，不修改文档。

## 2. 引擎

- `buildRoom` 用**净空环**做布置/越界判定，保留外环做渲染与面积；
- 自动布置把洞的包围盒并入障碍（保守避让）；
- `compute` 输出 `holes / innerOutline / innerHoles / netArea / guides`；
- `checks` 越界判定排除洞；`finish` 增加洞与墙厚校验。

## 3. 画布

- 墙体：外环填充 + 墙带路径（`evenodd`）+ 内线；墙厚 < 2 px 时退化为单线；
- 辅助线：虚线图层 + 选中/删除；
- 角度标注：每条边相对水平角，可开关；
- 预览距离：门窗 ghost 标墙角/相邻洞口距离，矩形 ghost 标到最近墙净距；
- 吸附：`model/snap.ts` 统一候选集与优先级，画布显示吸附指示；
- 虚线：`stroke-dasharray` 按 `世界/屏幕` 比例换算，所有虚线统一；
- 视图：容器 `ResizeObserver` + fit，滚轮仍以光标为锚点；
- 提示条：移到画布外状态行。

## 4. UI

- 工具栏：合并、挖洞、辅助线工具；吸附/角度/辅助线三个开关；
- 楼层面板：墙厚已有，增加“净面积”提示；
- 状态栏：建筑/净面积、工具名、吸附状态；
- 合并/挖洞：画完自动执行，一次撤销；失败 toast。

## 5. 测试

- 单测：布尔合并/挖洞（含不连通、洞不在内、洞相交）、偏移、净空面积、吸附优先级、洞校验；
- 既有用例适配“净空”口径；
- e2e：合并/挖洞、辅助线、吸附开关、角度开关、墙厚双线、fit 容器、门窗放置距离；原“点中心被拒”保留。

## 6. 门禁

`vue-tsc --build` / `oxlint . && eslint .` / `vitest run` / `vite build` / `playwright test e2e/room-layout.spec.ts`。

## 7. 风险

| 风险 | 对策 |
|---|---|
| 布尔结果多环/退化 | 只接受单外环；失败不改文档；结果四舍五入 0.1 mm |
| 净空口径改变既有布置结果 | 默认墙厚 240 mm 仍能容纳原目标；用既有单测回归 |
| 吸附点“跳” | 固定优先级 + 10 px 半径 + 指示器 + 开关 |
| 画布组件继续变大 | 几何/吸附/视图拆到独立模块 |
| e2e 依赖旧坐标 | 用例改为相对墙边/新增选择器 |

## 8. 实施回填

### 8.1 九项落地（2026-11-14）

| # | 落地内容 | 主要文件 |
|---|---|---|
| 1 | 预览面板 `sticky` 跟随窗口滚动（与工具 27 一致），画布元素填满容器剩余高度；`ResizeObserver` 实测尺寸，viewBox 继续按房间包围盒自适应 | [RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue)、[RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue) |
| 2 | 绘制提示移出画布，改为画布下方 `.rl-hintbar`；比例尺留在左下 | 同上 |
| 3 | 两点辅助线：`draw-guide` 工具、`doc.guides`、按层渲染、图层开关、选中/删除；只作吸附目标 | [types.ts](src/tools/room_layout/model/types.ts)、[doc.ts](src/tools/room_layout/model/doc.ts)、[RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue) |
| 4 | 放置距离标注：门窗 ghost 标“距左右墙角 / 距相邻洞口”，楼梯/配套/柱 ghost 标“距墙”；按净空线计算 | [RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue) |
| 5 | 所有虚线改为屏幕恒定节距：`dash()` 按 `viewRect / 画布像素宽` 换算，覆盖门窗/禁布/行带/选择框/预览 | 同上 |
| 6 | 画墙三模式：替换（默认）、合并面（union）、挖洞（difference）；单外环 + 多洞；不连通/不合法直接拒绝并 toast；一次操作一条撤销 | [polygons.ts](src/tools/room_layout/model/polygons.ts)、[toolSpecs.ts](src/tools/room_layout/ui/toolSpecs.ts)、[RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue) |
| 7 | 吸附引擎：辅助线端点/线段、房间顶点/边/中点、图元角点、门窗点、网格；优先级固定；默认开、Alt 临时关；画布显示吸附框与类型 | [snap.ts](src/tools/room_layout/model/snap.ts)、[RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue) |
| 8 | 角度标注开关：每条墙边相对水平方位角，0.1°、沿边旋转、白底 | [RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue) |
| 9 | 墙厚视觉：净空轮廓**向外**生长墙厚得到结构外环，墙带 evenodd 填充；墙厚 < 2 px 退化单线；门窗通过 mask 在墙带上开口并贯穿墙厚；净面积按绘制轮廓，建筑/净面积同时显示 | [polygons.ts](src/tools/room_layout/model/polygons.ts)、[room.ts](src/tools/room_layout/engine/room.ts)、[checks.ts](src/tools/room_layout/engine/checks.ts) |

### 8.2 与计划的偏差

1. **“fit”实现方式**：调整为“元素填满容器高度 + SVG `preserveAspectRatio=meet` 自适应内容”，没有再叠加一个 fit 缩放倍率（叠加会与既有 viewBox 缩放重复，实测会把视图放大到 344 m 宽）。窗口变化由 `ResizeObserver` 驱动重新量尺寸，内容随 viewBox 自动适配。
2. **角度标注**只做了“相对水平方位角”，计划里“选中边额外显示内角”未做。
3. **吸附**未单独计算“两条辅助线交点”，只有端点、线段最近点、顶点/边/中点/角点；多线交叉处的交点吸附后续补。
4. 门窗与已有门窗/柱的重叠校验、洞与门窗冲突校验仍未做（沿用上一轮遗留）。
5. 墙厚仍为**整层一个值**；逐墙厚度、墙体实体不做。
6. 合并/挖洞结果只接受**单外环 + 多洞**；不连通、切断、洞碰墙一律拒绝；“洞中岛”由 difference 语义自然变成“未命中”被拒绝。
7. 布尔与偏移直接使用仓库已有的 `@turf/turf`（`polyclip-ts` 内核），**没有新增依赖**。
8. 墙厚偏移失败（超过半宽/自交）时退回原轮廓，并在房间 issue 里给出 `room-wall-too-thick` 或洞校验 error。

### 8.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `vue-tsc --build` | ✅ |
| `oxlint .` / `eslint .` | ✅ 0 error（仅 `selection-trace-navigation.spec.ts` 2 条历史 warning） |
| `vitest run` | ✅ 110 文件 / 1243 用例（新增 `geometry.spec.ts` 11 例：布尔、偏移、吸附） |
| `vite build` | ✅ |
| `playwright test e2e/room-layout.spec.ts`（msedge，preview 构建） | ✅ 覆盖画墙/拖顶点/手型/空格、楼层、楼梯、门窗约束、撤销重做、角度开关、辅助线、挖洞、合并面、吸附开关、JSON 导出 |

> 备注：本机 5173 端口被另一个应用的 dev server 占用（Playwright `reuseExistingServer` 会误连），本轮 e2e 用 `CI=1` 走 `vite preview`（4173）验证。

### 8.5 复盘修正（2026-11-14 晚）

用户验收后按 8 条反馈做了修正：

1. **墙厚改为向外**：净空轮廓不变，结构外环 = 净空外扩墙厚；净面积按绘制轮廓，建筑/净面积并列显示；
2. **门窗贯穿墙壁**：墙带用 `<mask>` 在每个洞口处开洞，门窗符号按墙厚铺满，标签移到房间内侧；
3. **预览跟随滚动**：`.rl-main` 改为 `position: sticky`，画布 `flex:1`，滚动时预览面板固定在视口内；
4. **标注正字**：所有文字旋转压到 −90°~90°（角度标注、墙尺寸、门窗宽度/名称）；
5. **顶点夹角**：在原有“相对水平方位角”之外，增加每个顶点的两边夹角标注（0~180°）；
6. **手型方向**：拖动改为“内容跟随指针”，左右上下不再反向；
7. **吸附可见**：hover/绘制预览也走吸附引擎，落点前显示吸附框与类型（辅助线/顶点/中点/边/网格），绘制预览跟随吸附点；
8. **正交开关**：默认关（可自由画任意方向），工具栏新增「正交」，开启后水平/垂直，按住 Shift 临时自由。

同时修正了画布高度与状态栏重叠（`min-height:0`）、e2e 门窗落点改为按顶点手柄计算。

### 8.6 修正后门禁

- `vue-tsc` ✅、`oxlint`/`eslint` ✅ 0 error；
- `vitest run` ✅ 110 文件 / 1243 用例；
- `vite build` ✅；
- `playwright e2e/room-layout`（msedge + preview）✅。

### 8.7 布局与操作区三轮修正（2026-11-15）

前两版先做过“全屏冻结”和“浮动跟随”，验收都不理想；最终按工具 27 的结构改为 **workbench 内 sticky（方案 A）**：

- 页面恢复正常文档流，左右两栏没有内部滚动条，说明条文与页脚可见；
- `.rl-main` 改回 `position: sticky; top: 4.5rem`，高度 `calc(100dvh - 5.25rem)`：预览高度跟随窗口（720 屏 636px、888 屏 804px），**滚动到粘住后正好占满头部以下的可用视口**；代价是首屏底部会超出窗口约 110px，滚一下即完整；
- 给 `.rl-grid` 增加 `min-height: calc(100dvh + 6rem)` 作为粘附行程：预览先粘在头部下方，到网格底部停住；网格之后才是公共图签条，所以不会被遮挡；
- 删除浮动跟随的 JS（滚动监听、占位 slot、图签边界计算、预览高度重算），回到纯 CSS；
- **压缩预览周边条提高画布高度**：
  - 工具栏工具行改为单行、可横向滚动；图层开关单行；
  - 撤销/加层/复制轮廓/矩形预设/清空等收进工具栏“操作 ▾”下拉（绝对定位展开，不占高度）；
  - 工具提示并入状态栏首项（超长省略），状态栏单行不换行；
  - 页面上半部压缩：标题/副标题字号、警示条内边距、页面留白；
  - 效果：720 屏画布 231px → **405px**，预览总高 480 → 512px，首屏仍完整；
- 保留：右栏 280px（窄屏 250px）、左栏 220px、选中项卡片 sticky；
- 代价：网格底部会多出一段空白（当前约 200px）用于提供粘附行程；后续左/右栏内容变长或调小 `min-height` 会减少空白；
- ≤1050px 单列布局下关闭 sticky、取消最小高度。

### 8.8 画布渲染修正（2026-11-15）

反馈“重画后某些窗口大小下墙厚/网格显示不出来”，定位到两个根因：

1. **墙带被 mask 裁掉**：`<mask>` 只设了 `maskUnits=userSpaceOnUse`，没给 mask 的 `x/y/width/height`，默认区域是百分比，在天花板/画布比例变化时会裁掉大半个墙带，表现为“只有部分墙显示/完全不显示”。修正：mask 区域显式设为与 `maskRect` 一致（场景 bbox + 余量），洞口黑块仍在区域内。
2. **viewBox 与画布比例不一致**：`baseView` 直接用房间包围盒的宽高比，画布比例不同时 `preserveAspectRatio=meet` 会留出 letterbox 白边，看起来像“网格缺一块”。修正：`baseView` 按 `canvasSize` 的宽高比扩展（短边补长），viewBox 与画布同比例，网格/背景铺满整个画布。

其他渲染检查：

- 尺寸标注、门窗、角度、辅助线、草稿预览都基于世界坐标或 SVG 变换，随 viewBox 修正一并恢复；
- 墙带即使偏移失败退回单线，也不会再出现“整段消失”；
- SVG/PNG 导出使用自己的 viewBox，不受画布比例影响，无需改动。

验证：用 6 点 L 形房间在 1903×888 下复现，修正后网格 49 条铺满画布、墙带四周完整。

### 8.9 遗留

- 选中边的内角标注；
- 辅助线交点吸附、门窗/柱重叠校验；
- 逐墙厚度、墙体实体、门窗打断墙线；
- 触屏双指、框选/多选、对齐吸附；
- 合并/挖洞的“预览结果面”（当前闭合后才计算并提示成功/失败）。

