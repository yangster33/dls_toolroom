import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'

/**
 * 标准库端到端测试。
 *
 * 数据来自 public/data/standards 静态包，不再依赖 Django 后端；
 * 后端不可用时也要能跑（页面统计 502 不影响标准库）。
 */

async function openStandards(page: Page): Promise<void> {
  await page.goto('/standards', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('table.std-table tbody tr').first()).toBeVisible({
    timeout: 30_000,
  })
}

test.describe('标准库（静态数据包）', () => {
  // 首屏要加载 10,140 条静态数据；全量并发时给足预算，但断言不变。
  test.describe.configure({ timeout: 120_000 })

  test('列表加载 10,140 条并展示首屏', async ({ page }) => {
    await openStandards(page)
    await expect(page.locator('.page-sub, .head-sub')).toContainText('10140')
    await expect(page.locator('.result-count')).toContainText('命中')
    const rows = await page.locator('table.std-table tbody tr').count()
    expect(rows).toBeGreaterThan(0)
    await expect(page.locator('.pager')).toContainText('/')
  })

  test('URL 筛选可还原，标签与状态写入 URL', async ({ page }) => {
    await page.goto('/standards?status=current&tag=tech:5g', {
      waitUntil: 'domcontentloaded',
    })
    await expect(page.locator('table.std-table tbody tr').first()).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.locator('.active-chip').first()).toContainText('状态：现行')
    await expect(page.locator('.active-chip').nth(1)).toContainText('标签：5G')
    await expect(page.locator('.tag-filter.active')).toHaveCount(1)
    const count = await page.locator('table.std-table tbody tr').count()
    expect(count).toBeGreaterThan(0)
  })

  test('标准类型排序与自定义顺序', async ({ page }) => {
    await openStandards(page)
    await page.locator('.result-tools select').first().selectOption('category')
    await expect(page.locator('table.std-table tbody tr .nature-badge').first()).toHaveText(
      '强制性',
    )

    await page.locator('.type-order-btn').click()
    await expect(page.locator('.type-order-dialog')).toBeVisible()
    await expect(page.locator('.type-order-item')).toHaveCount(8)
    await page.locator('.type-order-item').first().getByRole('button', { name: /下移/ }).click()
    await page.getByRole('button', { name: '完成' }).click()
    await expect(page.locator('table.std-table tbody tr .nature-badge').first()).toHaveText(
      '推荐性',
    )
  })

  test('搜索写入 URL 并返回结果', async ({ page }) => {
    await openStandards(page)
    await page.locator('#std-search').fill('光缆')
    await expect(page).toHaveURL(/q=/)
    await expect(page.locator('table.std-table tbody tr').first()).toBeVisible()
  })

  test('点击行进入详情并显示元数据', async ({ page }) => {
    await openStandards(page)
    const firstCode = (
      await page.locator('table.std-table tbody tr .code-text').first().innerText()
    ).trim()
    await page.locator('table.std-table tbody tr').first().click()
    await expect(page.locator('.detail-page .code')).toHaveText(firstCode)
    await expect(page.locator('.detail-page .meta-grid')).toBeVisible()
    await expect(page).toHaveURL(/\/standards\/[0-9a-f]+/)
  })

  test('引用篮：加入、刷新保留、备注、上移、多选导出文本', async ({ page }) => {
    await openStandards(page)
    const addButtons = page.locator('table.std-table tbody tr .add-btn')
    await addButtons.nth(0).click()
    await addButtons.nth(1).click()
    await expect(page.locator('.cart-badge')).toHaveText('2')

    const firstCode = await page.locator('table.std-table tbody tr .code-text').nth(0).innerText()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('table.std-table tbody tr').first()).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.locator('.cart-badge')).toHaveText('2')

    await page.locator('.cart-trigger').click()
    await expect(page.locator('.cart-drawer')).toBeVisible()
    await expect(page.locator('.cart-item')).toHaveCount(2)
    await expect(page.locator('.cart-item .item-code').first()).toHaveText(firstCode)

    await page.locator('.cart-toolbar').getByRole('button', { name: '类型顺序' }).click()
    await expect(page.locator('.type-order-dialog')).toBeVisible()
    await page.getByRole('button', { name: '完成' }).click()

    const note = page.locator('.cart-item .note-input').first()
    await note.fill('用于第五章')
    await note.blur()
    await page.locator('.cart-item .tiny-btn').nth(1).click()
    await expect(page.locator('.cart-item .item-code').first()).not.toHaveText(firstCode)

    await page.getByRole('button', { name: '导出选中' }).click()
    await expect(page.locator('.export-dialog')).toBeVisible()
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: '导出', exact: true }).click()
    const download = await downloadPromise
    const path = await download.path()
    expect(path).toBeTruthy()
    expect(fs.statSync(path!).size).toBeGreaterThan(20)
    await download.delete()
  })

  test('引用篮拖拽排序并持久化', async ({ page }) => {
    await openStandards(page)
    const addButtons = page.locator('table.std-table tbody tr .add-btn')
    for (let index = 0; index < 3; index += 1) await addButtons.nth(index).click()
    await page.locator('.cart-trigger').click()
    await expect(page.locator('.cart-item')).toHaveCount(3)

    const before = await page.locator('.cart-item .item-code').allInnerTexts()
    await page.locator('.cart-item .drag-handle').first().dragTo(page.locator('.cart-item').nth(2))
    await expect(page.locator('.cart-item .item-code').first()).toHaveText(before[1]!)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('table.std-table tbody tr').first()).toBeVisible({
      timeout: 30_000,
    })
    await page.locator('.cart-trigger').click()
    await expect(page.locator('.cart-item .item-code').first()).toHaveText(before[1]!)
  })

  test('引用篮 JSON 导出 / 清空 / 导入', async ({ page }) => {
    await openStandards(page)
    await page.locator('table.std-table tbody tr .add-btn').nth(0).click()
    await page.locator('table.std-table tbody tr .add-btn').nth(1).click()
    await page.locator('.cart-trigger').click()
    await expect(page.locator('.cart-item')).toHaveCount(2)

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: '导出 JSON' }).click()
    const download = await downloadPromise
    const jsonPath = await download.path()
    expect(jsonPath).toBeTruthy()

    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: '清空' }).click()
    await expect(page.locator('.cart-item')).toHaveCount(0)

    await page.locator('.hidden-input').setInputFiles(jsonPath!)
    await expect(page.locator('.cart-item')).toHaveCount(2)
    await download.delete()
  })

  test('导出 Word / Excel 文件可下载', async ({ page }) => {
    await openStandards(page)
    await page.locator('table.std-table tbody tr .add-btn').first().click()
    await page.locator('.cart-trigger').click()
    await page.getByRole('button', { name: '导出选中' }).click()

    const docxPromise = page.waitForEvent('download')
    await page.locator('.format-tab').filter({ hasText: 'Word' }).click()
    await page.getByRole('button', { name: '导出', exact: true }).click()
    const docx = await docxPromise
    const docxPath = await docx.path()
    expect(docxPath).toBeTruthy()
    expect(fs.statSync(docxPath!).size).toBeGreaterThan(1000)
    await docx.delete()

    await expect(page.locator('.export-dialog')).toBeHidden()
    await page.getByRole('button', { name: '导出选中' }).click()
    const xlsxPromise = page.waitForEvent('download')
    await page.locator('.format-tab').filter({ hasText: 'Excel' }).click()
    await page.getByRole('button', { name: '导出', exact: true }).click()
    const xlsx = await xlsxPromise
    const xlsxPath = await xlsx.path()
    expect(xlsxPath).toBeTruthy()
    expect(fs.statSync(xlsxPath!).size).toBeGreaterThan(1000)
    await xlsx.delete()
  })

  test('375px 无横向溢出，移动端筛选/引用篮可用', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto('/standards', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('.std-card').first()).toBeVisible({ timeout: 30_000 })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBe(0)

    await expect(page.locator('.std-card').first()).toBeVisible()
    await page.locator('.mobile-filter-btn').click()
    await expect(page.locator('.filter-panel')).toHaveClass(/open/)
    await page.getByRole('button', { name: /查看 .* 条结果/ }).click()
    await expect(page.locator('.filter-panel')).not.toHaveClass(/open/)

    await page.locator('.std-card .add-btn').first().click()
    await page.locator('.cart-trigger').click()
    await expect(page.locator('.cart-drawer')).toBeVisible()
    await page.locator('.cart-head .icon-btn').click()
    await expect(page.locator('.cart-drawer')).toBeHidden()
  })
})
