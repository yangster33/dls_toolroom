# 页面转场与主题切换动效 Plan（家族化 · 图框静止）

> 日期：2026-11-16
> 状态：已实施（2026-11-16；实施记录与偏差见第 14 节）
> 范围：页面（路由）切换转场、主题家族/明暗切换动效、降级与可访问性
> 决策来源：2026-11-16 讨论（现代浏览器增强 + 老环境保持现状；页面克制、主题有仪式感；默认零新增依赖）

## 0. 已确认决策

| 项 | 决策 |
|---|---|
| 兼容策略 | 分层降级：View Transitions API → CSS Transition → 静默（维持现状）。老 WebView 不做任何动效 |
| 节奏口味 | 页面切换克制（400ms 级，位移 14px）；主题切换有仪式感（跨家族 420–660ms）；同家族换明暗轻量（260ms） |
| 依赖 | 本轮零新增依赖（原生 `document.startViewTransition` + CSS）。`motion-v` 等仅作后续可选，不引入 |
| 实施顺序 | P0 基线 → P1 家族化 → P2 主题仪式 → P3 收尾；每个阶段可独立上线 |
| 关键约束 | **只动纸面，不动图框**：header / 侧栏 / 页脚全程静止 |

## 1. 现状

### 1.1 为什么"生硬"

1. 路由出口没有任何转场。`src/components/layout/DlsSidebar.vue:12` 的 router-view 只有
   `<component :is="Component" :key="route.path" />`，既无 `<Transition>` 也无 CSS 动画，
   页面内容是同一帧整体替换，观感即"闪一下"。
2. 主题切换同样是硬切。`src/components/theme/ThemeProvider.ts:279` 的 `applyTheme()`
   直接 `setAttribute('data-theme', ...)`，颜色全部由 CSS 变量承载，属性一变整站同帧换色。
   唯一的动效是 ThemeToggle 面板的 0.12s 入场。
3. 动效预算极低：`src/assets/main.css` 里只有 `fade-in 0.18s`、`value-flash`、
   `.ledger-row:hover 0.15s`。信息密度高的页面 + 瞬时切换 = 硬。

### 1.2 可复用的动效资产

| 资产 | 位置 | 复用方式 |
|---|---|---|
| 四家族选择器 `[data-theme^='xxx-']` | `main.css:363-427`、`443-450` | 转场语法直接用属性选择器分派，**零 JS 分支** |
| 纸张网格变量 `--grid-fine/--grid-major` | `main.css:343-347` | 主题切换时网格重排（仅 `.paper-grid`） |
| 图框 `.sheet-frame` / `.sheet-corner` | `main.css:567-604` | 页面进场时四角逐个画出 |
| `value-flash` / `useCountUp` | `main.css:461`、`src/composables/useCountUp.ts` | 仪表家族的读数刷入 |
| 全局 reduced-motion 规则 | `main.css:502-511` | 复用，但需补 `::view-transition-*` 伪元素 |
| 主题首帧内联脚本 | `index.html:10-63` | 加 3 行写入 `data-motion`，避免首帧选错动效档位 |
| HeroTopology 的 RAF + `data-theme` 观察器 | `src/components/home/HeroTopology.vue:1563,1610,1630` | 转场期间暂停/恢复重绘 |

## 2. 目标与非目标

### 2.1 目标

1. 页面切换有方向和材质感，但**不拖慢导航**（动画不阻塞路由 promise，可被后续点击打断）。
2. 四个主题家族各有自己的"换页动作"，用介质区分：工程抽换图纸、地形等高晕开、CAD 视口框选、仪表自检扫描。
3. 主题切换分两级：同家族换明暗轻量；跨家族走家族专属遮罩（View Transitions）。
4. 降级链完整、可访问性达标：不支持 VT 的浏览器退回 CSS 淡入；`prefers-reduced-motion` 全链路关闭。
5. 首屏、预渲染、e2e 全部不受影响。

### 2.2 非目标（本轮不做）

- 不改主题模型、不改颜色变量体系、不做颜色变量插值。
- 不改工具页内部动效（说明条文 tab、选型页步骤、图签编辑）。
- 不做滚动驱动叙事、不做 3D/弹簧物理、不做页面级骨架屏改造。
- 不引入 `motion-v` 等动效库。

## 3. 动效令牌

新增一组 token 到 `main.css`（放在 `@theme` 附近，`:root` 作用域），全站动效只允许引用它们，
便于后续统一调口味：

