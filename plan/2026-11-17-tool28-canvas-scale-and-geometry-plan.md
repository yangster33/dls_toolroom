# 2026-11-17 · 工具 28 · 画布尺度与几何编辑升级 Plan（7 项）

- 上游：[`2026-11-14-tool28-geometry-ux-plan.md`](./2026-11-14-tool28-geometry-ux-plan.md)
- 状态：已实施（回填见 §10）
- 目标：修掉画布"缩放不稳定、标注不像工程图、视图自己跳、吸附粒度随缩放漂移、墙只能拖顶点、墙不可选"这六类问题，并把工具栏里意义不明的「操作 ▾」收敛掉
- 非目标：逐墙厚度（per-edge wallThickness）、墙体接头/墙体实体、框选多选、触屏手势、3D、导出图框改版

## 0. 七项与默认口径

| # | 项 | 默认口径 |
|---|---|---|
| 1 | 虚线缩放一致 | 屏幕恒定型图元统一 `vector-effect="non-scaling-stroke"` + **屏幕像素常量** dasharray；世界坐标型图元不叠 `non-scaling-stroke`，改用 `px()` 补偿。二选一，禁止混用 |
| 2 | 工程标注 | 尺寸线 + 两端**延长线**（越过尺寸线 3 px）+ **箭头** + 文字；偏移/箭头/文字间距全部屏幕像素；内凹边按法线聚类分层 |
| 3 | 设施距离标注 | 与 §2 共用同一套标注图元；数据源=洞口↔墙角/洞口↔洞口、设备↔墙、设备↔设备净距；交互期只标"选中/悬停/拖动"的项，静态全量只在导出时出现 |
| 4 | 工具栏「操作 ▾」 | 删除该下拉；楼层类（加层/复制轮廓）归左栏楼层卡，清空类归阶段操作区，撤销/重做只留页头 |
| 5 | 视图基准冻结 | 视图基准 `frozenBase` 只在「首次挂载 / 切换楼层 / 显式适应 / 导入换文档」时刷新；改墙厚、拖顶点、加图元不改 zoom/pan；内容越界只在状态栏提示 |
| 6 | 网格分辨率 | `snapGrid`（用户设定：50/100/200/300/600/1000 mm，默认 100）与 `renderGrid`（`snapGrid×1/2/5/10`，按屏幕 8–40 px 选档）分离；吸附半径按屏幕像素 |
| 7 | 墙边拖拽 + 顶点/边选择 | 拖边：该边方向不变、相邻边只延伸/缩短（直线求交）；选择集升级为 `item / edge / vertex` 三类，可选中、可高亮、可在右栏改属性 |

## 1. 屏幕尺度层（问题 1、2、3 的公共基础）

### 1.1 现状与实测

- `RoomCanvas.vue` 里两种虚线写法并存：
  - CSS 字面量 + `non-scaling-stroke`（`.guide-line`、`.preview-opening`、`.preview-handle` 等）；
  - `dash(v, g)` 把长度乘 `scale`（`viewRect.w / 画布像素宽`）再喂给同样带 `non-scaling-stroke` 的元素（`.preview-rect`、`.preview-outline`、`.selection-rect`、`.keepout-rect`、`.row-rect`、`.draft-line`、`.dim-line.is-preview`）。
- Chromium 147 逐像素实测（`.tmp/dash-test/measure.mjs`，三种 `viewBox` 倍率下量虚线段长）：

| 写法 | 1× | 2× | 4× | 结论 |
|---|---|---|---|---|
| `nss` + `"8 5"` 常量 | 8 px | 8 px | 8 px | 稳定 |
| `nss` + `dash()×scale` | 8 px | 4.5 px | 5.4 px | 反向漂移 |
| 无 `nss` + `"8 5"` | 8 px | 16 px | 32 px | 随缩放变长变粗 |

  即：`non-scaling-stroke` 只把**线宽**锁在屏幕空间，`stroke-dasharray` 按屏幕像素解释；再乘 `scale` 就成了反向补偿。缩小视图时段长可达上百 px，比柱边/楼梯边还长 → **整条边渲染成实线**；放大时段长缩到 2 px → 看着像点线。这正是"预览图放大是虚线、缩小是实线"的来源。

### 1.2 落法

