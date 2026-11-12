import { test, expect, type Page } from '@playwright/test'

/**
 * 标准库页面端到端测试。
 *
 * 依赖本地 Django 后端（127.0.0.1:8000）与已导入的样本数据。
 * 后端不可用时整组跳过，避免在没有数据的机器上误报失败。
 */
async function backendReady(page: Page): Promise<boolean> {
  try {
    const res = await page.request.get('/api/standards?page_size=1')
    if (!res.ok()) return false
    const body = (await res.json()) as { code?: number; data?: { total?: number } }
    return body.code === 0 && (body.data?.total ?? 0) > 0
  } catch {
    return false
  }
}

test.describe('标准库', () => {
  test.beforeEach(async ({ page }) => {
    const ready = await backendReady(page)
    test.skip(!ready, '需要本地后端（8000）与已导入的标准数据')
  })

  test('列表页展示结果与分页', async ({ page }) => {
    await page.goto('/standards')
    await expect(page.locator('table.standards-table tbody tr').first()).toBeVisible()

    const rows = await page.locator('table.standards-table tbody tr').count()
    expect(rows).toBeGreaterThan(0)

    await expect(page.locator('.page-sub')).toContainText('条')
    await expect(page.locator('.pager')).toContainText('/')
  })

  test('点击行进入详情并显示元数据', async ({ page }) => {
    await page.goto('/standards')
    const firstCode = (
      await page.locator('table.standards-table tbody tr td.col-code').first().innerText()
    ).trim()

    await page.locator('table.standards-table tbody tr').first().click()
    await expect(page.locator('.standard-detail .code')).toHaveText(firstCode)
    await expect(page.locator('.standard-detail .meta-item')).toHaveCount(8)
    await expect(page).toHaveURL(/\/standards\/[0-9a-f]+/)
  })

  test('URL 参数可还原筛选状态', async ({ page }) => {
    await page.goto('/standards?spec=power&status=all')
    await expect(page.locator('.filter-bar')).toBeVisible()

    const selects = page.locator('.filter-bar select')
    await expect(selects.nth(0)).toHaveValue('all')
    await expect(selects.nth(1)).toHaveValue('power')
  })

  test('搜索会写入 URL 并返回结果', async ({ page }) => {
    await page.goto('/standards')
    await page.fill('#std-search', '电源')
    await expect(page).toHaveURL(/q=/)
    await expect(page.locator('table.standards-table tbody tr').first()).toBeVisible()
  })

  test('375px 宽度无横向溢出', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/standards')
    await expect(page.locator('table.standards-table tbody tr').first()).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBe(0)
  })
})