```css
:root {
  --motion-fast: 180ms; /* 面板、控件 */
  --motion-base: 400ms; /* 页面进场（工程 / 仪表基线） */
  --motion-leave: 120ms; /* 保留：CSS 档退场用 */
  --motion-scan: 400ms; /* 仪表扫描 */
  --motion-contour: 660ms; /* 地形等高环 */

  --ease-out: cubic-bezier(0.3, 0.1, 0.2, 1);
  --ease-snap: cubic-bezier(0.6, 0, 0.2, 1);
  --ease-contour: cubic-bezier(0.25, 0.3, 0.2, 1);

  --motion-shift: 14px; /* 进场位移，方向由 data-navdir 翻转 */
}
```

## 4. 运行时三分派：`html[data-motion]`

### 4.1 取值

| 值 | 条件 | 行为 |
|---|---|---|
| `view-transition` | 存在 `document.startViewTransition` 且未要求 reduced-motion | 页面与主题都走 VT（位图快照） |
| `css` | 无 VT，但未要求 reduced-motion | 页面走 Vue `<Transition>` + CSS keyframes；主题硬切 |
| `none` | `prefers-reduced-motion: reduce` | 全部动画时长 0，等价现状 |

### 4.2 早注入

复用 `index.html:44` 附近已有的内联脚本（CSP 已允许 `'unsafe-inline'`），追加：

```js
var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
var vt = typeof document.startViewTransition === 'function'
root.setAttribute('data-motion', reduce ? 'none' : vt ? 'view-transition' : 'css')
```

理由：CSS 由 JS 引入，首帧前拿不到档位会导致"第一张图纸用错语法"的一帧闪烁；
且预渲染产物会把 `data-*` 一起序列化，内联脚本可在每次加载时纠正。

### 4.3 新增 `src/composables/usePageMotion.ts`

单一职责：维护档位、包装导航与主题切换、暴露运行态。

```ts
export interface PageMotion {
  mode: Ref<'view-transition' | 'css' | 'none'>
  running: Ref<boolean> // 转场进行中：canvas 暂停、交互临时禁用
  navigate<T>(run: () => Promise<T>): Promise<T>
  transitionTheme(fn: () => void, origin?: { x: number; y: number }): void
}
```

要点：

- `mode` 以 `html[data-motion]` 为准（内联脚本先写、composable 后同步），监听
  `matchMedia('(prefers-reduced-motion: reduce)')` 变化实时切换。
- `navigate()` 被包装进 router：见 5.3，全站单点接管。
- 快速连点时：若 `running` 为真，第二次导航直接走原生 `push`（不排队、不叠加）。

## 5. 页面转场

### 5.1 结构改动（唯一模板改动点）

`src/components/layout/DlsSidebar.vue`：

```vue
<router-view v-slot="{ Component, route }">
  <div :key="route.path" class="page-shell" tabindex="-1">
    <component :is="Component" />
  </div>
</router-view>
```

不需要 `<Transition>`：`:key="route.path"` 已经强制整体重挂载，进场动画直接挂在
`.page-shell` 上（CSS 动画随插入自动播放）。退场不单独做——旧纸瞬时撤走、新纸淡入，
正是"换纸"的读法。这样也避开了 `out-in` 把时长翻倍，以及同时存在模式的绝对定位堆叠
（会破坏工具页的 `overflow-y: auto` / sticky / `h-full` 高度链）。
`tabindex="-1"` 供导航后把焦点交给新页面。

### 5.2 为什么用 VT 做增强而不是主机制

纯 DOM 转场有两个硬约束，本项目全中：

1. `mode="out-in"` 会把总时长翻倍（90 + 220ms），体感比现在更慢。
2. 同时存在模式必须让离场元素 `position: absolute` 堆叠，而工具页依赖
   `overflow-y: auto`（`ToolDetailView.vue:160`）、`h-full` 高度链、`overflow-y: visible`
   的 sticky 速览条（`ToolDetailView.vue:165-172`）。绝对定位会让这些全部失效。

VT 的离场只是**位图快照**，不参与布局、不影响 sticky / fixed / 滚动容器，这正是我们需要的：
视觉上换了一张图纸，DOM 上仍是瞬时替换。

### 5.3 单点接管导航

已核实：本仓 vue-router 为 5.0.4，`RouterLink` 内置 `viewTransition` 属性
（`node_modules/vue-router/dist/index-BzEKChPW.d.ts:2180`），其内部实现是
`document.startViewTransition(() => router[method](to))`，且 `navigate` 读取的是
router 实例上的 `push/replace`。

