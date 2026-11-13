# 2026-11-13 · 机房平面图画图库调研

> 目标：给 tool28 的房间轮廓找一个轻量、可维护的画图/交互方案，重点解决
> 画墙难、没有尺寸标注、不能精确输入的问题。体积来自 Bundlephobia（min+gzip）。

## 一、候选对比

| 库 | gzip | 能解决什么 | 不适合的地方 |
|---|---:|---|---|
| `@svgdotjs/svg.js` | 30.0 KB | 轻量 DOM SVG 封装、事件、变换 | 没有墙/正交/尺寸/吸附语义，仍要自己写 |
| `interact.js` | 28.7 KB | 拖拽、缩放、吸附、多指手势 | 只做交互，不做图形/标注模型 |
| `konva` | 56.8 KB | Canvas 场景图、图层、拖拽/变换 | 不是 SVG/图纸模型；尺寸、墙、槽位仍要自建 |
| `two.js` | 49.0 KB | 渲染无关的 2D 绘图 API | 偏动画/图形，不是 CAD 编辑器 |
| `moveable` | 78.1 KB | 选择框、缩放/旋转/吸附手柄 | 适合操作已有对象，不适合画墙 |
| `fabric.js` | 91.9 KB | Canvas 对象模型、控件、SVG 解析 | 偏重；CAD 语义仍要自建 |
| `paper.js` | 122.0 KB | 矢量路径、布尔运算 | 偏重；交互手柄/尺寸要自建 |
| `leafer-ui` | 70.9 KB | Canvas 场景图、性能好 | 生态较新；仍不是图纸标注模型 |
| `tldraw` | 552.9 KB | 完整白板编辑器 | React、体量大、交互范式不对 |
| `excalidraw` | 179.3 KB | 手绘白板组件 | React、体量大、尺寸/正交弱 |

## 二、结论

**不引入完整画图编辑器**。这个工具真正缺的不是“画线库”，而是：

1. 正交约束（默认横平竖直，Shift 自由角度）；
2. 网格/端点吸附；
3. 每段墙的长度标注、总宽/总深、比例尺；
4. 顶点坐标表，能精确输入 X/Y；
5. 图层和命中测试（现有原生 SVG 已满足）。

这些都在现有原生 SVG + pointer events 上实现，增量体积为 0，且和机房布局的
槽位/行带/设备图层共用同一套坐标。引入 Konva/Fabric/Paper 只会换渲染层，
尺寸、正交、顶点表仍然要自己写，反而多一层坐标转换。

如果后续需要：
- **只补拖拽/缩放手柄**：优先 `interact.js`（28.7 KB）；
- **整体迁到 Canvas 场景图**（大量设备/性能瓶颈）：再评估 `konva`（56.8 KB）。

## 三、本轮已落地的画墙体验

- 默认正交：每次落点相对上一点取横/竖，按住 Shift 画任意角度；
- 网格 100 mm 吸附；点回起点 / 双击 / Enter 闭合；Backspace 退一点；Esc 取消；
- 每段墙外侧标注长度（m），实时显示当前段长度和角度；
- 矩形房间自动显示总宽/总深；非矩形显示包围盒总尺寸；
- 左下角比例尺；右侧“房间顶点/边长”可精确改 X/Y、加/删顶点；
- 顶点拖动、双击顶点删除、双击墙边插点。

## 四、参考

- [Bundlephobia: konva](https://bundlephobia.com/package/konva)
- [Bundlephobia: fabric](https://bundlephobia.com/package/fabric)
- [Bundlephobia: paper](https://bundlephobia.com/package/paper)
- [Bundlephobia: @svgdotjs/svg.js](https://bundlephobia.com/package/@svgdotjs/svg.js)
- [Bundlephobia: interactjs](https://bundlephobia.com/package/interactjs)
- [Bundlephobia: moveable](https://bundlephobia.com/package/moveable)
- [Bundlephobia: tldraw](https://bundlephobia.com/package/@tldraw/tldraw)
- [Bundlephobia: excalidraw](https://bundlephobia.com/package/excalidraw)
