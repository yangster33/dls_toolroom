import { test, expect } from '@playwright/test'

/**
 * 图框图签页冒烟：
 * 精简模式加载 → 切图幅 → 预览 → 导出 JSON；并验证工作台高度跟随视口。
 */
test('图框图签：精简模式切换图幅、预览并导出 JSON', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')

  await expect(page.getByRole('heading', { level: 1, name: '图框图签生成' })).toBeVisible()
  await expect(page.getByRole('button', { name: '精简' })).toHaveClass(/active/)

  await page.getByRole('button', { name: 'A3', exact: true }).click()
  await page.getByRole('button', { name: '图纸预览' }).click()
  await expect(page.getByText(/A3 横版 420×297mm/)).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /导出 JSON/ }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^sheet-A3-.*\.json$/)
  await download.delete()
})

test('图框图签：工作台高度不超出视口，抽屉可开关', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await expect(page.locator('.workbench')).toBeVisible()

  const workbench = await page.evaluate(() => {
    const element = document.querySelector('.workbench')
    if (!element) return null
    const rect = element.getBoundingClientRect()
    return {
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      height: Math.round(rect.height),
    }
  })
  expect(workbench).not.toBeNull()
  expect(workbench!.bottom).toBeLessThanOrEqual(900)
  expect(workbench!.height).toBeGreaterThan(360)

  await page.getByRole('button', { name: '单元格', exact: true }).click()
  await expect(page.locator('.right-panel')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.drawer-panel')).toHaveCount(0)

  await page.getByRole('button', { name: '完整' }).click()
  await expect(page.locator('.left-panel')).toBeVisible()
  await expect(page.locator('.right-panel')).toBeVisible()
  await page.getByRole('button', { name: '精简' }).click()
  await expect(page.locator('.left-panel')).toHaveCount(0)
})
