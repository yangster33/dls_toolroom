# 2026-11-17 · 工具 28 · 门窗符号与测量工具 Plan（第 4 轮，5 项）

- 上游：[`2026-11-17-tool28-canvas-ux-round3-plan.md`](./2026-11-17-tool28-canvas-ux-round3-plan.md)
- 状态：已实施（回填见 §7）
- 目标：把门窗从"一个矩形标记"升级为带类型与开向的建筑符号，补尺子/量角器，比例尺与指北针归位，修步长下拉挡字，角度标注改成带圆弧的智能大小
- 非目标：门窗编号表/门表统计、门洞剖面、导出图例（本轮只保证画布与预览；导出沿用现有门窗矩形）

## 0. 五项与默认口径

| # | 项 | 默认口径 |
|---|---|---|
| 1 | 门窗类型与开向 | 门 4 型（单开/双开/卷帘/滑动）+ 窗 3 型（推拉/平开/固定）+ 外墙洞；开向 = 合页侧（左/右）+ 朝内/朝外；单开/双开/平开画 90° 开启弧 + 门扇线，其余画线性符号 |
| 2 | 尺子 / 量角器 | 放在「选择 / 手型」旁的模式组；尺子两点测距（距离 + 方位角），量角器三点测夹角（0–180°）；结果只在画布显示，不入文档，Esc/切工具清空 |
| 3 | 比例尺与指北针 | 比例尺回左下边边（视图控件上方）；右下角指北针，默认上方为正北，点击后在角落弹出角度调节（±15°/±90°/复位） |
| 4 | 步长下拉 | 自定义箭头（`appearance: none` + 内联 SVG 背景），右侧留 padding，文字不再被图标压住 |
| 5 | 角度标注 | 顶点内角画圆弧（屏幕恒定半径）+ 屏幕字号文字；边方位角保留文字并改屏幕字号 |

## 1. 门窗类型与开向（问题 1）

### 1.1 模型

`OpeningKind` 扩展（旧值 `door` / `window` 在归一化时映射到默认子类型，保证老文档可读）：

| 值 | 含义 | 符号 |
|---|---|---|
| `door-single` | 单开门 | 门洞 + 90° 开启弧 + 门扇线 |
| `door-double` | 双开门 | 门洞 + 两扇半宽 90° 弧 |
| `door-rolling` | 卷帘门 | 门洞 + 三条斜线（卷帘） |
| `door-sliding` | 滑动门 | 门洞 + 错位滑轨线 + 箭头 |
| `window-sliding` | 推拉窗 | 门洞 + 两条平行错位线 |
| `window-casement` | 平开窗 | 门洞 + 开启弧（无门扇线） |
| `window-fixed` | 固定窗 | 门洞 + 中间分隔线 |
| `feeder-window` | 外墙洞 | 沿用矩形 + 虚线 |

`OpeningItem` 增加：

- `swing?: 'left' | 'right'`：合页侧（沿墙方向看），默认 `left`；
- `side?: 'in' | 'out'`：朝房间内 / 朝外开，默认 `in`（由洞口法线与房间质心判定内外）。

### 1.2 绘制

- 统一函数 `openingSymbol(opening, thickness)`（画布与预览共用）：
  - 洞宽、墙厚是真实尺寸（世界单位）；
  - 弧半径 = 洞宽（双开为半宽），弧线宽、门扇线宽、虚线节距走屏幕常量；
  - `side` 决定弧朝墙内还是墙外，`swing` 决定合页在洞口的哪一端。
- 属性面板：门型下拉（8 型分组显示）、合页侧（左/右）、开启方向（内/外）；非开启类（卷帘/滑动/固定/外墙洞）隐藏开向控件。
- 放置参数面板：门/窗工具仍按默认型放置，放完在右侧改型。

## 2. 尺子与量角器（问题 2）

- `ToolMode` 增 `'measure'`、`'measure-angle'`，`toolSpecs` 增加两条（group `view`），模式组按钮变为「选择 / 手型 / 尺子 / 量角器」。
- 画布状态 `measure`：
  - 尺子：第一次点记录起点，第二次点成段，显示长度（屏幕字号）+ 方位角；再点开始新测量；Esc / 切工具清空。
  - 量角器：三点（A、顶点 B、C）→ 显示夹角（0–180°）与圆弧（屏幕恒定半径）+ 顶点标记。
- 仅会话级，不写入 `LayoutDoc`，导出不含；吸附沿用 `snapAt`。

## 3. 比例尺与指北针（问题 3）

- 比例尺回到左下 `(0.03, 0.86)`，位于 HTML 视图控件（`− + | 适应`）上方，两者不重叠。
- 指北针：
  - `LayoutDoc.northAngle: number`（度；0 = 图纸上方为正北，顺时针为正），`normalizeDoc` 兜底 0；
  - 画在右下 `(0.94, 0.93)`：外圈圆 + 双色指针 + “N”，半径/线宽/字号全屏幕常量；
  - 点击指北针 → `emit('pick-north')`，页面在画布右下弹出小面板：角度输入、`−15° / +15° / −90° / +90° / 复位`；改动进撤销栈（标签「转指北针」）。

## 4. 步长下拉（问题 4）

`.grid-select` 改 `appearance: none`，右侧 `padding-right: 1.1rem`，用内联 SVG 三角作背景（`background-position: right .28rem center`），并给 select 一个固定最小宽度。

## 5. 角度标注（问题 5）