因此**方案 A（推荐）**：在 `usePageMotion` 里包装一次实例方法，所有 router-link 与
9 处程序化 `router.push` 自动覆盖，无需逐个改模板：

```ts
const rawPush = router.push.bind(router)
router.push = (to, opts) =>
  shouldAnimate(to)
    ? (() => {
        const nav = rawPush(to, opts) // 先拿到 promise
        const vt = document.startViewTransition(() => nav.then(() => nextTick()))
        return nav // 返回原 promise：调用方语义不变
      })()
    : rawPush(to, opts)
```

```ts
function shouldAnimate(to: RouteLocationNormalized): boolean {
  if (mode.value !== 'view-transition' || running.value) return false
  if (to.path === route.path) return false // 仅 query 变化，画面无换页
  return true
}
```

**不采用的方案 B**：给每个 `<router-link>` 加 `view-transition`。原因：9 处程序化导航要手改，
且与方案 A 同时启用会嵌套调用 `startViewTransition`（第二次调用会被浏览器忽略/中断，
表现为"偶发没有动画"）。**本轮明确禁止在模板里使用 `view-transition` 属性。**

### 5.4 家族语法

`<Transition name="page">` 只提供 `.page-enter-active / .page-leave-active` 两个类，
家族分派全部走 `[data-theme^='xxx-']`：

| 家族 | 动作 | 进场 | 退场 | 时长 |
|---|---|---|---|---|
| `gongcheng` | 抽换图纸 | 上移 14px + 由下往上展开（`clip-path: inset(...)`）+ 淡入 | 120ms 淡出 | 400ms `--ease-out` |
| `dixing` | 等高晕开 | 径向 `clip-path: circle()` 扩张 + 内容上移 8px | 120ms 淡出 | 480ms `--ease-contour` |
| `cad` | 视口框选 | 矩形由中心向四周生长（`inset(48%)` → `inset(0)`） | 120ms 淡出 | 420ms `--ease-snap` |
| `yibiao` | 自检扫描 | 自上而下 24% 高的扫描带推过，内容随之显现 | 120ms 淡出 | 400ms `--ease-out` |

> 2026-11-16 调整：地形原本用 `steps(3, end)` 做"三级环"，实际观感就是掉到 3 帧，
> 已改为连续插值 + 强减速（`--ease-contour`）。所有时长整体上调约 1.7 倍。

CSS 骨架：

```css
/* 一条通用关键帧 + 变量，四家族只改参数 */
@keyframes page-enter {
  from {
    opacity: 0;
    transform: translateY(var(--page-shift, 10px)) scale(var(--page-scale, 1));
    clip-path: var(--page-mask-from, inset(0 0 100% 0));
  }
  to {
    opacity: 1;
    transform: none;
    clip-path: inset(0);
  }
}

@keyframes page-leave {
  to {
    opacity: 0;
  }
}

[data-theme^='gongcheng-'] {
  --page-mask-from: inset(0 0 100% 0);
  --page-shift: 10px;
}
[data-theme^='dixing-'] {
  --page-mask-from: circle(0% at 50% 45%);
  --page-shift: 6px;
}
/* dixing：连续插值 + 强减速 */
[data-theme^='dixing-'] .page-enter-active {
  animation: page-enter 480ms var(--ease-contour) both;
}
[data-theme^='cad-'] {
  --page-mask-from: inset(48%);
  --page-shift: 0px;
  --page-scale: 0.995;
}
[data-theme^='yibiao-'] {
  --page-mask-from: inset(0 0 100% 0);
  --page-shift: 0px;
}

.page-enter-active {
  animation: page-enter var(--motion-base) var(--ease-out) both;
}
.page-leave-active {
  animation: page-leave var(--motion-leave) ease-in both;
}
```

### 5.5 三档互斥

```css
html:not([data-booted]) .page-shell,
html[data-motion='view-transition'] .page-shell,
html[data-motion='none'] .page-shell {
  animation: none;
}
```

- VT 档：画面交给根快照遮罩，`.page-shell` 的 CSS 动画必须关掉，否则新快照会截到
  opacity≈0 的一帧；
- `none` 档（reduced-motion）：全部关闭，行为等同改造前；
- 首帧（`data-booted` 尚未写入）：预渲染页不重放进场，由初始化后的双 RAF 补上标记。
- CSS 档只做淡入 + 位移，家族 `clip-path` 形状只在 VT 档使用——常驻 `clip-path`
  会截断工具页的浮层与 fixed 元素，所以动画用 `fill-mode: both` 时不能把裁切留在元素上。

