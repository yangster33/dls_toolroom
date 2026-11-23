import { test, expect } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'

// 图框/DXF/ZIP 导出涉及画布与压缩，全量并发时给足预算。
test.describe.configure({ timeout: 120_000 })

/**
 * 图框图签页冒烟：
 * 两栏工作台加载 → 双状态面板 → 切图幅 → 预览 → 导出 JSON；并验证画布吸顶。
 */
test('图框图签：两栏布局、双状态面板与导出 JSON', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')

  await expect(page.getByRole('heading', { level: 1, name: '图框图签生成' })).toBeVisible()
  await expect(page.locator('.canvas-panel')).toBeVisible()
  const inspector = page.locator('.inspector')
  await expect(inspector).toBeVisible()
  await expect(page.locator('.left-panel')).toHaveCount(0)
  await expect(page.locator('.right-panel')).toHaveCount(0)

  // 图签编辑：检查器只留图签 / 单元格相关组
  await expect(inspector.getByRole('heading', { name: '单元格' })).toBeVisible()
  await expect(inspector.getByRole('heading', { name: '图签', exact: true })).toBeVisible()
  await expect(inspector.getByRole('heading', { name: '图幅' })).toHaveCount(0)
  await expect(inspector.getByRole('heading', { name: '边距 / 图框' })).toHaveCount(0)
  await expect(page.locator('.view-group-head > span:first-child')).toHaveText(['图签', '辅助'])

  // 图纸预览：检查器只留图框相关组，单元格面板与摘要都消失
  await page.getByRole('button', { name: '图纸预览' }).click()
  await expect(inspector.getByRole('heading', { name: '图幅' })).toBeVisible()
  await expect(inspector.getByRole('heading', { name: '边距 / 图框' })).toBeVisible()
  await expect(inspector.getByRole('heading', { name: '字体 / 分区字高' })).toBeVisible()
  await expect(inspector.getByRole('heading', { name: '图签', exact: true })).toHaveCount(0)
  await expect(inspector.getByRole('heading', { name: '单元格' })).toHaveCount(0)
  await expect(inspector.getByRole('heading', { name: '校验' })).toBeVisible()
  await expect(page.locator('.view-group-head > span:first-child')).toHaveText(['图框', '辅助'])

  await page.getByRole('button', { name: 'A3', exact: true }).click()
  await expect(page.locator('.canvas-status')).toContainText('A3 横版 420×297mm')

  // 检查器分组可折叠
  await expect(inspector.locator('#sheet-group-margin')).toBeVisible()
  await inspector.getByRole('button', { name: '收起边距图框' }).click()
  await expect(inspector.locator('#sheet-group-margin')).toBeHidden()
  await inspector.getByRole('button', { name: '展开边距图框' }).click()
  await expect(inspector.locator('#sheet-group-margin')).toBeVisible()

  // 回到图签编辑：单元格恢复，图框组消失
  await page.getByRole('button', { name: '图签编辑' }).click()
  await expect(inspector.getByRole('heading', { name: '单元格' })).toBeVisible()
  await expect(inspector.getByRole('heading', { name: '图签', exact: true })).toBeVisible()
  await expect(inspector.getByRole('heading', { name: '图幅' })).toHaveCount(0)
  await expect(page.locator('.view-group-head > span:first-child')).toHaveText(['图签', '辅助'])

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /导出 JSON/ }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^sheet-A3-.*\.json$/)
  await download.delete()
})

test('图签编辑：单元格样式所见即所得，修改后自动标记自定义', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  await page.getByRole('button', { name: '展开图签模板' }).click()
  await expect(page.getByRole('button', { name: 'GB 风格' })).toHaveClass(/active/)

  const cell = page.locator('.grid-cell').filter({ hasText: 'DLS-RL-001' }).first()
  await cell.click()
  const fontSize = page.locator('.inspector .style-grid input[type="number"]')
  await fontSize.fill('9')
  await fontSize.dispatchEvent('change')

  // 可见文字由 SVG 叠层画，font-size 就是纸面 mm（与预览/DXF 同源）
  await expect(
    page.locator('.grid-text-layer text[data-cell-id="code-value"][data-group="titleBlock.value"]'),
  ).toHaveAttribute('font-size', '9')
  await expect(cell.locator('.cell-value')).toHaveText('DLS-RL-001')
  await expect(page.locator('.segmented-state')).toHaveClass(/active/)

  await page.getByRole('button', { name: 'GB 风格' }).click()
  await expect(page.getByRole('button', { name: 'GB 风格' })).toHaveClass(/active/)
  await expect(page.locator('.segmented-state')).not.toHaveClass(/active/)
})

