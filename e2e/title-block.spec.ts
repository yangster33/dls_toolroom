import { test, expect } from '@playwright/test'

/**
 * 站点图签（工具页右下角）+ 免责声明落位的冒烟测试。
 *
 * 契约：
 * 1. 每个工具页底部都有一张图签，且带免责声明；
 * 2. 图签高度落在 90–100px，变高会挤压画布类工具（靠 --sheet-footer-h 兜底）；
 * 3. 关于页有 #disclaimer 一节，图签里的链接能直接落过去；
 * 4. 404 页复用同一张图签。
 */

test('工具页图签：字段齐全、带免责声明、高度约 95px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')

  const block = page.locator('.sheet-title-block')
  await expect(block).toBeVisible()
  await block.scrollIntoViewIfNeeded()

  await expect(block).toContainText('图框图签生成')
  await expect(block).toContainText('DLS-27')
  await expect(block).toContainText('第 27 张 · 共 28 张')
  await expect(block).toContainText('禁止用于商业用途')

  const box = await block.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.height).toBeGreaterThanOrEqual(90)
  expect(box!.height).toBeLessThanOrEqual(100)
})

test('图签链接落到关于页免责声明锚点', async ({ page }) => {
  await page.goto('/tools/gis2excel')

  const link = page.locator('.sheet-title-block .tb-note-link')
  await link.scrollIntoViewIfNeeded()
  await expect(link).toHaveAttribute('href', '/about#disclaimer')
  await link.click()

  await expect(page).toHaveURL(/\/about#disclaimer$/)
  await expect(page.getByRole('heading', { level: 2, name: '免责声明' })).toBeVisible()
  await expect(page.locator('#disclaimer')).toContainText('禁止用于商业用途')
})

test('404 页复用同一张图签', async ({ page }) => {
  await page.goto('/this-page-does-not-exist')

  const block = page.locator('.sheet-title-block')
  await expect(block).toBeVisible()
  await expect(block).toContainText('页面未找到')
  await expect(block).toContainText('DLS-404')
})

test('窄屏下图签单列排布且免责声明仍可读', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/tools/gis2excel')

  const block = page.locator('.sheet-title-block')
  await block.scrollIntoViewIfNeeded()
  await expect(block).toContainText('禁止用于商业用途')

  const box = await block.boundingBox()
  expect(box).not.toBeNull()
  // 单列之后高度由内容决定，但必须远高于桌面的一行表格，且不能出现横向溢出
  expect(box!.width).toBeLessThanOrEqual(390)
  expect(box!.height).toBeGreaterThan(150)
})