### 5.6 图框静止（命名 chrome，而不是命名页面）

```css
/* 页面转场：把图框从根快照里摘出去，各自成组且不做动画 */
html[data-vt-kind='nav'] .site-top {
  view-transition-name: nav-top;
}
html[data-vt-kind='nav'] .drawer-side {
  view-transition-name: nav-side;
}
html[data-vt-kind='nav'] .site-footer {
  view-transition-name: nav-foot;
}

html[data-vt-kind]::view-transition-group(nav-top),
html[data-vt-kind]::view-transition-old(nav-top),
html[data-vt-kind]::view-transition-new(nav-top), /* …同 nav-side / nav-foot */
{
  animation: none;
}
```

为什么不给 `.page-shell` 命名：命名元素会生成一张**整页大小**的快照位图，长页面
（选型 / 图签）容易触到浏览器的快照尺寸上限；而且默认的 group 动画会在不同高度的
页面之间拉伸。根快照固定是视口大小，开销稳定。

主题切换**不摘**图框——整站配色要一起揭示，图框必须跟着遮罩走。

**注意**：`::view-transition-*` 是挂在 `html` 上的伪元素，**不是**页面元素的后代，
所以选择器必须写成 `html[data-...]::view-transition-old(...)`，
写成 `.page-shell::view-transition-old(...)` 无效（实现时最常见的坑）。

### 5.7 方向感

给路由加 `meta.depth`：首页 0 / 工具索引、标准库、关于、支持我 1 / 工具详情、标准详情 2。
`router.beforeEach` 比较 `to.meta.depth` 与当前深度，写入
`html[data-navdir='forward'|'back']`，CSS 里翻转位移方向与遮罩原点：

```css
html[data-navdir='back'] {
  --page-shift: -10px; /* 退场/进场反向 */
}
```

注意：`data-navdir` 在 VT 调用**之前**写入，否则会落进新快照里造成方向错乱。

## 6. 主题切换

### 6.1 分级

| 场景 | 手段 | 时长 | 档位缺失时 |
|---|---|---|---|
| 同家族 light ↔ dark | VT 圆形擦除（从 toggle 起） | 260ms | 硬切（现状可接受） |
| 跨家族（任意明暗） | 家族专属遮罩（下表） | 420–660ms | 硬切 + 一层 240ms 纸面淡入（CSS 降级） |
| system 跟随系统变化 | 同"同家族明暗"，但不做"仪式"，仅 260ms 淡化 | 260ms | 硬切 |

### 6.2 四家族遮罩形状

全部用 `clip-path` 动画（不需要 `@property`，不涉及 mask-image 兼容问题）：

| 家族 | 形状 | 实现 |
|---|---|---|
| `gongcheng` | 图章式圆形（从 toggle 位置扩散） | `circle(0% at var(--vt-x) var(--vt-y))` → `circle(150% ...)`，480ms `--ease-out` |
| `dixing` | 等高晕开 | 同上关键帧 + `--ease-contour`（强减速），660ms |
| `cad` | 视口矩形由中心生长 | `inset(50%)` → `inset(0)`，420ms `--ease-snap` |
| `yibiao` | 横向扫描擦除 | `inset(0 100% 0 0)` → `inset(0)`，400ms `--ease-out` |

```css
@keyframes vt-circle {
  from {
    clip-path: circle(0% at var(--vt-x, 50%) var(--vt-y, 50%));
  }
  to {
    clip-path: circle(150% at var(--vt-x, 50%) var(--vt-y, 50%));
  }
}

html[data-vt-kind='theme'][data-theme^='gongcheng-']::view-transition-new(root) {
  animation: vt-circle 480ms var(--ease-out) both;
}
html[data-vt-kind='theme'][data-theme^='dixing-']::view-transition-new(root) {
  animation: vt-circle 660ms var(--ease-contour) both;
}
```

关键约束：`from` 与 `to` 必须是**同一种基本形状**。`clip-path` 不能从 `circle()`
插值到 `inset()`（会在 50% 处硬跳变），所以每个家族都同时提供 `--*-mask-from` 与
`--*-mask-to`：圆对圆、矩形对矩形。

`--vt-x / --vt-y` 由 ThemeToggle 在点击时写入（toggle chip 的中心点），
缺省 50%/50%。切换后清理，避免影响下次。