test('图签编辑：短单元格的预设与用户文字与图纸一致，排在同一行', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  // GB 模板“材料”格：图纸预览里是“材料 —”同行左右排；SVG 叠层必须同一 y
  const materialLabel = page.locator(
    '.grid-text-layer text[data-cell-id="material-label"][data-group="titleBlock.label"]',
  )
  const materialValue = page.locator(
    '.grid-text-layer text[data-cell-id="material-label"][data-group="titleBlock.value"]',
  )
  await expect(materialLabel).toHaveCount(1)
  await expect(materialValue).toHaveCount(1)
  const materialLabelY = Number(await materialLabel.getAttribute('y'))
  const materialValueY = Number(await materialValue.getAttribute('y'))
  expect(materialValueY).toBeCloseTo(materialLabelY, 3)
  await expect(materialLabel).toHaveAttribute('text-anchor', 'start')
  await expect(materialValue).toHaveAttribute('text-anchor', 'end')

  // 高单元格（极简模板的图号格）仍是上下排：label 顶部、value 中部
  await page.getByRole('button', { name: '展开图签模板' }).click()
  await page.getByRole('button', { name: '极简' }).click()
  const numberLabel = page.locator(
    '.grid-text-layer text[data-cell-id="m-no"][data-group="titleBlock.label"]',
  )
  const numberValue = page.locator(
    '.grid-text-layer text[data-cell-id="m-no"][data-group="titleBlock.value"]',
  )
  await expect(numberLabel).toHaveAttribute('dominant-baseline', 'text-before-edge')
  await expect(numberValue).toHaveAttribute('dominant-baseline', 'middle')
  const numberLabelY = Number(await numberLabel.getAttribute('y'))
  const numberValueY = Number(await numberValue.getAttribute('y'))
  expect(numberValueY).toBeGreaterThan(numberLabelY)
})

test('图框图签：右侧无内部滚动条，画布吸顶跟随窗口', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 640 })
  await page.goto('/tools/sheet_template')
  await expect(page.locator('.canvas-panel')).toBeVisible()
  await expect(page.locator('.inspector')).toBeVisible()
  await expect(page.locator('.sidebar')).toBeVisible()

  const before = await page.evaluate(() => {
    const canvas = document.querySelector('.canvas-panel')!.getBoundingClientRect()
    const inspector = document.querySelector('.inspector')!
    const grid = document.querySelector('.grid-tab')?.getBoundingClientRect()
    return {
      viewport: window.innerHeight,
      canvasTop: Math.round(canvas.top),
      canvasHeight: Math.round(canvas.height),
      gridHeight: grid ? Math.round(grid.height) : 0,
      inspectorTop: Math.round(inspector.getBoundingClientRect().top),
      inspectorScrollHeight: inspector.scrollHeight,
      inspectorClientHeight: inspector.clientHeight,
    }
  })
  expect(before.canvasHeight).toBeGreaterThanOrEqual(before.viewport - 96)
  expect(before.canvasHeight).toBeLessThanOrEqual(before.viewport - 92)
  expect(before.gridHeight).toBeGreaterThan(300)
  expect(before.inspectorScrollHeight).toBeLessThanOrEqual(before.inspectorClientHeight + 1)

  const target = Math.max(0, before.canvasTop - 78)
  await page.evaluate((y) => window.scrollTo(0, y), target)
  await page.waitForFunction((y) => Math.round(window.scrollY) === y, target)

  const after = await page.evaluate(() => {
    const canvas = document.querySelector('.canvas-panel')!.getBoundingClientRect()
    const inspector = document.querySelector('.inspector')!.getBoundingClientRect()
    const sidebar = document.querySelector('.sidebar')!.getBoundingClientRect()
    return {
      canvasTop: Math.round(canvas.top),
      canvasBottom: Math.round(canvas.bottom),
      inspectorTop: Math.round(inspector.top),
      sidebarTop: Math.round(sidebar.top),
      sidebarBottom: Math.round(sidebar.bottom),
      viewport: window.innerHeight,
    }
  })
  expect(after.canvasTop).toBeGreaterThanOrEqual(76)
  expect(after.canvasTop).toBeLessThanOrEqual(80)
  expect(after.canvasBottom).toBeLessThanOrEqual(after.viewport)
  expect(after.inspectorTop).toBeLessThan(before.inspectorTop)
  expect(after.sidebarTop).toBeGreaterThanOrEqual(0)
  expect(after.sidebarBottom).toBeLessThanOrEqual(after.viewport + 2)

  await page.getByRole('button', { name: '图纸预览' }).click()
  const preview = await page.evaluate(() => {
    const canvas = document.querySelector('.canvas-panel')!.getBoundingClientRect()
    return {
      top: Math.round(canvas.top),
      height: Math.round(canvas.height),
      viewport: window.innerHeight,
    }
  })
  expect(preview.height).toBeGreaterThanOrEqual(preview.viewport - 96)
  expect(preview.height).toBeLessThanOrEqual(preview.viewport - 92)
  expect(preview.top).toBeGreaterThanOrEqual(76)
  expect(preview.top).toBeLessThanOrEqual(80)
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

  const fontSize = page.locator('.inspector .style-grid input[type="number"]')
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

