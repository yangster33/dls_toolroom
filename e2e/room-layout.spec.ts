import { test, expect } from '@playwright/test'

test('机房平面图：默认只开放第 1 步房间轮廓', async ({ page }) => {
  await page.goto('/tools/room_layout')

  await expect(page.getByRole('heading', { level: 1, name: /机房平面图/ })).toBeVisible()
  await expect(page.locator('.room-canvas svg')).toBeVisible()
  await expect(page.getByText('工作流')).toBeVisible()

  // 只出现第 1 步；后续步骤不是“禁用”，而是不渲染
  await expect(page.locator('.step-item')).toHaveCount(1)
  await expect(page.locator('.step-item').first()).toContainText('房间轮廓')
  await expect(page.getByText(/当前仅开放第 1 步/)).toBeVisible()

  // 下游的模式、生成、目标、配套/机柜/走线工具都不应出现
  await expect(page.getByRole('button', { name: '手动生成' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '生成全部' })).toHaveCount(0)
  await expect(page.locator('.stage-actions .btn').filter({ hasText: /^机柜$/ })).toHaveCount(0)
  await expect(page.locator('.stage-actions .btn').filter({ hasText: /^电源$/ })).toHaveCount(0)
  await expect(page.locator('.stage-actions .btn').filter({ hasText: /^走线$/ })).toHaveCount(0)

  // 第 1 步工具仍在
  await expect(page.locator('.stage-actions .btn').filter({ hasText: /^画墙$/ })).toBeVisible()
  await expect(page.locator('.stage-actions .btn').filter({ hasText: /^加柱$/ })).toBeVisible()
  await expect(page.locator('.stage-actions .btn').filter({ hasText: /^加禁布$/ })).toBeVisible()
  await expect(page.locator('.tool-button').filter({ hasText: /^手型$/ })).toBeVisible()

  // 操作卡按钮体现当前工具，并露出放置参数
  await page.getByRole('button', { name: '加柱', exact: true }).click()
  await expect(page.locator('.stage-actions .btn.is-active')).toContainText('加柱')
  await expect(page.locator('.stage-actions .btn.is-active').filter({ hasText: /^加柱$/ })).toHaveCount(1)
  await expect(page.locator('.place-panel')).toBeVisible()

  // 画一个房间，验证顶点与拖拽预览仍工作
  await page
    .locator('.stage-actions .btn')
    .filter({ hasText: /^画墙$/ })
    .click()
  const pinPreview = async () => {
    await page.evaluate(() => window.scrollTo(0, 320))
    await page.waitForFunction(() => Math.round(window.scrollY) >= 300)
  }
  const at = async (x: number, y: number) => {
    await pinPreview()
    const box = await page.locator('.room-canvas svg').boundingBox()
    expect(box).not.toBeNull()
    return { x: box!.x + box!.width * x, y: box!.y + box!.height * y }
  }
  const corners = [await at(0.2, 0.2), await at(0.8, 0.23), await at(0.8, 0.8), await at(0.2, 0.8)]
  for (const corner of corners) await page.mouse.click(corner.x, corner.y)
  await page.mouse.click(corners[0]!.x, corners[0]!.y)
  await expect(page.locator('.vertex-handle')).toHaveCount(4)

  const handle = page.locator('.vertex-handle').first()
  await pinPreview()
  // 画完墙后布局还会走完一帧（参数卡收起、标注重排），等两帧再取坐标
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
  const handleBox = await handle.boundingBox()
  expect(handleBox).not.toBeNull()
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2)
  await page.mouse.down()
  await page.mouse.move(handleBox!.x + 36, handleBox!.y + 24, { steps: 4 })
  await expect(page.locator('.preview-outline')).toBeVisible()
  await expect(page.locator('.dim-text.dim-preview').first()).toBeVisible()
  await page.mouse.up()
  await expect(page.locator('.preview-outline')).toHaveCount(0)

  // 手型工具：拖拽改变 viewBox；空格临时手型
  const viewBoxBefore = await page.locator('.room-canvas svg').getAttribute('viewBox')
  await page.locator('.tool-button').filter({ hasText: /^手型$/ }).click()
  const panStart = await at(0.5, 0.5)
  const panEnd = await at(0.55, 0.55)
  await page.mouse.move(panStart.x, panStart.y)
  await page.mouse.down()
  await page.mouse.move(panEnd.x, panEnd.y, { steps: 4 })
  await page.mouse.up()
  await expect
    .poll(() => page.locator('.room-canvas svg').getAttribute('viewBox'))
    .not.toBe(viewBoxBefore)

  await page.locator('.tool-button').filter({ hasText: /^选择$/ }).click()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.down(' ')
  await expect(page.locator('.tool-button.is-active')).toContainText('手型')
  await page.keyboard.up(' ')
  await expect(page.locator('.tool-button.is-active')).toContainText('选择')

  // ---- 第 1 步：楼层 / 楼梯 / 门窗 ----
  await expect(page.locator('.step-finish')).toBeVisible()
  await expect(page.locator('.step-finish').getByText(/还没有门/)).toBeVisible()

  // 加 2F：默认复制 1F 轮廓，并切到 2F
  await page.locator('.level-add').click()
  await expect(page.locator('.level-tab')).toHaveCount(2)
  await expect(page.locator('.level-tab.is-active')).toContainText('2F')

  // 在 2F 放一部楼梯：起止层应为 2F → 1F，两端楼层都能看到
  await page
    .locator('.stage-actions .btn')
    .filter({ hasText: /^楼梯$/ })
    .click()
  const stairPoint = await at(0.52, 0.5)
  await page.mouse.click(stairPoint.x, stairPoint.y)
  await expect(page.locator('.stair-rect')).toHaveCount(1)

  // Ctrl+Z 撤销楼梯，Ctrl+Shift+Z 重做
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Control+z')
  await expect(page.locator('.stair-rect')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(page.locator('.stair-rect')).toHaveCount(1)

  await page.locator('.level-tab').filter({ hasText: '1F' }).click()
  await expect(page.locator('.level-tab.is-active')).toContainText('1F')
  await expect(page.locator('.stair-rect')).toHaveCount(1)

  // 房间正中放门无效，贴墙才有效
  await page
    .locator('.stage-actions .btn')
    .filter({ hasText: /^门$/ })
    .click()
  const centerPoint = await at(0.5, 0.5)
  await page.mouse.click(centerPoint.x, centerPoint.y)
  await expect(page.locator('.opening .op-panel')).toHaveCount(0)
  await expect(page.locator('.rl-toast')).toContainText('贴')

  // 点到底边中点（用顶点手柄算，避免依赖画布比例）
  const handleOf = async (index: number) => {
    await pinPreview()
    const box = await page.locator('.vertex-handle').nth(index).boundingBox()
    expect(box).not.toBeNull()
    return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
  }
  const p3 = await handleOf(2)
  const p4 = await handleOf(3)
  await page.mouse.click((p3.x + p4.x) / 2, (p3.y + p4.y) / 2)
  await expect(page.locator('.opening .op-panel')).toHaveCount(1)
  await expect(page.locator('.step-finish').getByText(/还没有门/)).toHaveCount(0)

  // Ctrl+Z 撤销放门，再重做回来
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Control+z')
  await expect(page.locator('.opening .op-panel')).toHaveCount(0)
  await page.keyboard.press('Control+Shift+z')
  await expect(page.locator('.opening .op-panel')).toHaveCount(1)

  // 墙厚双线 + 提示在画布外
  await expect(page.locator('.room-wall')).toBeVisible()
  await expect(page.locator('.rl-status-hint')).toContainText('门')

  // ---- 墙边：可选中、可拖、可改属性 ----
  await page.locator('.tool-button').filter({ hasText: /^选择$/ }).click()
  const v0 = await handleOf(0)
  const v1 = await handleOf(1)
  const edgeMid = { x: (v0.x + v1.x) / 2, y: (v0.y + v1.y) / 2 }
  await page.mouse.click(edgeMid.x, edgeMid.y)
  await expect(page.locator('.selection-card')).toContainText('墙边')
  await expect(page.locator('.edge-active')).toHaveCount(1)

  const p1yBefore = Number(await page.locator('.vertex-row input').nth(1).inputValue())
  const p3Before = await page.locator('.vertex-row input').nth(4).inputValue()
  const p4Before = await page.locator('.vertex-row input').nth(6).inputValue()
  await page.mouse.move(edgeMid.x, edgeMid.y)
  await page.mouse.down()
  await page.mouse.move(edgeMid.x, edgeMid.y + 28, { steps: 6 })
  await expect(page.locator('.preview-outline')).toBeVisible()
  await page.mouse.up()
  await expect(page.locator('.rl-toast')).toContainText('墙边')
  const p1yAfter = Number(await page.locator('.vertex-row input').nth(1).inputValue())
  expect(p1yAfter).not.toBe(p1yBefore)
  // 相邻竖边只缩短：对侧两个顶点（P3/P4）坐标不变
  await expect(page.locator('.vertex-row input').nth(4)).toHaveValue(p3Before)
  await expect(page.locator('.vertex-row input').nth(6)).toHaveValue(p4Before)

  const lengthField = page.locator('.selection-card .field input[type="number"]').first()
  await lengthField.fill('10000')
  await lengthField.press('Enter')
  await expect(page.locator('.rl-toast')).toContainText('已改为')

  // ---- 墙顶点：可选中、可改坐标 ----
  const v2 = await handleOf(2)
  await page.mouse.click(v2.x, v2.y)
  await expect(page.locator('.selection-card')).toContainText('墙顶点')
  await expect(page.locator('.vertex-handle.is-selected')).toHaveCount(1)
  await expect(page.locator('.vertex-row.is-selected')).toHaveCount(1)

  // 角度标注可开关
  await page.locator('.layer-toggle').filter({ hasText: '角度' }).locator('input').check()
  await expect(page.locator('.angle-text').first()).toBeVisible()
  await page.locator('.layer-toggle').filter({ hasText: '角度' }).locator('input').uncheck()

  // 辅助线：两点成线
  await page
    .locator('.stage-actions .btn')
    .filter({ hasText: /^辅助线$/ })
    .click()
  const cutStart = await at(0.45, 0.4)
  const cutEnd = await at(0.55, 0.4)
  await page.mouse.click(cutStart.x, cutStart.y)
  await page.mouse.click(cutEnd.x, cutEnd.y)
  await expect(page.locator('.guide-line')).toHaveCount(1)

  // 挖洞：在房间内画一个小面
  await page
    .locator('.stage-actions .btn')
    .filter({ hasText: /^挖洞$/ })
    .click()
  const hole = [
    await at(0.45, 0.45),
    await at(0.55, 0.45),
    await at(0.55, 0.55),
    await at(0.45, 0.55),
  ]
  for (const point of hole) await page.mouse.click(point.x, point.y)
  await page.mouse.click(hole[0]!.x, hole[0]!.y)
  await expect(page.locator('.rl-toast')).toContainText('已挖洞')
  await expect(page.locator('.rl-status')).toContainText('洞 1')

  // 合并面：向右扩一块
  await page
    .locator('.stage-actions .btn')
    .filter({ hasText: /^合并面$/ })
    .click()
  const merge = [
    await at(0.78, 0.35),
    await at(0.92, 0.35),
    await at(0.92, 0.65),
    await at(0.78, 0.65),
  ]
  for (const point of merge) await page.mouse.click(point.x, point.y)
  await page.mouse.click(merge[0]!.x, merge[0]!.y)
  await expect(page.locator('.rl-toast')).toContainText('已合并')

  // 吸附开关
  await page.locator('.layer-toggle').filter({ hasText: '吸附' }).locator('input').uncheck()
  await expect(page.locator('.rl-status')).toContainText('吸附 关')
  await page.locator('.layer-toggle').filter({ hasText: '吸附' }).locator('input').check()

  // 导出仍然可用
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'JSON', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('room-layout.json')

  await page.screenshot({ path: 'test-results/room-layout-step1.png', fullPage: true })

  // 开发预览：同一个页面上下文里加 ?allSteps=1，避免额外启动浏览器上下文
  await page.goto('/tools/room_layout?allSteps=1')
  await expect(page.locator('.step-item').first()).toContainText('房间轮廓')
  await expect(page.locator('.step-item').nth(1)).toContainText('配套设备')
  await expect(page.locator('.step-item').nth(2)).toContainText('机柜')
  await expect(page.getByRole('button', { name: '手动生成' })).toBeVisible()
  // 工具栏不再重复绘制工具：只剩「选择/手型」模式组
  await expect(page.locator('.canvas-toolbar .tool-group-tools')).toHaveCount(0)
  await expect(page.locator('.tool-button').filter({ hasText: /^选择$/ })).toBeVisible()
  await expect(page.locator('.tool-button').filter({ hasText: /^手型$/ })).toBeVisible()
})
