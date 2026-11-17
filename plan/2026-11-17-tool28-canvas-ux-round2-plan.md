# 2026-11-17 · 工具 28 · 画布交互与版式修正 Plan（第 2 轮，7 项）

- 上游：[`2026-11-17-tool28-canvas-scale-and-geometry-plan.md`](./2026-11-17-tool28-canvas-scale-and-geometry-plan.md)
- 状态：已实施（回填见 §8）
- 目标：把上一轮遗留的"标注朝向不稳定、绘制过程看不到尺寸、右栏跟滚、标尺字号随缩放、工具栏拥挤、左右栏过宽"收敛掉
- 非目标：导出层图面口径、per-edge 墙厚、多选、移动端布局

## 0. 七项与默认口径

| # | 项 | 默认口径 |
|---|---|---|
| 1 | 垂直标注朝向 | 一律**逆时针 90°**（`readableAngle` 让 +90° 归到 -90°，即 90° 区间取左开右闭 `[-90, 90)`） |
| 2 | 合并面/挖洞绘制预览 | 多边形工具（画墙/合并面/挖洞）绘制中统一显示当前段"长度 · 角度"，闭合前可见 |
| 3 | 右侧选中项固定 | 右栏整体 sticky（top 4.5rem + `max-height: calc(100dvh - 5.25rem)` + 内部滚动），"选中项"卡片不再各自 sticky |
| 4 | 比例尺文字 | 字号与白底描边按屏幕像素换算，缩放视图时不变；刻度线长、文字偏移同源 |
| 5 | 工具栏分层 | 第一排只留绘制工具；「选择 / 手型」下沉到第二排作为模式组 |
| 6 | 左下视图操作分类 | 缩放 `− +` 与 `适应` 移到画布左下浮动条，分成「缩放」「视图」两组并加分隔与 aria-label |
| 7 | 左右栏收紧 | 左 220 → 200 px，右 280 → 248 px，卡片内边距与字号各降一档 |

## 1. 标注朝向（问题 1）

`model/dimensions.ts` 的 `readableAngle` 把角度压到可读区间。原实现保留 +90°，导致竖直边朝下时文字顺时针 90°、朝上时逆时针 90°，同一条竖墙两侧方向相反。

改为 `while (angle >= 90) angle -= 180`：+90° → -90°，-90° 不变，其余仍在 `[-90, 90)`。角度标注（`angle-text`）与尺寸标注共用该函数，一并统一。

单测补：90 / 90.0 / 89.9 / 91 / -90 / 270 六个边界。

## 2. 合并面与挖洞的绘制预览（问题 2）

`draftSegment` 目前只对 `draw-room` 生效。改为所有 `isPolygonTool`（画墙 / 合并面 / 挖洞）都显示当前段长度与角度；`draft-line`、顶点手柄、闭合判定（点回首点/双击/回车）已按工具分派，无需改动。

## 3. 右侧栏固定（问题 3）

现状：`.selection-card` 自身 `position: sticky`，但父容器 `.rl-right` 是普通流元素、高度随内容，sticky 的滑动行程被父容器高度限制，滚动到底后卡片跑出视口（实测 scrollY 833 时 top = -125）。

改为：`.rl-right` 整体 sticky（`top: 4.5rem`、`max-height: calc(100dvh - 5.25rem)`、`overflow-y: auto`、`align-self: start`），删除 `.selection-card` 的 sticky。左栏保持普通流（内容短，跟滚无碍）。

## 4. 比例尺（问题 4）

`.dim-text.is-scale` 字号是 220 世界单位，缩放视图时字会变大变小；文字偏移 130、刻度半长 80 同样是世界单位。

改为：字号 `screen.px(11)`、白底描边 `screen.px(3)`、文字偏移 `screen.px(9)`、刻度半长 `screen.px(4)`；比例尺整体上移一点（`h * 0.9`），给左下视图控件让位。

## 5. 工具栏分层（问题 5、6）

- `CanvasToolbar` 把工具列表拆成两类：`select` / `pan` 归「模式组」放第二排左侧，其余绘制工具留第一排；
- 把 `− / + / 适应` 从工具栏移除（emit 保留）；
- `RoomLayoutPage` 在画布左下新增浮动视图条：`[−][+] │ [适应]`，两组分别 `aria-label="缩放"` / `aria-label="视图"`，中间一条分隔线——即"给左下的一对操作分个类"。

## 6. 左右栏收紧（问题 7）

`.rl-grid` 列宽 220 / 1fr / 280 → 200 / 1fr / 248，gap 0.55 → 0.45；`.rl-card` padding 0.55/0.6 → 0.45/0.5、标题 0.72 → 0.68rem、`.field` 0.62 → 0.58rem、状态栏 0.60 → 0.56rem。用浏览器实测确认工具栏按钮不被挤断行、右栏表单不溢出。

## 7. 提交与门禁

每条一个自解释 commit：`fix(room-layout): …` / `feat(room-layout): …`；只 `git add` 本批文件。
门禁：`oxlint`、`eslint`、`vue-tsc --build`、`vitest run`、`vite build`、`playwright e2e/room-layout.spec.ts`。

