import { expect, test } from '@playwright/test'

const selectionTools = ['cable_sizing', 'battery_sizing', 'dc_power_cabinet', 'hvac_cooling']

test('四个选型工具右栏吸顶、折叠与定位入口一致', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  for (const tool of selectionTools) {
    await page.goto(`/tools/${tool}`)
    await expect(page.locator('.output-column')).toHaveCSS('position', 'sticky')
    await expect(page.locator('details.verdict')).toHaveAttribute('open', '')
    await expect(page.locator('details.check-panel')).toHaveAttribute('open', '')

    const locator = page.locator('.trace-locator-btn').first()
    await expect(locator).toBeVisible()
    await locator.click()
    await expect(page.locator('.trace-locator-menu')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.trace-locator-menu')).toBeHidden()
  }

  expect(errors).toEqual([])
})

test('右栏吸顶、折叠、定位菜单与 chip 回跳', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/hvac_cooling')

  const output = page.locator('.output-column')
  const verdict = page.locator('details.verdict')
  const checkPanel = page.locator('details.check-panel')

  const before = await output.boundingBox()
  await page.evaluate(() => window.scrollBy(0, 900))
  await page.waitForTimeout(400)
  const after = await output.boundingBox()
  expect(before).not.toBeNull()
  expect(after).not.toBeNull()
  expect(after!.y).toBeLessThan(before!.y - 100)
  expect(after!.y).toBeLessThan(120)

  await verdict.locator('summary.verdict-top').click()
  await expect(verdict).not.toHaveAttribute('open', '')
  await verdict.locator('summary.verdict-top').click()

  await checkPanel.locator('summary.panel-head').click()
  await expect(checkPanel).not.toHaveAttribute('open', '')
  await checkPanel.locator('summary.panel-head').click()

  await page.locator('[data-symbol="A"] .trace-locator-btn').click()
  const menu = page.locator('.trace-locator-menu')
  await expect(menu).toBeVisible()
  const items = menu.locator('.trace-locator-item')
  await expect(items.first()).toBeVisible()
  await expect(items.first()).toContainText('计算书')
  await items.first().click()
  await expect(menu).toBeHidden()

  const card = page.locator('#check-area-index')
  if (!(await card.evaluate((element) => (element as HTMLDetailsElement).open))) {
    await card.locator('summary.check-item-head').click()
  }

  const chip = page.locator('#check-area-index .symbol-chip[data-symbol="A"]').first()
  await page.locator('[data-symbol="A"]').first().hover()
  await expect(chip).toHaveClass(/is-symbol-active/)
  await chip.click()
  const activeSymbol = await page.evaluate(
    () => document.activeElement?.closest('[data-symbol]')?.getAttribute('data-symbol') ?? '',
  )
  expect(activeSymbol).toBe('A')

  await page.setViewportSize({ width: 1024, height: 768 })
  await page.reload()
  const position = await page.locator('.output-column').evaluate((element) => {
    return getComputedStyle(element).position
  })
  expect(position).toBe('static')
})