test('图纸预览：滚轮缩放与左键平移', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  await page.getByRole('button', { name: '图纸预览' }).click()

  const canvas = page.locator('.sheet-canvas')
  const before = await canvas.evaluate((element) => element.getBoundingClientRect().width)
  await canvas.hover({ position: { x: 60, y: 60 } })
  await page.mouse.wheel(0, -800)
  await expect(page.locator('.zoom-label')).not.toHaveText('适应')
  const after = await canvas.evaluate((element) => element.getBoundingClientRect().width)
  expect(after).toBeGreaterThan(before)

  const scroll = page.locator('.canvas-scroll')
  await expect
    .poll(() => scroll.evaluate((element) => element.scrollWidth > element.clientWidth))
    .toBe(true)
  const leftBefore = await scroll.evaluate((element) => element.scrollLeft)
  const box = (await scroll.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40)
  await page.mouse.up()
  await expect.poll(() => scroll.evaluate((element) => element.scrollLeft)).not.toBe(leftBefore)
})

test('A3+ 加长图幅只有横版，并支持批量导出单个 DXF / ZIP', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.evaluate(() => localStorage.clear())
  await page.reload()

  await page.getByRole('button', { name: '图纸预览' }).click()
  await page.getByRole('button', { name: 'A3+1', exact: true }).click()
  await expect(page.locator('.canvas-status')).toContainText('A3+1 横版 840×297mm')
  await expect(page.getByRole('button', { name: '竖版', exact: true })).toBeDisabled()

  await page.getByRole('button', { name: '展开导出' }).click()
  const matrixRows = page.locator('.batch-table tbody tr')
  await expect(matrixRows.nth(3)).toContainText('A3+1')
  await expect(matrixRows.nth(3).locator('input').nth(1)).toBeDisabled()
  await expect(matrixRows.nth(4)).toContainText('A3+1/2')
  await expect(matrixRows.nth(4).locator('input').nth(1)).toBeDisabled()

  await page.getByRole('button', { name: '清空' }).click()
  await matrixRows.nth(6).locator('input').nth(0).check()
  await matrixRows.nth(7).locator('input').nth(1).check()
  await expect(page.getByRole('button', { name: '导出 2 个图幅' })).toBeEnabled()

  const singleDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 2 个图幅' }).click()
  const single = await singleDownload
  expect(single.suggestedFilename()).toBe('sheet-batch-2.dxf')
  await single.delete()

  await page.locator('.batch-export select').selectOption('zip')
  const zipDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 2 个图幅' }).click()
  const zip = await zipDownload
  expect(zip.suggestedFilename()).toBe('sheet-pack.zip')
  await zip.delete()
})

test('导入：v2 JSON 恢复文档，旧版 JSON 被拒绝', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.getByRole('button', { name: '展开图签模板' }).click()

  const widthInput = page.locator('#sheet-group-title-block .field-grid.two input').first()
  await widthInput.fill('200')
  await widthInput.press('Tab')
  await expect(widthInput).toHaveValue('200')

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /导出 JSON/ }).click()
  const download = await downloadPromise
  const buffer = readFileSync((await download.path())!)

  // 改掉再导入，确认恢复的是导出的那一份
  await widthInput.fill('181')
  await widthInput.press('Tab')
  await expect(widthInput).toHaveValue('181')

  await page.locator('.hidden-file').setInputFiles({
    name: 'sheet.json',
    mimeType: 'application/json',
    buffer,
  })
  await expect(page.locator('.status-toast')).toContainText('JSON 已导入并通过 Schema 校验')
  await expect(widthInput).toHaveValue('200')

  await page.locator('.hidden-file').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"schemaVersion":1}'),
  })
  await expect(page.locator('.status-toast')).toContainText('旧版 JSON')
  await expect(widthInput).toHaveValue('200')
  await download.delete()
})