- 新增 `canvas/screenScale.ts`：`ScreenSpace { px, dash, hitWidth }` 纯函数族，`px(n) = n × scale`，`dash(a,b)` 产出屏幕常量字符串；`scale` 取 `viewRect.w / 画布像素宽`，并对 `画布未测量` 做下限保护（≥ 0.02）。
- 画布内约定：
  - **屏幕恒定**图元：`non-scaling-stroke` + `dashScreen()` 常量；线宽、虚线、手柄半径、命中带全部走这一层；
  - **世界坐标**图元：不写 `non-scaling-stroke`，几何尺寸走 `px()`（本项不新增此类，仅约束既有）。
- 清理既有偏差：`.opening-feeder-window .opening-marker` 的 `60 40` 收到屏幕 8/5；`.preview-tray-line` 补 `non-scaling-stroke`；`dash()` 保留为兼容 API 但改为常量输出，禁止再乘 `scale`。
- 守护：`__tests__/screenScale.spec.ts` 断言 `dash()` 输出与缩放无关；`__tests__/canvasScaleGuard.spec.ts` 扫描 `RoomCanvas.vue` 源码，出现 `dasharray` 字面量必须与 `non-scaling-stroke` 同时出现，反之亦然（白名单列明例外）。

## 2. 视图基准冻结（问题 5）

### 2.1 现状

`engine/room.ts` 的 `bbox` 取**外扩墙厚后的外轮廓** → `RoomCanvas.vue` 的 `baseView` 依 bbox + 画布宽高比重算 → `viewRect` → `viewBox` 全程派生。因此改墙厚、拖顶点、加柱、生成设备、侧栏折叠都会重排视图；`wallThickness × scale ≥ 2 px` 的墙带阈值还会在跨界时从"填充墙带"跳成"单线墙"。

### 2.2 落法

- `canvas/useViewport.ts` 增加冻结语义：`base` 只在 `fit()` / 切楼层时重算；宽高比变化只做校正，不改 zoom/pan 中心。换文档由父组件在导入成功后显式 `fit()`（不能 watch `props.doc`，见 §10.2 偏差 1）。
- `RoomCanvas.vue` 用 `docKey = levelId + levels.length` 与 `fit()` 触发 `freeze`；`ResizeObserver` 只走 `reflow`。
- 新增 `contentOverflow` 计算并 `emit('overflow', boolean)`；页面状态栏显示"内容超出视口 · 点适应"。
- 墙带阈值 `2 px → 1.2 px`，减少跨界跳变。
- 纯函数抽到 `canvas/viewMath.ts`：`fitBase(bbox, aspect)`、`aspectAdjusted(base, aspect)`，配单测。

## 3. 网格分辨率与吸附（问题 6）

- `snapGrid` 存 `localStorage`（`dls.room_layout.snapGrid.v1`），由 `ui/useViewPrefs.ts` 管理；工具栏加下拉（50/100/200/300/600/1000）。
- `renderGridStep = snapGrid × pickFactor(snapGrid, pxPerUnit)`，`pickFactor` 从 `[1,2,5,10]` 里取使屏幕间距最接近 24 px 的档；主网格线 = 5×。
- `snapAt()` 的 `gridStep` 改用 `snapGrid`（与缩放解耦）；吸附半径 `max(8 px, 6 px 距离) × pxPerUnit`，全屏幕尺度。
- 纯函数 `model/grid.ts`：`pickRenderFactor(snapGrid, pxPerUnit)`；单测覆盖 50…1000 与多种缩放。

## 4. 工程标注与距离标注（问题 2、3）

- 新增 `model/dimensions.ts`：`linearDimension(spec)` → `{ extension: [Line, Line], line: Line, arrows: [Polygon, Polygon], text: { at, angle, anchor } }`；参数含 `px` 回调、`offset`、`arrowSize`、`textGap`、`beyond`（延长线越出量），全部屏幕像素。
- `RoomCanvas.vue` 的 `buildWallDimensions` 改为薄封装；`overall` 总尺寸同源；箭头按附着点法线/切线手算三角，不给 `<marker>`（`markerUnits` 在 `non-scaling-stroke` 下换算易出错）。
- 内凹边分层：按边法线与质心关系分「外侧簇 / 内侧簇」，同簇共用基线偏移，簇间 `offset += 2.2 × textHeight`。
- 距离标注：`distanceLabels` 升级为 `distanceDimensions`，覆盖洞口↔墙角、洞口↔洞口、设备↔墙、设备↔设备净距（净距取 `engine/checks.ts` 的既有判定与 `nearestWallEdge`）；显隐规则：`selection / hover / drag` 命中项才画，`showDimensions` 关闭时全隐。
- 单测：`__tests__/dimensions.spec.ts`（延长线长度、箭头朝向、文字不压线、凹角分层）。