主题切换时 `.page-body` 必须**不是**命名组，否则它会单独成组、遮罩坐标各自为政：

```css
html[data-vt-kind='theme'] .page-body {
  view-transition-name: none;
}
```

### 6.3 为什么不对颜色变量做插值

备选方案是给 daisyUI 的 `--color-*` 注册 `@property <color>` 让颜色平滑过渡。放弃理由：

1. 已核实 daisyUI 5 的 theme 文件没有为颜色变量注册 `@property`，需要我们自己补 ~25 个变量；
2. 插值中间帧会让 `base-100` 与 `base-content` 在灰区相遇，短时对比度跌破 4.5:1——
   对一个以"图纸可读性"为卖点的站点不可接受；
3. 全站 `color-mix()` 都引用这些变量，插值期间每个声明都在重算，低端机掉帧。
遮罩式揭示没有以上任何问题：新颜色整块露出，对比度始终达标。

### 6.4 纸格重排（仅首页）

`.paper-grid` 全站只有首页 masthead 使用（`IndexPage.vue:4`）。主题切换时让网格"重新对位"：

- 现在网格画在元素自身的 `background-image` 上，直接动 `background-position` 会全屏重绘；
- 方案：主题切换的 420ms 内给 `html` 加 `.is-theme-switching`，`.paper-grid` 用
  `background-position` 从 `12px 12px` 归零——一次性重绘一个 section，可接受；
- 若实测低端机掉帧，降级为不动网格（保留遮罩即可，视觉损失很小）。

`[data-theme^='yibiao-'] .paper-grid::after` 的扫描线是独立伪元素，不受影响。

### 6.5 首页 canvas 配合

`HeroTopology` 用 `MutationObserver` 监听 `data-theme`（`HeroTopology.vue:1630`）重绘，
而 VT 的快照发生在 `applyTheme()` 之后、canvas 重绘之前，容易截到"旧线条 + 新底色"。

处理：

1. `usePageMotion` 暴露 `running`（或 `themeSwitching`），HeroTopology `watch` 它：
   为真时暂停 RAF、跳过重绘；转场 `finished` 后恢复并立即重绘一帧。
2. `applyTheme()` 必须在 `startViewTransition` 的 update callback 内调用（否则旧快照就已经是新色）。

### 6.6 并发规则

- 主题切换进行中触发导航：取消主题动画（`transition.skipTransition()`），导航按普通 CSS 淡入执行；
- 导航进行中触发主题切换：等 `running` 结束（最长 660ms）后再执行，避免两层遮罩叠加；
- 快速连点主题家族：后一次立即 `skipTransition()` 前一次，只保留最后一次。

### 6.7 无 VT 时的主题降级

CSS 档位下不追求遮罩，只做"纸面置换"：在 `body` 上叠一个 `pointer-events: none` 的
全屏覆盖层，`background: var(--color-base-100)` 从 opacity 0.55 → 0，140ms；同时内容
做 120ms 淡入。成本极低，且能在老 WebView 上掩盖硬切。

## 7. 可访问性与降级

1. **reduced-motion 补漏**：`main.css:502` 的规则用 `*, *::before, *::after`，覆盖不到
   VT 伪元素，需显式补：

   ```css
   @media (prefers-reduced-motion: reduce) {
     html::view-transition-group(*),
     html::view-transition-old(*),
     html::view-transition-new(*) {
       animation: none !important;
       animation-duration: 1ms !important;
     }
   }
   ```

2. **转场期状态**：`.page-body` 临时 `aria-busy="true"`；`pointer-events: none` 避免连点导航
   （但 `running` 只持续动画时长，不影响路由本身）。
3. **焦点**：导航完成后把焦点移到页面容器（`tabindex="-1"`）或 `<main>` 的 `h1`，
   读屏顺序不断裂；不得把焦点留在已卸载节点上。
4. **不阻塞导航**：`navigate()` 返回原始 promise，动画只做视觉层；e2e/自动化不受动画时长影响。
5. **档位为 `none`**：Vue `<Transition>` 的动画时长为 0，Vue 立即完成切换；VT 不调用。

## 8. 性能预算与验证

| 指标 | 目标 | 验证方式 |
|---|---|---|
| 转场主线程长任务 | 无 > 16ms | DevTools Performance，CPU 4× throttle |
| 转场帧率 | ≥ 50fps（中端机） | 同上，录制一次首页 → 工具页 → 返回 |
| 首屏 | 不播放转场、无额外重排 | Lighthouse + 目视冷加载 |
| 布局抖动（CLS） | 不因转场新增 | 转场期间只改 transform/opacity/clip-path |
| 工具页可用性 | 转场结束后 sticky/滚动/ECharts 尺寸正常 | 手动回归选型页 sticky 条、KML 地图、甘特图 |

