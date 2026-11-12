import { test, expect } from '@playwright/test'

/**
 * 图框图签页冒烟：
 * 三栏工作台加载 → 切图幅 → 预览 → 导出 JSON；并验证画布在滚动时吸顶。
 */
test('图框图签：切换图幅、预览并导出 JSON', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')

  await expect(page.getByRole('heading', { level: 1, name: '图框图签生成' })).toBeVisible()
  await expect(page.locator('.left-panel')).toBeVisible()
  await expect(page.locator('.right-panel')).toBeVisible()

  await page.getByRole('button', { name: 'A3', exact: true }).click()
  await page.getByRole('button', { name: '图纸预览' }).click()
  await expect(page.locator('.canvas-status')).toContainText('A3 横版 420×297mm')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /导出 JSON/ }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^sheet-A3-.*\.json$/)
  await download.delete()
})

test('图框图签：滚动左侧设置时预览吸顶，网站侧栏保持可见', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.getByRole('button', { name: '图纸预览' }).click()
  await expect(page.locator('.canvas-panel')).toBeVisible()
  await expect(page.locator('.sidebar')).toBeVisible()

  const before = await page.evaluate(() => {
    const canvas = document.querySelector('.canvas-panel')!.getBoundingClientRect()
    const left = document.querySelector('.left-panel')!.getBoundingClientRect()
    return {
      canvasTop: Math.round(canvas.top),
      leftTop: Math.round(left.top),
      scrollHeight: document.documentElement.scrollHeight,
    }
  })
  expect(before.scrollHeight).toBeGreaterThan(900)

  await page.evaluate(() => window.scrollTo(0, 620))
  await page.waitForFunction(() => Math.round(window.scrollY) === 620)

  const after = await page.evaluate(() => {
    const canvas = document.querySelector('.canvas-panel')!.getBoundingClientRect()
    const left = document.querySelector('.left-panel')!.getBoundingClientRect()
    const sidebar = document.querySelector('.sidebar')!.getBoundingClientRect()
    return {
      canvasTop: Math.round(canvas.top),
      canvasBottom: Math.round(canvas.bottom),
      leftTop: Math.round(left.top),
      sidebarTop: Math.round(sidebar.top),
      sidebarBottom: Math.round(sidebar.bottom),
      viewport: window.innerHeight,
    }
  })

  expect(after.leftTop).toBeLessThan(before.leftTop)
  expect(after.canvasTop).toBeGreaterThanOrEqual(76)
  expect(after.canvasTop).toBeLessThanOrEqual(80)
  expect(after.canvasBottom).toBeLessThanOrEqual(after.viewport)
  expect(after.sidebarTop).toBeGreaterThanOrEqual(0)
  expect(after.sidebarBottom).toBeLessThanOrEqual(after.viewport)
})

test('图框图签：网站侧栏可收成图标窄栏并记住状态', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await expect(page.locator('.sidebar')).toBeVisible()

  const widthOf = () =>
    page.evaluate(() =>
      Math.round(document.querySelector('.sidebar')!.getBoundingClientRect().width),
    )
  expect(await widthOf()).toBe(208)

  await page.getByRole('button', { name: '收起目录' }).click()
  await expect.poll(widthOf).toBe(56)

  await page.reload()
  await expect(page.locator('.sidebar')).toBeVisible()
  expect(await widthOf()).toBe(56)

  await page.getByRole('button', { name: '展开目录' }).click()
  await expect.poll(widthOf).toBe(208)
})

test('图框图签：多选单元格批量修改样式并导出 v2 JSON', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  const cells = page.locator('.grid-cell')
  await cells.nth(0).click()
  await cells.nth(2).click({ modifiers: ['Shift'] })
  await expect(page.locator('.multi-note')).toContainText('已选 3 个单元格')

  const fontSize = page.locator('.right-panel input[type="number"]')
  await fontSize.fill('9')
  await fontSize.dispatchEvent('change')

  await page.waitForFunction(() => {
    const raw = window.localStorage.getItem('dls.sheet-template.v2')
    if (!raw) return false
    const doc = JSON.parse(raw)
    return doc.schemaVersion === 2 && Array.isArray(doc.template?.titleBlock?.grid?.cells)
  })
  const saved = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('dls.sheet-template.v2')!),
  )
  expect(saved.schemaVersion).toBe(2)
  expect(saved.values).toBeUndefined()
  expect(saved.customFields).toBeUndefined()
  const sized = saved.template.titleBlock.grid.cells.filter(
    (cell: { fontSize?: number }) => cell.fontSize === 9,
  )
  expect(sized.length).toBeGreaterThanOrEqual(3)
})