## 5. 墙边拖拽（问题 7a）

- 新增 `model/edgeDrag.ts`：`stretchEdge(outline, index, distance) → { outline, ok, reason? }`。
  - 新边与原边平行；`A' = line(prevEdge) ∩ line(offset(edge))`、`B' = line(nextEdge) ∩ line(offset(edge))`；
  - 方向保持：相邻边所在直线不变，因此相邻边只变长/变短；
  - 退化：相邻边与原边平行 → `ok:false`；结果零长/自交 → `ok:false`；
  - `minLength` 保护（默认 300 mm）。
- 画布：`DragState` 增 `{ type:'edge', index, distance }`；边命中层用透明粗线（屏幕 12 px，`pointer-events="stroke"`），cursor `ns/ew-resize` 按边方向；拖动走既有 `previewOutline`；`Shift` 正交（只沿法向），松手 `emit('commit-edge', { index, outline })`；`Esc` 取消。
- 页面：`commitEdge` → `patchActiveOutline` 整体替换，撤销标签「拖墙边」；门窗/柱随之重投影（`openingsOnLevel` / `clampOpeningOnWall` 已支持）。
- 单测：矩形内缩/外扩、斜边、凹多边形、平行相邻边、自交拒绝、最小长度。

## 6. 顶点 / 边选择与属性（问题 7b）

- 选择编码：保持 `selection: string`，新增前缀命名空间 `#edge:<i>` / `#vertex:<i>`（既有元素 id 不含 `#`），`model/selection.ts` 提供 `encodeEdge/decodeSelection/isPartRef`。
- 画布：
  - 顶点命中（`r = 12 px`）→ 选中顶点；边命中（带宽 12 px，排除距顶点 12 px 内）→ 选中边；命中优先级 顶点 > 边 > 图元 > 空白；
  - 选中边：加粗描边 + 两端方块 + 相邻边淡高亮；选中顶点：实心圆 + 相邻边淡高亮；
  - `hover` 单独状态（同色系 30% 透明度），与 `selection` 区分。
- 页面：`SelectedEntity` 增 `{ type:'edge'; index; length; angle }` / `{ type:'vertex'; index; point }`；「选中项」卡片加分支：
  - 边：长度（输入 → 沿方向伸缩，等价 `stretchEdge` 平移一端）、方向角（绕起点旋转，保持相邻边延伸）、插入顶点、删除边（≥3 保护）、墙厚（**写整层**，标注"整层属性"）；
  - 顶点：X/Y、内角（只读）、删除、相邻边长度（只读）。
- 「房间顶点/边长」表与画布双向联动（行 hover → 画布高亮，点击行 → 选中）。
- 单测：`__tests__/edgeSelection.spec.ts`（编码往返、属性更新几何、最小边保护）；e2e 补选中边/顶点与属性修改。

## 7. 工具栏清理（问题 4）

- 删除 `RoomLayoutPage.vue` 的 `preview-menu`（`操作 ▾`）与其样式/引用；「加层 / 复制 1F 轮廓」并入左栏楼层卡；「矩形预设 / 清空门窗楼梯 / 清空柱禁布」只留阶段操作区；撤销/重做只留页头。
- `CanvasToolbar` 的 `actions` 插槽保留（后续需要时再用），但不再有默认内容。

## 8. 提交与门禁

- 每个批次一个自解释 commit（`fix(room-layout): …` / `feat(room-layout): …`），只 `git add` 本批文件。
- 门禁：`npm run lint:check`、`vue-tsc --build`、`vitest run`、`vite build`；e2e 视本机环境跑 `room-layout.spec.ts`。

## 9. 风险与对策