## 9. 文件改动清单

| 文件 | 改动 | 阶段 |
|---|---|---|
| `src/composables/usePageMotion.ts` | 新增：档位、导航包装、主题切换包装（~140 行） | P0 |
| `src/assets/motion.css` | 新增：令牌、page 转场 keyframes、VT 伪元素规则、降级层（~200 行） | P0 |
| `src/assets/main.css` | `@import './motion.css'`；reduced-motion 补伪元素；`.paper-grid` 网格重排类 | P0/P2 |
| `src/main.ts` | `initPageMotion(router)`，在 `app.use(router)` 前后均可（须在 mount 前） | P0 |
| `index.html` | 内联脚本追加 `data-motion` 三行 | P0 |
| `src/components/layout/DlsSidebar.vue` | `<Transition name="page">` 包裹 + `aria-busy` | P0 |
| `src/router/index.ts` | 各路由 `meta.depth`；`beforeEach` 写 `data-navdir` | P1 |
| `src/components/theme/ThemeToggle.vue` | 切换时传 toggle chip 的中心点坐标 | P2 |
| `src/components/theme/ThemeProvider.ts` | 不改变职责；仅确保 `applyTheme()` 在 VT update callback 内被调用（由包装器保证） | P2 |
| `src/components/home/HeroTopology.vue` | 尊重 `motionRunning`：暂停 RAF、跳过重绘、结束后补一帧 | P2 |
| `playwright.config.ts` | `use: { reducedMotion: 'reduce' }`，让 e2e 天然关掉动画 | P3 |
| `design/motion-preview.html` | 可选：静态预演页（四家族 × 页面/主题各一遍，含慢放与帧格） | P0.5 |

## 10. 分阶段与验收

### P0 基线（0.5 天）

- [ ] `data-motion` 三档生效，`none` 档与现状完全一致
- [ ] VT 浏览器：页面切换按家族 400–480ms 遮罩；非 VT 浏览器：400ms 淡入位移
- [ ] 首次加载不播放转场；刷新后无"重放一次进场"
- [ ] 图框（header/侧栏/页脚）在转场中位移为 0
- [ ] 连续点击两个导航链接：第二次立即生效，无叠加、无卡死

### P1 家族化（1–1.5 天）

- [ ] 四家族语法各自生效（切换家族后立刻可见差异）
- [ ] `meta.depth` 方向感：进入/返回方向相反
- [ ] 工具页回归：sticky 速览条、KML 地图、甘特图、图签页在转场后无尺寸/滚动异常
- [ ] 转场期工具页交互不误触

### P2 主题仪式（1 天）

- [ ] 四家族遮罩形状与时长按表生效
- [ ] 同家族明暗切换走 260ms 轻量档，不触发仪式
- [ ] 主题切换期间首页 canvas 不出现"半新半旧"帧
- [ ] 遮罩坐标从 toggle chip 出发；面板关闭后坐标被清理
- [ ] 并发规则（6.6）三条全部验证

### P3 收尾（1–1.5 天）

- [ ] reduced-motion 全链路关闭（含 VT 伪元素）
- [ ] `playwright.config.ts` 加 `reducedMotion: 'reduce'`，11 个 spec 全绿
- [ ] `npm run build`（含 prerender）通过，检查 `dist/index.html` 的 `<html>` 属性是预期的
- [ ] 预演页与本文档同步更新参数表