test('撤销 / 重做：边距改动可回退与恢复', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.getByRole('button', { name: '图纸预览' }).click()

  const topMargin = page.locator('#sheet-group-margin .field-grid.two input').nth(1)
  const before = await topMargin.inputValue()
  await topMargin.fill('12')
  await topMargin.press('Tab')
  await expect(topMargin).toHaveValue('12')

  // 焦点移出输入框，快捷键才会命中 window 上的处理器
  await page.locator('.scope-note').click()
  await page.keyboard.press('Control+z')
  await expect(topMargin).toHaveValue(before)
  await expect(page.locator('.status-toast')).toContainText('已撤销')

  await page.keyboard.press('Control+Shift+z')
  await expect(topMargin).toHaveValue('12')
  await expect(page.locator('.status-toast')).toContainText('已重做')
})

test('草稿：刷新后保留；坏草稿只提示并可忽略', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')
  await page.getByRole('button', { name: '图纸预览' }).click()
  const leftMargin = page.locator('#sheet-group-margin .field-grid.two input').nth(3)

  await leftMargin.fill('12')
  await leftMargin.press('Tab')
  // 等 250ms 防抖写入完成，再刷新验证草稿恢复
  await page.waitForFunction((expected) => {
    const raw = localStorage.getItem('dls.sheet-template.v2')
    return raw ? JSON.parse(raw).template.margins.left === expected : false
  }, 12)
  await page.reload()
  // 刷新后默认回到图签编辑页签，需要重新切到预览看边距
  await page.getByRole('button', { name: '图纸预览' }).click()
  await expect(leftMargin).toHaveValue('12')

  // 越界边距 → 保存的是坏草稿：刷新后只提示，不覆盖当前文档
  await leftMargin.fill('999')
  await leftMargin.press('Tab')
  await page.waitForFunction((expected) => {
    const raw = localStorage.getItem('dls.sheet-template.v2')
    return raw ? JSON.parse(raw).template.margins.left === expected : false
  }, 999)
  await page.reload()
  await expect(page.locator('.draft-notice')).toContainText('检测到上次本地草稿')
  await page.getByRole('button', { name: '图纸预览' }).click()
  await expect(leftMargin).toHaveValue('25')

  await page.getByRole('button', { name: '忽略' }).click()
  await expect(page.locator('.draft-notice')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('dls.sheet-template.v2'))).toBeNull()
})

test('单文件导出：JSON / DXF / 图纸页 的文件名和内容', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/tools/sheet_template')

  const jsonPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /导出 JSON/ }).click()
  const jsonDownload = await jsonPromise
  expect(jsonDownload.suggestedFilename()).toBe('sheet-A2-landscape.json')
  const data = JSON.parse(readFileSync((await jsonDownload.path())!, 'utf8')) as {
    schemaVersion: number
  }
  expect(data.schemaVersion).toBe(2)
  await jsonDownload.delete()

  await page.getByRole('button', { name: '图纸预览' }).click()
  await page.getByRole('button', { name: '展开导出' }).click()
  const dxfPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'DXF', exact: true }).click()
  const dxfDownload = await dxfPromise
  expect(dxfDownload.suggestedFilename()).toBe('sheet-A2-landscape.dxf')
  const dxf = readFileSync((await dxfDownload.path())!, 'utf8')
  expect(dxf).toContain('SHEET-FRAME')
  expect(dxf).toContain('SHEET-TITLE')
  await dxfDownload.delete()

  // 图纸页：出图内核契约，供其他画布引用图框与内容区
  const pagePromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '图纸页', exact: true }).click()
  const pageDownload = await pagePromise
  expect(pageDownload.suggestedFilename()).toBe('sheet-A2-landscape.page.json')
  const sheetPage = JSON.parse(readFileSync((await pageDownload.path())!, 'utf8')) as {
    format: string
    version: number
    unit: string
    axes: string
    contentArea: { w: number; h: number }
    frame: { w: number; h: number }
    entities: { lines: unknown[]; texts: unknown[] }
  }
  expect(sheetPage.format).toBe('dls.sheet-page')
  expect(sheetPage.version).toBe(1)
  expect(sheetPage.unit).toBe('mm')
  expect(sheetPage.axes).toBe('y-down')
  expect(sheetPage.contentArea.h).toBeLessThan(sheetPage.frame.h)
  expect(sheetPage.entities.lines.length).toBeGreaterThan(0)
  expect(sheetPage.entities.texts.length).toBeGreaterThan(0)
  // 留一份真实产物给 scripts/sheet-page-preview.mjs 做消费端验证
  mkdirSync('test-results', { recursive: true })
  await pageDownload.saveAs('test-results/sheet-page-A2-landscape.page.json')
})