| 风险 | 对策 |
|---|---|
| 冻结视图与"改完尺寸自动适应"的既有习惯冲突 | 状态栏「适应」+ `F` 快捷键；越界提示；e2e 断言改为"改尺寸后 viewBox 不变" |
| 屏幕常量与导出图面尺度混淆 | 画布层用 `ScreenSpace`；导出层 `export.ts` 另算，互不复用同一常量 |
| 边拖拽在凹多边形/斜边上退化 | 纯函数先返回 `ok:false`，画布不改几何并 toast；单测覆盖 |
| 选择集前缀与既有 id 冲突 | 前缀用 `#`，`makeId` 生成的 id 不含 `#`；`decodeSelection` 统一解析 |
| 标注堆叠 | 只标命中项 + 分层偏移 + 文字翻正；数量上限 12 条 |
| RoomCanvas/RoomLayoutPage 继续膨胀 | 几何/尺度/标注/拖边拆到 `model/*` 与 `canvas/*` 独立模块 |

## 10. 实施回填

### 10.1 七项落地（2026-11-17）

| # | 落地内容 | 主要文件 | commit |
|---|---|---|---|
| 1 | 屏幕尺度层：`px()`/`dash()`/`hit()`，`dash()` 只返回屏幕常量；`preview-tray-line` 补 nss 并把线宽从 120 世界单位改为 2.5 屏幕 px；外墙洞 60/40 收到 8/5；墙带阈值 2 px → 1.2 px；新增源码守卫测试防混用回归 | [screenScale.ts](src/tools/room_layout/canvas/screenScale.ts)、[RoomCanvas.vue](src/tools/room_layout/canvas/RoomCanvas.vue)、[canvasScaleGuard.spec.ts](src/tools/room_layout/__tests__/canvasScaleGuard.spec.ts) | `dfce317` |
| 2 | 视图基准冻结：`contentBoxOf` / `withAspect` / `contentOverflows` 纯函数；`freezeBase()` 只在挂载、切层、适应（按钮或 F）、导入后调用；越界改状态栏"内容超出视口 · 适应" | [viewMath.ts](src/tools/room_layout/canvas/viewMath.ts)、[viewMath.spec.ts](src/tools/room_layout/__tests__/viewMath.spec.ts)、RoomCanvas/Page | `c86fbcf`、`0874bba` |
| 3 | 网格分辨率：`snapGrid`（50/100/200/300/600/1000，默认 100，localStorage）与渲染倍数 {1,2,5,10} 分离；吸附步长与半径都按屏幕/用户设定，不再随缩放漂移 | [grid.ts](src/tools/room_layout/model/grid.ts)、[useViewPrefs.ts](src/tools/room_layout/ui/useViewPrefs.ts)、[CanvasToolbar.vue](src/tools/room_layout/ui/CanvasToolbar.vue) | `1136fce` |
| 4 | 工程标注：`linearDimension` 产出尺寸线 + 延长线 + 实心三角箭头 + 翻正文字；`DimensionShape.vue` 三种色调；墙段/总尺寸/预览/净距共用；标注带（屏幕 80 px）保证不被裁；文字按屏幕 11 px | [dimensions.ts](src/tools/room_layout/model/dimensions.ts)、[DimensionShape.vue](src/tools/room_layout/canvas/DimensionShape.vue)、[dimensions.spec.ts](src/tools/room_layout/__tests__/dimensions.spec.ts) | `fb1880e` |
| 5 | 墙边拖拽：`stretchEdge` 直线求交（相邻边角度不变）；边命中层屏幕 10 px；拖动吸附 snapGrid；退化拒绝并 toast；`commit-edge` 一次撤销 | [edgeDrag.ts](src/tools/room_layout/model/edgeDrag.ts)、[edgeDrag.spec.ts](src/tools/room_layout/__tests__/edgeDrag.spec.ts) | `7cd4c83` |
| 6 | 顶点/边选择：`#edge:i` / `#vertex:i` 编码；画布选中高亮、顶点表与边长表双向联动；右栏边属性（长度/方向/墙厚）、顶点属性（X/Y/内角/邻边）、插点/删边/删点 | [selection.ts](src/tools/room_layout/model/selection.ts)、[selection.spec.ts](src/tools/room_layout/__tests__/selection.spec.ts) | `0874bba` |
| 7 | 工具栏清理：删除「操作 ▾」及其样式与引用；楼层操作归楼层卡、清空归阶段操作区、撤销/重做归页头 | [RoomLayoutPage.vue](src/tools/room_layout/RoomLayoutPage.vue) | `d23fda6` |
| 8 | 距离标注：门窗预览到左右墙角/相邻洞口（沿墙、三层偏移）、矩形预览到最近墙、选中项到最近墙 + 最近邻居净距，最多 12 条 | RoomCanvas.vue | `fb1880e` |

