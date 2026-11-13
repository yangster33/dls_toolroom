import { test, expect } from '@playwright/test'

test('机房平面图：画布、阶段、锁定、导出与手绘房间', async ({ page }) => {
  await page.goto('/tools/room_layout')

  await expect(page.getByRole('heading', { level: 1, name: /机房平面图/ })).toBeVisible()
  await expect(page.locator('.room-canvas svg')).toBeVisible()
  await expect(page.getByText('工作流')).toBeVisible()
  await expect(page.locator('.stage-item').first()).toContainText('房间轮廓')
  await expect(page.getByRole('button', { name: '手动生成' })).toHaveClass(/is-active/)
  await expect(page.getByText(/^机柜 0\/22/)).toBeVisible()

  // 手动模式：先生成机柜列，再生成机柜，而不是页面加载就自动生成
  await page.locator('.stage-generate').click()
  await expect(page.locator('.row-band')).toHaveCount(2)
  await expect(page.locator('.stage-item').nth(2)).toContainText('待生成')
  await page.locator('.stage-item').nth(2).click()
  await page.getByRole('button', { name: '生成本步' }).click()
  await expect(page.getByText(/^机柜 22\/22/)).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))

  const box = await page.locator('.room-canvas svg').boundingBox()
  expect(box).not.toBeNull()
  const at = (x: number, y: number) => ({
    x: box!.x + box!.width * x,
    y: box!.y + box!.height * y,
  })

  // 在机柜阶段放一台锁定柜，再取消固定
  await page.locator('.tool-button').filter({ hasText: /^机柜$/ }).click()
  await expect(page.locator('.tool-button.is-active')).toHaveText('机柜')
  await page.mouse.click(at(0.5, 0.5).x, at(0.5, 0.5).y)
  await expect(page.getByText(/^机柜 \d+\/\d+$/)).toBeVisible()
  await expect(page.getByRole('button', { name: '撤销' })).toBeEnabled()

  // 刚放置的机柜会自动选中，取消固定后应回到自动项
  const unlock = page.getByRole('button', { name: '取消固定' })
  await expect(unlock).toBeVisible()
  await unlock.click()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'JSON', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('room-layout.json')

  await page.screenshot({ path: 'test-results/room-layout.png', fullPage: true })

  // 手绘任意多边形：画墙 → 闭合 → 拖顶点
  await page.locator('.tool-button').filter({ hasText: /^画墙$/ }).click()
  const corners = [at(0.2, 0.2), at(0.8, 0.23), at(0.8, 0.8), at(0.2, 0.8)]
  for (const corner of corners) await page.mouse.click(corner.x, corner.y)
  await page.mouse.click(corners[0]!.x, corners[0]!.y)
  await expect(page.locator('.vertex-handle')).toHaveCount(4)
  const before = await page.locator('.room-outline').getAttribute('points')
  const beforePoints = before!.split(' ').map((pair) => pair.split(',').map(Number))
  expect(beforePoints[0]![1]).toBe(beforePoints[1]![1])

  const handle = page.locator('.vertex-handle').first()
  const handleBox = await handle.boundingBox()
  expect(handleBox).not.toBeNull()
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox!.x + 36, handleBox!.y + 24, { steps: 4 })
  await expect(page.locator('.preview-outline')).toBeVisible()
  await expect(page.locator('.dim-text.is-preview').first()).toBeVisible()
  await page.mouse.up()
  await expect
    .poll(async () => page.locator('.room-outline').getAttribute('points'))
    .not.toBe(before)
  await expect(page.locator('.preview-outline')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/room-layout-drawn.png', fullPage: true })

  // 切回自动接力：下游立即重算
  await page.getByRole('button', { name: '自动接力' }).click()
  await expect(page.getByText(/^线缆 \d+\.\d+ m/)).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: 'test-results/room-layout-auto.png', fullPage: true })

  // 双击顶点只删除，不应误插新点
  await page.locator('.vertex-hit').first().dblclick()
  await expect(page.locator('.vertex-handle')).toHaveCount(3)
})

test('L 形房间：自动走线架在室内绕行', async ({ page }) => {
  await page.goto('/tools/room_layout')
  await page.locator('.tool-button').filter({ hasText: /^画墙$/ }).click()
  const box = await page.locator('.room-canvas svg').boundingBox()
  expect(box).not.toBeNull()
  const at = (x: number, y: number) => ({
    x: box!.x + box!.width * x,
    y: box!.y + box!.height * y,
  })
  const corners = [
    at(0.2, 0.2),
    at(0.8, 0.2),
    at(0.8, 0.5),
    at(0.5, 0.5),
    at(0.5, 0.8),
    at(0.2, 0.8),
  ]
  for (const corner of corners) await page.mouse.click(corner.x, corner.y)
  await page.mouse.click(corners[0]!.x, corners[0]!.y)
  await expect(page.locator('.vertex-handle')).toHaveCount(6)

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('button', { name: '生成全部' }).first().click()
  expect(await page.locator('.tray-line').count()).toBeGreaterThan(0)
  const outside = page.locator('.check-item').filter({ hasText: '走线架越界' })
  await expect(outside.locator('.check-actual')).toHaveText('全部在内')
  await page.screenshot({ path: 'test-results/room-layout-lshape.png', fullPage: true })
})

test('斜向行带：设置角度后自动补柜并旋转', async ({ page }) => {
  await page.goto('/tools/room_layout')
  await page.locator('.stage-item').nth(1).click()
  await page.getByRole('button', { name: '加一行' }).click()
  const box = await page.locator('.room-canvas svg').boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height * 0.5)

  const angle = page.locator('label.field').filter({ hasText: '角度°' }).locator('input')
  await angle.fill('30')
  await angle.press('Tab')
  await expect(page.locator('.row-band[transform*="rotate(30"]')).toHaveCount(1)

  await page.locator('.stage-item').nth(2).click()
  await page.getByRole('button', { name: '生成本步' }).click()
  await expect(page.locator('.equipment[transform*="rotate(30"]').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: 'test-results/room-layout-rotated.png', fullPage: true })
})
