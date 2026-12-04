# 2026-11-21 · 全量 E2E flaky 收敛计划

## 1. 结论（已复现）

全量 E2E 的失败不是 room_layout 重构引入的，也不是业务逻辑缺陷：

- 本地默认（dev server + 多 worker + 0 retry + 30s 总超时）每轮 1–2 条不同失败；
- 失败用例单跑全部通过；
- `CI=1`（preview server + 1 worker + 2 retries）为 **38 passed / 1 flaky / 0 failed**；
- 失败集中在重首屏 / Worker 解析 / 地图 / 导出四类：`standards`、`geocode-import`、`kml-viewer`、`sheet-template`。

根因是资源竞争 + 断言预算太紧，不是产品 bug。

## 2. 目标

- 全量 E2E 在**本地可重复**：连续多轮 0 failed，flaky 不扩散；
- 不降低断言强度、不删除用例、不靠固定 `waitForTimeout`；
- 保留 room_layout 的 4 条 E2E 与全量单测全绿。

## 3. 实施批次

### P0 · 跑法归一

- `playwright.config.ts`：
  - `timeout: 60_000`，`expect.timeout: 10_000`；
  - 本地 `retries: 1`；**全局 `workers: 1`**（本机 Edge 在多 worker + 大静态数据下会偶发浏览器进程崩溃）；
  - `trace: 'on-first-retry'`（本地有 retry 才会抓 trace）。
- 新增 `test:e2e:full`：先 `build-only`，再以 `CI=1`、`--workers=1 --retries=2` 跑 preview；
- 新增 `scripts/e2e-full.mjs` 负责跨平台设置 `CI=1` 并转发额外参数（支持 `--repeat-each`）。

### P1 · 重用例加明确等待信号

- `standards.spec.ts`：describe 级 `test.slow()`；首屏等待 `.result-count` 的 10140 信号，再断言行数。
- `kml-viewer.spec.ts`：`test.slow()`；上传后等「机房」图层树，时限 30s，再做显隐/测距/采点。
- `geocode-import.spec.ts`：`test.slow()`；CSV/XLSX 校验等待 30s；Worker 响应数用 `expect.poll` 等，不立即断言。
- `sheet-template.spec.ts`：文件级 `test.describe.configure({ timeout: 120_000 })`；下载仍用 `waitForEvent('download')`，不引入固定等待。
- **下载清理**：`kml-upload`、`standards`、`room-layout` 的 `download` 统一 `await download.delete()`；这是最终定位到的关键修复。

### P2 · 验收

```bash
npm run type-check
npx vitest run src/tools/room_layout
npx playwright test e2e/room-layout.spec.ts
npm run test:e2e:full -- --repeat-each=2
npm run build-only
```

验收标准：

- 全量 E2E 两轮重复（78 次执行）**0 failed**；
- flaky 仅允许已登记的重用例，且重试后通过；
- room_layout 4 条 E2E 稳定 4/4；
- type-check / room 单测 / build 全绿。

## 4. 不做的事

- 不通过 `waitForTimeout` 或 `retries` 掩盖真实等待条件；
- 不删除/跳过任何现有 E2E；
- 不在本轮改标准库分页/虚拟滚动（属于后续性能优化，不是 flaky 的必要条件）。

## 5. 风险

| 风险 | 对策 |
|---|---|
| 60s 超时掩盖慢查询 | 只放宽重首屏/Worker/导出；保留 10s 断言 |
| 本地 2 worker 仍竞争 | 已改为全局 1 worker；`test:e2e:full` 再固定 1 worker |
| preview 需要 dist | `test:e2e:full` 先跑 `build-only` |
| trace 占磁盘 | `on-first-retry`，只保留失败重试的 trace |

## 6. 实施结果（2026-11-21）

### 6.1 关键根因

用 `--trace=retain-on-failure` 抓到的 trace 显示，`kml-viewer` 失败点是：

```text
browser.newContext: Target page, context or browser has been closed
```

不是 KML 断言超时，而是**浏览器进程在前一条测试结束后崩了**。二分后定位到 `kml-upload.spec.ts`：它拿到 download 后没有释放临时文件，后续 `kml-viewer` 新建上下文时浏览器已退出。补 `await download.delete()` 后，`kml-upload + kml-viewer` 连续 3 轮 6/6 通过。

同类隐患一并清理：`standards` 的引用篮 JSON / Word / Excel、`room-layout` 的 JSON / CSV 导出都补了 `download.delete()`。

### 6.2 实际改动

- `playwright.config.ts`：60s test / 10s expect / 本地 retries 1 / 全局 workers 1 / trace on-first-retry。
- `package.json` + `scripts/e2e-full.mjs`：`test:e2e:full` = build + preview + 1 worker + 2 retries，支持透传 `--repeat-each`。
- `standards.spec.ts`：describe 级 120s；首屏等待 10,140 信号。
- `kml-viewer.spec.ts`：`test.slow()`；图层树 30s。
- `geocode-import.spec.ts`：`test.slow()`；校验 30s；Worker 响应 `expect.poll`。
- `sheet-template.spec.ts`：文件级 120s。
- `kml-upload / standards / room-layout`：补齐下载临时文件清理。

### 6.3 验证

| 命令 | 结果 |
|---|---|
| `npx playwright test --workers=1 --retries=0 --repeat-each=2` | **78 passed / 0 failed** |
| `node scripts/e2e-full.mjs --repeat-each=2`（preview） | **78 passed / 0 failed** |
| `npx playwright test`（默认配置） | 39 passed |
| `npx vitest run src/tools/room_layout` | 285 passed |
| `npm run type-check` | ✅ |
| `npx eslint e2e scripts/e2e-full.mjs playwright.config.ts` | 0 errors（4 条既有 warning） |
| `npx oxlint e2e scripts/e2e-full.mjs playwright.config.ts` | 0 errors |

### 6.4 结论

flaky 已收敛：连续两轮全量（78 次执行）0 failed，未再出现浏览器 `newContext` 关闭。默认全量改为串行是性能与稳定性的明确取舍；日常单 spec 仍可用 `npx playwright test e2e/<spec>` 快速跑。
