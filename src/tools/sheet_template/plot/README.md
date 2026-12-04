# 出图内核（plot/）

对外只有本目录的 `index.ts` 一个入口；**内部不 import 工具其他目录**，也不 import `vue`。
满足这两条时，整目录可以原样下沉到 `src/tools/shared/sheet/`，只改 import 前缀。

## 边界

- 允许：本目录内的相对路径、`@tarikjabiri/dxf`。
- 禁止：`vue`、`@/...`、`../editor`、`../grid`、`../panels`、`../page`、`../canvas`、`../presets`、`../sheetView`。
- 工具内其他文件只能从 `plot/index.ts` 取符号（守卫见 `__tests__/boundary.spec.ts`）。

## 能力与不做

- 有：幅面/边距/字高（`paper`）、图框与图签布局（`buildSheetLayout`）、
  网格→单元格（`resolveTitleBlockCells`）、可见性过滤（`isGroupVisible`）、
  DXF 写出（`sheetToDxf` / `sheetToDxfMulti`）、图纸页契约（`toSheetPage`）。
- 没有（等消费方证明需求后再加）：分幅、块库、图层注册表、DXF 导入、打印比例换算。

## 契约

`toSheetPage()` 生成 `SheetPage`：纸面 mm、y 向下、原点纸张左上，
带 `contentArea`（保守内容区）与可选 `world` / `scale`。字段语义见
`plan/2026-11-23-sheet-page-contract-plan.md` §5。

产物可由工具 27 的「导出 → 图纸页」直接下载（`sheet-<幅面>-<方向>.page.json`）。

## 消费示例

```bash
# 图框按纸面 1:1 画，内容按 1/50 缩放后裁进 contentArea，并打印覆盖能力校验
node scripts/sheet-page-preview.mjs sheet-A3-landscape.page.json --scale 50 --world 12000x8000
```

这是给其他画布（机房平面图、GIS 出图）照抄的最小实现，对应三条铁律：

1. 图框 / 图签 / 纸张实体按**纸面 mm、scale 1** 原样绘制，不要乘比例；
2. 外部内容按 `1/scale` 缩放后放进 `contentArea`，越界用 `clipPath` 裁掉；
3. 线宽与字号属于「打印后 mm」，内容侧的 `world` 线宽要除以 `scale`，且禁止 `non-scaling-stroke`。

内容放不下时脚本以退出码 1 结束，并给出建议比例；真要分幅是内核后续能力，现在没有。