### 10.2 与计划的偏差

1. **视图冻结不能 watch `props.doc`**：`useRoomLayoutDoc.update()` 每次编辑都产生新文档对象，按引用 watch 等于"改一笔就重排视图"（实施中先按原计划写，e2e 立刻复现失败）。改为只在挂载、`levelId` 变化、`fit()`、导入成功后冻结；`onFileChange` 导入成功时显式 `canvasRef.fit()`。
2. **矩形房间的分段标注**：原计划"矩形时只画总尺寸"，实施后改为"与包围盒某条边重合（长度+位置都对上）的墙段跳过标注"。这样矩形仍只有总尺寸，而梯形会自动省略上/下/左/右重合边、只标斜边，比一刀切更贴近工程图。
3. **总尺寸只画宽、深两条**（上、左），右侧/下侧不重复；标注带按屏幕 80 px 预留。
4. **设备间净距**只对"选中项 + 最近邻居"计算（`gapBetween` 轴对齐判定，上限 6000 mm），没有做全量两两净距，避免满屏尺寸线。
5. **墙厚仍是整层属性**：选中边面板里的"墙厚"直接写 `Level.wallThickness`，per-edge 墙厚与墙体实体仍未做（沿用 `2026-11-14-tool28-geometry-ux-plan` §8.2 的结论）。
6. **拖边的约束**：实现了沿法向平移 + 吸附 snapGrid + Alt 关闭吸附；原计划里的"Shift 正交通道"未单独实现（边本身只有一个自由度，正交意义有限）。
7. **标注文字尺度**：画布内已按屏幕 11 px（总尺寸 12.1 px）；导出（`export.ts`）仍走原来的图面 mm 口径，本轮未改导出层。
8. **顶点命中半径**仍是 `max(120 mm, viewW/60)`（世界单位），未改成纯屏幕像素；边命中带宽已改屏幕 10 px。
9. **e2e 选择器**：`.dim-text.is-preview` 随组件化改名为 `.dim-text.dim-preview`，并新增"点边 → 拖边 → 改长度 → 点顶点"链路。

### 10.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `oxlint .` | ✅ 0 warning / 0 error（424 文件） |
| `eslint .` | ✅ 0 error（2 条历史 warning：`e2e/selection-trace-navigation.spec.ts` 的 waitForTimeout / conditional） |
| `vue-tsc --build` | ✅ |
| `vitest run` | ✅ 119 文件 / 1310 用例（room_layout 13 文件 / 106 例，新增 5 个 spec） |
| `vite build` | ✅ 11.69 s |
| `playwright test e2e/room-layout.spec.ts` | ✅ 8.0 s（复用 5173 dev server） |

### 10.4 浏览器实测（1500×900）

- 虚线：`nss + 常量` 在 1×/2×/4× 下段长恒为 8 px（像素测量脚本 `.tmp/dash-test/measure.mjs`）；
- 视图：改墙厚 240 → 400，`viewBox` 完全不变（`viewBoxFrozen: true`）；
- 标注：矩形显示 12.00 / 8.00 总尺寸，梯形显示两条斜边 10.47 / 6.99 与总尺寸，箭头、延长线、文字都在标注带内；
- 拖边：上边下移 1500 mm（吸附 100 mm 网格），左右竖边 8.00 → 6.50 m，上边仍 12.00 m；
- 选择：点边 → 右侧"P1→P2 · 墙边"，改长度 9 m 后顶点表 P2.x = 9000；点顶点 → "P2 · 墙顶点"，内角/邻边只读显示，画布与表格同时高亮。

### 10.5 后续可做

- per-edge 墙厚覆盖（模型 + 墙带渲染 + 洞口遮罩）；
- 标注避让（文字与线/相邻标注的碰撞检测）与"书房/机房"图面口径的导出层切换；
- 边拖拽的多选/对齐（拖一条边吸附到其它边的延长线）；
- 轴网（`RESERVE(step7)`）与墙边拖拽的联动。