## 11. 风险登记

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| 1 | VT 与 Vue Transition 同时生效（双动画） | 画面闪两次 | 5.5 的 `animation: none !important` 清零；P0 加一条断言级检查 |
| 2 | `RouterLink` 的 `view-transition` 与包装器嵌套 | 偶发无动画 / 控制台报错 | 模板层禁用该属性，只走 5.3 单点包装 |
| 3 | `::view-transition-*` 选择器写错挂载点 | 动画完全不生效 | 统一用 `html[...]::view-transition-*(name)`；预演页先行验证 |
| 4 | 工具页 ECharts/Leaflet 在转场期 resize | 图表变形/空白 | 不改布局、不用常驻 transform；工具页只用 opacity |
| 5 | 预渲染把 `data-*` 固化进 dist | 首帧档位/主题错 | 内联脚本每次加载覆盖；P3 检查 dist 产物 |
| 6 | e2e 因动画 flaky | CI 红灯 | `reducedMotion: 'reduce'` |
| 7 | 老 WebView 无 VT | 无动效 | 设计上接受（现状即底线） |
| 8 | 主题切换 + 导航并发 | 两层遮罩叠、卡顿 | 6.6 串行化 + `skipTransition()` |
| 9 | 首页 canvas 被截到中间帧 | 视觉错误 | 6.5 暂停 RAF + callback 内 applyTheme |
| 10 | `clip-path` 在低端机非合成层 | 掉帧 | 只用简单形状；P1 性能预算实测，必要时降级为纯 opacity |
| 11 | 滚动位置跳变（VT 会把滚动拍进快照） | 长页面"滑一下" | 保持 `scrollBehavior` 不变；VT 下不额外启动画 |

## 12. 明确不做

- 不注册 `@property` 插值颜色（理由见 6.3）。
- 不对 `.paper-grid` 之外的装饰层做主题动画。
- 不做页面内 tab/步骤的过渡（工具页内部动效另立计划）。
- 不引入动效库；若后续需要弹簧/编排，再评估 `motion-v`（届时只包 `<Transition>` 一处）。

## 13. 待确认

1. `design/motion-preview.html` 预演页要不要放在 P0 之前做（约 30 分钟，可先在静态页上锁参数再动 src）。
2. 地形 660ms 是否偏慢——2026-11-16 按"更长更慢"调过一轮，实测收尾 672ms、无长任务；
   若仍觉得慢只改 token，不动机制。
3. 方向感是否需要"浏览器后退按钮"与"页面内返回链接"一致（当前方案按 `meta.depth` 判断，天然一致）。

## 14. 实施记录（2026-11-16）

### 14.1 落地清单

| 文件 | 变更 |
|---|---|
| `src/assets/motion.css` | 新增：令牌、四家族变量、`.page-shell` 进场、VT 遮罩、图框命名、CSS 档纸面置换、reduced-motion 补漏 |
| `src/composables/usePageMotion.ts` | 新增：三档判定、router 导航包装、`transitionTheme`、方向标记、`data-booted` |
| `src/composables/__tests__/usePageMotion.spec.ts` | 新增：8 项单测（三档 / 降级 / 并发 / 同路径跳过 / 方向） |
| `src/main.ts` | 引入 `motion.css`，挂载前 `initPageMotion(router)` |
| `index.html` | 内联脚本写 `data-motion`；首帧摘掉预渲染带回的 `data-booted` |
| `src/components/layout/DlsSidebar.vue` | `.page-shell` 包裹 + `aria-busy` |
| `src/router/index.ts` | 各路由 `meta.depth` |
| `src/components/theme/ThemeToggle.vue` | 切换走 `transitionTheme`，遮罩起点取主题色块中心 |
| `playwright.config.ts` | `contextOptions.reducedMotion: 'reduce'`，e2e 关掉动效 |

### 14.2 与方案的偏差（都是实现时发现的硬约束）

1. **不用 `<Transition>`**：`:key` 已强制重挂载，进场动画挂 `.page-shell` 即可；
   `out-in` 会把时长翻倍，重叠模式又要绝对定位堆叠，会破坏工具页的
   `overflow-y: auto` / sticky / `h-full` 高度链。详见 5.1。
2. **CSS 档不做家族 `clip-path` 形状**：`fill-mode: both` 会把 `clip-path: inset(0)`
   永久留在元素上，截断工具页浮层与 fixed 元素；形状只在 VT 档（伪元素）使用。详见 5.5。
3. **VT 档不命名页面，改命名 chrome**：整页快照位图有尺寸上限、group 动画还会在
   不同高度页面间拉伸；根快照固定视口大小更稳。详见 5.6。
4. **`from` / `to` 必须同形状**：`circle()`→`inset()` 不能插值，会在 50% 硬跳变
   （初版就踩到这个，慢放实测发现后改为 `--*-mask-to` 成对提供）。详见 6.2。
5. **同家族明暗单独一档** `theme-light`（260ms 圆形），不与跨家族仪式共用参数。
6. **主题面板命名 `theme-panel`**：控件不属于纸面，切换期间保持清晰、即时更新。
7. **HeroTopology 未改**：它和 `useDaisyTheme` 都用 MutationObserver，回调是微任务、
   早于 `nextTick()`，所以新快照里 canvas 已按新主题重绘（实测确认）。
   方案里"暂停 RAF"没有实施——实测无中间帧问题，加暂停反而增加状态机。
