/**
 * 全量 E2E 稳定跑：preview server + 1 worker + 2 retries。
 *
 * 本地默认的 dev server + 多 worker 会让重首屏/Worker/地图/导出用例互相抢资源；
 * 这里与 CI 对齐，并允许透传参数（如 --repeat-each=2）。
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../node_modules/playwright/cli.js', import.meta.url))
const result = spawnSync(
  process.execPath,
  [cli, 'test', '--workers=1', '--retries=2', ...process.argv.slice(2)],
  {
    stdio: 'inherit',
    env: { ...process.env, CI: '1' },
  },
)

process.exit(result.status ?? 1)