`angleLabels` 改为两类输出：

- **顶点内角**：`{ kind: 'arc', arc: { cx, cy, r, from, to }, text }`——半径 `screen.px(18)`、文字在角平分线 `screen.px(26)`、字号 `screen.px(11)`；弧从一条邻边扫到另一条邻边，明确"是哪两条边之间的角"。
- **边方位角**：`{ kind: 'text', text, angle }`，字号 `screen.px(10)`，位置沿外法线 `screen.px(10)`。

弧用 SVG `<path d="M ... A r r 0 large sweep ...">`，`large` 由内角是否 > 180° 决定（内角恒 ≤ 180°，取 `large=0`）。

## 6. 提交与门禁

每条一个自解释 commit，只 `git add` 本批文件；门禁：`oxlint`、`eslint`、`vue-tsc --build`、`vitest run`、`vite build`、`playwright e2e/room-layout.spec.ts`。

## 7. 实施回填

（实施完成后回填：落地表、偏差、门禁、浏览器实测）

### 7.1 五项落地

| # | 落地 | 主要文件 | commit |
|---|---|---|---|
| 1 | 门窗 8 型 + `swing` / `side`；`openingSymbol()` 纯函数几何；`OpeningSymbol.vue` 供画布与预览共用；属性面板分 optgroup 并显示合页/开向 | [types.ts](src/tools/room_layout/model/types.ts)、[levels.ts](src/tools/room_layout/model/levels.ts)、[doc.ts](src/tools/room_layout/model/doc.ts)、[openingSymbols.ts](src/tools/room_layout/model/openingSymbols.ts)、[OpeningSymbol.vue](src/tools/room_layout/canvas/OpeningSymbol.vue) | `d377a0f` |
| 2 | 尺子 / 量角器：`measure` 状态 + 屏幕字号读数 + 圆弧；模式组扩到四件 | [measure.ts](src/tools/room_layout/model/measure.ts)、[toolSpecs.ts](src/tools/room_layout/ui/toolSpecs.ts)、RoomCanvas/Page | `1ad121a` |
| 3 | 比例尺回左下 `(0.03, 0.86)`；右下指北针（`northAngle` + 点击调节面板） | [doc.ts](src/tools/room_layout/model/doc.ts)、RoomCanvas/Page | `eb0cb1e` |
| 4 | 步长下拉 `appearance: none` + 内联 SVG 箭头 + 右侧 1.05rem 内边距 | [CanvasToolbar.vue](src/tools/room_layout/ui/CanvasToolbar.vue) | `16f6986` |
| 5 | 角度标注：顶点内角画屏幕圆弧 + 角平分线文字；边方位角改屏幕字号 | RoomCanvas.vue | `0d5b7a5` |

### 7.2 与计划的偏差

1. **弧用折线近似**（`arcPolyline`，24 段）而不是 SVG `A` 命令：局部坐标下 `sweep-flag` 依 y 轴方向容易写反，折线在小半径下视觉无差别且便于单测。
2. **门窗符号的局部坐标**定为 `+x 沿墙、+y 朝外`，与 `openingFrame` 的 `sign * normal` 一致；面板只覆盖 `y ∈ [0, thickness]`，墙洞遮罩仍用原来的 `openingCutoutPoints`。
3. **双开门**用"两条弧 + 两扇半宽"实现，`swing` 字段对双开门只影响箭头/无实际差异（两扇对称），属性面板仍显示以便后续扩展子母门。
4. **测量结果不入文档**：切换工具或 Esc 即清空，导出图不含测量线（计划口径）。
5. **指北针面板**从右下角上移到 `bottom: 7rem`，否则会盖住罗盘本身；角度改动进撤销栈，标签「转指北针」。
6. **角度标注**仍同时显示"边方位角"和"顶点内角"两种文字，矩形房间看起来较密；如需更清爽可给方位角单独加开关（本轮未做）。
7. 导出（`export.ts` / `planSvg.ts`）本轮未接入门窗类型与指北针，仍按原样式出图——已在非目标里声明。

### 7.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `oxlint .` | ✅ 0 warning / 0 error |
| `eslint .` | ✅ 0 error（2 条历史 warning：`e2e/selection-trace-navigation.spec.ts`） |
| `vue-tsc --build` | ✅ |
| `vitest run` | ✅ 119 文件 / 1330 用例（room_layout 15 文件 / 126 例；新增 openingSymbols 9 例、measure 10 例） |
| `vite build` | ✅ 5.26 s |
| `playwright test e2e/room-layout.spec.ts` | ✅ 连跑 2 次通过（6.7 / 6.6 s） |

### 7.4 浏览器实测（1500×900）

- 门窗：底墙放门 → 单开门（1 面板 + 1 弧 + 1 门扇线）；切双开门 → 2 弧 2 扇；类型下拉 8 项分三组，选中后出现「合页侧 / 开向」；
- 尺子：两点显示 "3.49 m · 13.2°"；量角器三点显示 90.0° 并画弧；Esc 后测量点清零；
- 指北针：点击罗盘弹出面板，`+90°` 后指针 `rotate(90 …)`、撤销「转指北针」；比例尺回到左下（x≈480），罗盘右下（x≈1143）；
- 步长下拉："100 mm" 完整显示，箭头不再压字；
- 角度：矩形四角各一条小弧 + 90.0°，四条边方位角沿边显示；缩放后文字屏幕高度保持 16 px。