8. **Playwright 的 `reducedMotion` 不在 `use` 顶层**：这个版本要写在 `contextOptions` 里。

### 14.3 验收结果

- `npm run type-check` ✅；`npm run lint:check` ✅（仅 2 条既有 e2e warning）
- `npm run test:unit` ✅ 112 文件 / 1256 项；新增 8 项 ✅
- `npm run build` ✅（lint + type-check + 单测 + build + 预渲染 32 路由）
- 生产产物 `npm run preview` 复测 ✅：静态页不重放进场、导航/主题遮罩、reduced-motion 均正常
- 浏览器实测（Edge/Chromium）：
  - 四家族遮罩形状与时长按表生效，慢放抓帧确认序列：
    工程 `inset(0 0 33.7%)`（自上而下）、地形 `circle(57.5%)`（平滑扩张）、
    CAD `inset(30.4%)`（向心矩形）、仪表 `inset(0 60.8% 0 0)`（自左向右）
  - 导航期间 header / 侧栏 / 页脚像素不动，只有纸面在换
  - 无 VT 环境落到 `css` 档：实测 90ms `opacity 0 / translateY(14px)`，
    150ms `0.19 / 11.3px`，260ms `0.77 / 3.2px`，约 400ms 收尾；
    主题切换走纸面置换（240ms 淡出），480ms 后清理类名
  - 减少动效：`data-motion='none'`，不启动任何转场，主题切换也无遮罩
- e2e：36 项中 35 通过、1 项偶发失败。**已用 `git stash` 在改动前的基线上复跑，同样出现
  1 项失败且每次命中的用例不同**（浏览器进程被关闭 / 偶发选择器时序），判定为环境与既有权重
  问题，与本次改动无关；建议后续单独收敛（降并发或加 retry），不在本轮范围。

### 14.4 已知取舍

- CSS 档的家族差异只有时长与位移，没有形状（形状的代价是浮层裁切，见 5.5）。
- 主题切换期间，header 上主题按钮的文字属于旧快照，会在遮罩推过时更新；
  面板本身已摘出快照，所以不会出现"勾选和文字对不上"。
- `data-booted` 会被预渲染序列化进静态 HTML，靠内联脚本每次加载先行摘除。

### 14.5 第二轮：时长与流畅度调整（2026-11-16 晚）

反馈："动画长度调长一点，感觉一闪而过，而且帧数有点低"。定位到三件事，分别处理：

| 问题 | 诊断 | 处置 |
|---|---|---|
| 一闪而过 | 页面 220ms / 主题 240–420ms，且 `--ease-out` 用的是 `cubic-bezier(0.2, 0, 0, 1)`：前 1/3 就吃掉大半位移，剩余时间几乎静止 | 时长整体 ×1.7（页面 400–480ms，主题 420–660ms，明暗 260ms）；缓动换成 `cubic-bezier(0.3, 0.1, 0.2, 1)`，位移摊到更多帧 |
| 帧数低 | ① 地形家族的 `steps(3, end)` 字面就是 3 帧；② 遮罩是整屏快照裁切，没有图层提示 | ① 去掉 steps，改连续插值 + `--ease-contour` 强减速；② 给动画伪元素加 `will-change: clip-path` |
| 点击到动画之间有空白 | View Transitions 的 update 回调要等目标页首次渲染完成，冷导航时 chunk 还在路上 | 链接 `pointerover / pointerdown / focusin` 时预取目标路由的懒加载 chunk |

实测（1440×900，Edge headless，rAF 采样 1.4–2.2s）：

| 场景 | 调整前 | 调整后 |
|---|---|---|
| 页面转场时长（动画本身） | 220–260ms | 400–480ms（实测 431ms 收尾） |
| 主题切换时长 | 240–420ms | 420–660ms（地形实测 672ms 收尾） |
| 转场期间最大帧间隔（主题） | 33ms | 33ms，无长任务 |
| 转场期间最大帧间隔（页面） | 183ms | 150ms，且这段停顿发生在**动画开始前**（目标页首次渲染），动画窗口内无长任务 |
| 冷导航 ready（点击 → 动画开始） | 179ms | 70ms（悬停 400ms 预取后） |

补充数据：冷导航的停顿是页面首次渲染成本，与遮罩无关——
同一台机器上 `/donate` 39ms、`/standards` 74ms、`/tools` 146ms、`/about` 161ms。
