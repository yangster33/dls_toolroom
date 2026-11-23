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