## 8. 实施回填

（实施完成后回填：落地表、偏差、门禁、浏览器实测）

### 8.1 七项落地

| # | 落地内容 | 主要文件 | commit |
|---|---|---|---|
| 1 | `readableAngle` 区间改为 `[-90, 90)`，竖直边（±90°）统一落到 -90°（逆时针）；尺寸标注与角度标注共用 | [dimensions.ts](src/tools/room_layout/model/dimensions.ts)、[dimensions.spec.ts](src/tools/room_layout/__tests__/dimensions.spec.ts) | `953f47f` |
| 2 | `draftSegment` 改为按 `isPolygonTool` 判定：画墙 / 合并面 / 挖洞绘制中都显示当前段"长度 · 角度" | RoomCanvas.vue | `d4d8143` |
| 3 | 右栏改为「占位 + 内层 fixed」：实测一次文档位置写入 top/right/width，滚动位置完全不变；高度随工作区可见高度自适应，滚过工作区后 `is-docked-out` 隐藏；<1180px 回退普通流 | RoomLayoutPage.vue | `d7a6fa6` |
| 4 | 比例尺字号 `screen.px(11)`、白底描边 `screen.px(3)`、刻度半长 `screen.px(4)`、文字偏移 `screen.px(9)`；比例尺挪到右下 (0.7, 0.9) | RoomCanvas.vue | `9535a39`、`ce5b69b` |
| 5 | 工具栏分层：第一排只留绘制工具，`select`/`pan` 组成第二排的模式组（带竖分隔）；删除工具栏右端的 − / + / 适应 | [CanvasToolbar.vue](src/tools/room_layout/ui/CanvasToolbar.vue) | `ce5b69b` |
| 6 | 画布左下浮动视图条 `[−][+] │ [适应]`，两个 `role="group"`（缩放 / 视图）+ 分隔线；`margin-top:auto` 贴底、`position: sticky; bottom` 保证画布底部超出视口时仍可见 | RoomLayoutPage.vue | `ce5b69b` |
| 7 | 列宽 220/1fr/280 → 200/1fr/248，gap 0.55 → 0.45；卡片 padding、标题/字段/状态栏字号各降一档 | RoomLayoutPage.vue | `c5bf906` |

### 8.2 与计划的偏差

1. **右栏没有用 sticky**：实测 sticky 在 grid item 上行程不足（滚到底 top 变负），改为 fixed + JS 实测定位（只测一次，resize 重测），滚动时只调高度与显隐。代价是它浮在页面上，所以加了"滚过工作区即隐藏"避免压住图签。
2. **比例尺移到右下**：视图控件与比例尺都在画布左下会互相遮挡，比例尺改到 `(0.7, 0.9)`；控件留在左下。
3. **画布列高度收紧**：原 `calc(100dvh - 5.25rem)` 让画布底部超出视口（实测状态栏 y=989 > 900），改为 `clamp(360px, calc(100dvh - 14.5rem), 1000px)`，工具条 + 画布 + 状态栏整体进入视口；顺带减小页面滚动行程。
4. **视图控件不用 JS 跟随**：`margin-top:auto` + `position: sticky; bottom` 已能满足"画布底部超出时贴在可见区底部"，省掉滚动监听。
5. 第 6 条按两处理解并都做了：第二排左下的「选择 / 手型」成组（竖分隔），左下视图条的「缩放 / 视图」成组（竖分隔）。
6. 比例尺刻度半长改用屏幕 4 px（原 80 世界单位），与文字同源。

### 8.3 门禁结果

| 门禁 | 结果 |
|---|---|
| `oxlint .` | ✅ 0 warning / 0 error（424 文件） |
| `eslint .` | ✅ 0 error（2 条历史 warning：`e2e/selection-trace-navigation.spec.ts`） |
| `vue-tsc --build` | ✅ |
| `vitest run` | ✅ 119 文件 / 1311 用例（room_layout 13 文件 / 107 例） |
| `vite build` | ✅ 12.94 s |
| `playwright test e2e/room-layout.spec.ts` | ✅ 6.4 s |

### 8.4 浏览器实测（1500×900）

- 右栏：滚动 700 px 后 `.rl-right-inner` top 仍 197（修复前 -125），高度由 564 自适应到 340，滚过工作区后隐藏；
- 比例尺：滚轮缩放 2.00 → 5.00 → 1.00 m 三档，文字屏幕高度恒为 16 px；
- 合并面/挖洞：挖洞点两点后悬停，画布显示 "1.72 m · 54°"；
- 标注方向：梯形左侧 8.00 m 竖排为逆时针 90°，斜边 10.47 / 6.99 正常；
- 版式：第一排 10 个绘制工具，第二排「选择 | 手型」+ 图层开关，左下 `− + | 适应`，比例尺右下，状态栏在视口内；
- 栏宽：左栏操作按钮自动排 3 列不溢出，右栏表单无横向滚动。
