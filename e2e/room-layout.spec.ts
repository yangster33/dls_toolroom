import { test, expect } from '@playwright/test'

test('机房平面图：默认开放第 1~5 步（基础 + 静电地板 + 配套 + 机柜 + 走线架）', async ({
  page,
}) => {
  await page.goto('/tools/room_layout')

  await expect(page.getByRole('heading', { level: 1, name: /机房平面图/ })).toBeVisible()
  await expect(page.locator('.room-canvas svg')).toBeVisible()
  await expect(page.getByText('工作流')).toBeVisible()

  // 已实现的前五步露出来；第 6 步及以后不渲染（不是禁用）
  await expect(page.locator('.step-item')).toHaveCount(5)
  await expect(page.locator('.step-item').first()).toContainText('基础')
  await expect(page.locator('.step-item').nth(1)).toContainText('静电地板')
  await expect(page.locator('.step-item').nth(2)).toContainText('配套设备')
  await expect(page.locator('.step-item').nth(3)).toContainText('机柜')
  await expect(page.locator('.step-item').nth(4)).toContainText('走线架')
  await expect(page.getByText(/还有 \d+ 步按验收逐步开放/)).toBeVisible()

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
  // 基础步没有图例
  await expect(page.locator('.floor-legend')).toHaveCount(0)

  // 操作卡按钮体现当前工具，并露出放置参数
  await page.getByRole('button', { name: '加柱', exact: true }).click()
  await expect(page.locator('.stage-actions .btn.is-active')).toContainText('加柱')
  await expect(
    page.locator('.stage-actions .btn.is-active').filter({ hasText: /^加柱$/ }),
  ).toHaveCount(1)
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
  await page
    .locator('.tool-button')
    .filter({ hasText: /^手型$/ })
    .click()
  const panStart = await at(0.5, 0.5)
  const panEnd = await at(0.55, 0.55)
  await page.mouse.move(panStart.x, panStart.y)
  await page.mouse.down()
  await page.mouse.move(panEnd.x, panEnd.y, { steps: 4 })
  await page.mouse.up()
  await expect
    .poll(() => page.locator('.room-canvas svg').getAttribute('viewBox'))
    .not.toBe(viewBoxBefore)

  await page
    .locator('.tool-button')
    .filter({ hasText: /^选择$/ })
    .click()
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
  await page.locator('.stage-actions .btn').filter({ hasText: /^门$/ }).click()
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
  await page
    .locator('.tool-button')
    .filter({ hasText: /^选择$/ })
    .click()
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

  // 导出仍然可用：先展开「导出」下拉，按钮文案是「JSON 数据」
  await page.locator('.export-menu > summary').click()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'JSON 数据', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('room-layout.json')
  await download.delete()

  await page.screenshot({ path: 'test-results/room-layout-step1.png', fullPage: true })

  // 开发预览：同一个页面上下文里加 ?allSteps=1，避免额外启动浏览器上下文
  await page.goto('/tools/room_layout?allSteps=1')
  await expect(page.locator('.step-item').first()).toContainText('基础')
  await expect(page.locator('.step-item').nth(1)).toContainText('静电地板')
  await expect(page.locator('.step-item').nth(2)).toContainText('配套设备')
  await expect(page.locator('.step-item').nth(3)).toContainText('机柜')
  await expect(page.getByRole('button', { name: '手动生成' })).toBeVisible()
  // 工具栏不再重复绘制工具：只剩「选择/手型」模式组
  await expect(page.locator('.canvas-toolbar .tool-group-tools')).toHaveCount(0)
  await expect(page.locator('.tool-button').filter({ hasText: /^选择$/ })).toBeVisible()
  await expect(page.locator('.tool-button').filter({ hasText: /^手型$/ })).toBeVisible()
})

test('静电地板：正式入口（不带 ?allSteps）也能进第 2 步', async ({ page }) => {
  await page.goto('/tools/room_layout')
  await page.locator('.step-item').filter({ hasText: '静电地板' }).click()

  await expect(page.locator('.floor-card')).toBeVisible()
  await expect(page.locator('.floor-bom')).toContainText('96.00 m²')
  await expect(page.getByRole('button', { name: '画不铺区' })).toBeVisible()
  // 地板图例：第 2 步及以后才出现，基础步不出现
  await expect(page.locator('.floor-legend')).toBeVisible()
  await expect(page.locator('.floor-legend')).toContainText('铺静电地板')
  await expect(page.locator('.floor-legend')).toContainText('不铺静电地板')
  // 第 2 步不出现下游的生成/目标/规则面板
  await expect(page.getByRole('button', { name: '手动生成' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '完成本步' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/room-layout-step2-default.png', fullPage: true })
})

test('静电地板：默认全铺能算料，可跳过，可挖不铺区', async ({ page }) => {
  await page.goto('/tools/room_layout?allSteps=1')
  await page.locator('.step-item').filter({ hasText: '静电地板' }).click()

  // 默认全铺：进入即出材料表，且不铺区为空
  await expect(page.getByRole('button', { name: '全铺', exact: true })).toHaveClass(/btn-primary/)
  const bom = page.locator('.floor-bom')
  await expect(bom).toBeVisible()
  await expect(bom).toContainText('有效铺装面积')
  await expect(bom).toContainText('96.00 m²')
  await expect(bom).toContainText('采购板块')
  await expect(page.locator('.floor-area-row')).toHaveCount(0)

  // 跳过本步：材料表消失，提示按楼面计算
  await page.getByRole('button', { name: '跳过本步（不铺）' }).click()
  await expect(page.locator('.floor-bom')).toHaveCount(0)
  await expect(page.locator('.floor-card')).toContainText('已跳过本步')
  // 跳过地板后，石板图例项消失（设备图例在开发预览里仍可能在）
  await expect(page.locator('.floor-legend').filter({ hasText: '铺静电地板' })).toHaveCount(0)

  // 回到全铺，画一块不铺区：材料表里的采购板块数下降
  await page.getByRole('button', { name: '全铺', exact: true }).click()
  const buyBefore = await bom
    .locator('tr')
    .filter({ hasText: '采购板块' })
    .locator('td')
    .innerText()

  await page.getByRole('button', { name: '画不铺区' }).click()
  const svg = page.locator('.room-canvas svg')
  const box = await svg.boundingBox()
  if (!box) throw new Error('画布不可见')
  const points: Array<[number, number]> = [
    [box.x + box.width * 0.3, box.y + box.height * 0.3],
    [box.x + box.width * 0.45, box.y + box.height * 0.3],
    [box.x + box.width * 0.45, box.y + box.height * 0.45],
    [box.x + box.width * 0.3, box.y + box.height * 0.45],
  ]
  for (const [x, y] of points) await page.mouse.click(x, y)
  await page.keyboard.press('Enter')

  await expect(page.locator('.floor-area-row')).toHaveCount(1)
  const buyAfter = await bom.locator('tr').filter({ hasText: '采购板块' }).locator('td').innerText()
  expect(Number(buyAfter.replace(/[^\d]/g, ''))).toBeLessThan(
    Number(buyBefore.replace(/[^\d]/g, '')),
  )

  // 画铺板区：自动切到手工铺板区，面积只算所画范围
  await page.getByRole('button', { name: '全铺', exact: true }).click()
  await page.getByRole('button', { name: '画铺板区' }).click()
  const patchPoints: Array<[number, number]> = [
    [box.x + box.width * 0.4, box.y + box.height * 0.55],
    [box.x + box.width * 0.6, box.y + box.height * 0.55],
    [box.x + box.width * 0.6, box.y + box.height * 0.75],
    [box.x + box.width * 0.4, box.y + box.height * 0.75],
  ]
  for (const [x, y] of patchPoints) await page.mouse.click(x, y)
  await page.keyboard.press('Enter')

  await expect(page.getByRole('button', { name: '手工铺板区' })).toHaveClass(/btn-primary/)
  await expect(page.locator('.floor-area-row').first()).toContainText('铺板区1')
  const manualArea = await bom
    .locator('tr')
    .filter({ hasText: '有效铺装面积' })
    .locator('td')
    .innerText()
  expect(Number(manualArea.replace(/[^\d.]/g, ''))).toBeLessThan(96)

  await page.screenshot({ path: 'test-results/room-layout-step2-floor.png', fullPage: true })
})

test('配套设备：自动布置、家族、铜管算量', async ({ page }) => {
  await page.goto('/tools/room_layout')
  await page.locator('.step-item').filter({ hasText: '配套设备' }).click()

  await expect(page.locator('.support-card')).toBeVisible()
  await expect(page.locator('.support-card')).toContainText('新建电源家族')

  // 手动模式下先“生成本步”，配套才会进场景
  await page.getByRole('button', { name: '生成本步' }).click()
  await expect(page.locator('.support-row').first()).toBeVisible()
  // 画布上真的画出了设备框，图例也带设备项
  await expect(page.locator('#layer-equipment .equipment')).not.toHaveCount(0)
  await expect(page.locator('.floor-legend')).toContainText('整流柜')
  await expect(page.locator('.floor-legend')).toContainText('电池')
  await expect(page.locator('.floor-legend')).toContainText('接地排')
  await expect(page.locator('.support-row').filter({ hasText: '整流柜' })).toHaveCount(4)
  await expect(page.locator('.support-row').filter({ hasText: '配电柜' })).toHaveCount(1)

  // 画一条冷媒铜管：长度与冷媒追加量进入清单
  await page.getByRole('button', { name: '画铜管' }).click()
  const svg = page.locator('.room-canvas svg')
  const box = await svg.boundingBox()
  if (!box) throw new Error('画布不可见')
  await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.5)
  await page.mouse.click(box.x + box.width * 0.58, box.y + box.height * 0.62)
  await page.keyboard.press('Enter')

  await expect(page.locator('.support-card')).toContainText('Φ9.52')
  await expect(page.locator('.support-card')).toContainText('冷媒')
  await expect(page.locator('.support-card')).toContainText('铜管合计')

  // 铜管可选中并可改参数
  await page.locator('.ac-pipe-hit').first().click()
  const selectionCard = page.locator('.selection-card')
  await expect(selectionCard).toContainText('冷媒铜管')
  const liquid = selectionCard.locator('label.field').filter({ hasText: '液管 φ' }).locator('input')
  await expect(liquid).toHaveValue('9.52')
  await liquid.fill('12.7')
  await liquid.blur()
  await expect(liquid).toHaveValue('12.7')

  // 室外机可以放在房间外（画布左上角在房间外侧）
  await page.getByRole('button', { name: '加室外机' }).click()
  await page.mouse.click(box.x + box.width * 0.08, box.y + box.height * 0.12)
  await expect(page.locator('.support-row').filter({ hasText: '空调室外机' })).toHaveCount(1)

  // 设备清单：带具体参数，可导出 CSV
  const list = page.locator('.equipment-list-card')
  await expect(list).toContainText('设备清单')
  await expect(list).toContainText('规格参数')
  await expect(list.locator('tbody tr').first()).toBeVisible()
  await expect(list).toContainText('整流柜')
  // 第 3 步画布不显示机柜，清单里也不该出现机柜行
  await expect(list.locator('tbody tr').filter({ hasText: '机柜' })).toHaveCount(0)
  // 只生成到「配套」时，机柜还没进场景，所以也没有「N 台机柜不计入本步清单」这行
  await expect(list).not.toContainText('台机柜不计入本步清单')

  // 阶段顺序修正：第 3 步的下一步是「机柜」，不再是旧序里的「走线架」
  await expect(page.getByRole('button', { name: '生成走线架' })).toHaveCount(0)
  await page.getByRole('button', { name: '生成机柜' }).click()
  // 机柜进场景但不上图，清单仍只列配套，并给一行摘要
  await expect(list).toContainText('台机柜不计入本步清单')
  await expect(list.locator('tbody tr').filter({ hasText: '机柜' })).toHaveCount(0)
  await expect(list).toContainText('48V')
  await expect(list).toContainText('冷媒铜管')

  // 随机新方案：方案号变化 + 仍是完整一套
  const schemeChip = page.locator('.support-plan-seed')
  const firstSeed = await schemeChip.innerText()
  await page.getByRole('button', { name: '随机新方案' }).click()
  await expect(schemeChip).not.toHaveText(firstSeed)
  await expect(page.getByText(/新方案 #/)).toBeVisible()
  await expect(page.locator('.support-row').filter({ hasText: '整流柜' })).toHaveCount(4)

  // 重置本步：手工项清空、目标回默认
  await page.getByRole('button', { name: '重置本步' }).click()
  await expect(page.getByText(/配套设备已重置/)).toBeVisible()
  await expect(schemeChip).toContainText('20261118')

  // 放置参数里可以预置设备参数，放出来的电池就带这些参数
  await page.getByRole('button', { name: '加电池' }).click()
  const placeCard = page.locator('.rl-card').filter({ hasText: '放置参数 · 电池' })
  const ahInput = placeCard.locator('label.field').filter({ hasText: '单只 Ah' }).locator('input')
  await ahInput.fill('800')
  await ahInput.blur()
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.4)
  await expect(page.locator('.equipment-list-card')).toContainText('800Ah')

  const listDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出设备清单 CSV' }).click()
  const csv = await listDownload
  expect(csv.suggestedFilename()).toBe('room-layout-equipment.csv')
  await csv.delete()

  // 图例点击 → 对应图元闪烁两下
  await page.locator('.floor-legend').getByRole('button', { name: '整流柜' }).click()
  await expect
    .poll(async () => page.locator('#layer-equipment .is-flashing').count(), { timeout: 2000 })
    .toBeGreaterThan(0)
  await expect(
    page.locator('.floor-legend').getByRole('button', { name: '不铺静电地板' }),
  ).toBeVisible()

  // 图例可以收起/展开（记在本地）
  await page.locator('.floor-legend').getByRole('button', { name: /图例/ }).click()
  await expect(page.locator('.floor-legend')).toHaveClass(/is-collapsed/)
  await expect(page.locator('.floor-legend').getByRole('button', { name: '整流柜' })).toHaveCount(0)
  await page.locator('.floor-legend').getByRole('button', { name: /图例/ }).click()
  await expect(page.locator('.floor-legend').getByRole('button', { name: '整流柜' })).toBeVisible()

  await page.screenshot({ path: 'test-results/room-layout-step3-support.png', fullPage: true })
})

test('机柜：第 4 步卡片、目标参数、跳过态与搜索', async ({ page }) => {
  await page.goto('/tools/room_layout')
  await page.locator('.step-item').filter({ hasText: '机柜' }).click()

  await expect(page.locator('.cabinet-card')).toBeVisible()
  // 目标机柜数与预留扩容搬进了本步卡（全局「配套目标」卡里不再有）
  const goal = page.locator('.cabinet-card input[type="number"]').first()
  await expect(goal).toHaveValue('24')
  await expect(page.locator('.cabinet-card')).toContainText('已布 / 目标')

  // 目标提到 40 台（预留 10% → 目标 36）：生成本步后自检报「目标未达」
  await goal.fill('40')
  await goal.blur()
  await page.getByRole('button', { name: '生成本步' }).click()
  await expect(page.locator('.cabinet-card')).toContainText('目标 36 台')
  await expect(page.locator('#layer-equipment .equipment').first()).toBeVisible()

  // 操作卡把行带与机柜合成一张：自动布列 / 加行带 / 放机柜 同时可用
  await expect(page.locator('.stage-actions .btn').filter({ hasText: '加行带' })).toBeVisible()
  await expect(page.locator('.stage-actions .btn').filter({ hasText: '放机柜' })).toBeVisible()

  // 勾选「本机房无机柜」→ 空机房/目标未达两条提醒收起
  await page.locator('.cabinet-skip input').check()
  await expect(page.locator('.cabinet-card')).not.toContainText('目标 36 台')
  await page.locator('.cabinet-skip input').uncheck()
  await expect(page.locator('.cabinet-card')).toContainText('目标 36 台')

  // 搜索按编号过滤机柜清单
  await page.locator('.cabinet-card input[type="search"]').fill('A-01')
  await expect(page.locator('.cabinet-list-tall .cabinet-row')).toHaveCount(1)
  await page.locator('.cabinet-card input[type="search"]').fill('')

  // 属性：选中第一台机柜 → 改柜型为「网络柜」，清单行跟着变（自动柜被固定成手工项）
  await page.locator('.cabinet-list-tall .cabinet-row').first().click()
  await expect(page.locator('.cabinet-card')).toContainText('选中机柜')
  await page.locator('.cabinet-card select').first().selectOption('network')
  // 被固定后手工项排到该行末尾，用搜索定位回来再断言
  await page.locator('.cabinet-card input[type="search"]').fill('A-01')
  const pinnedRow = page.locator('.cabinet-list-tall .cabinet-row').first()
  await expect(pinnedRow).toContainText('网络柜')
  await expect(pinnedRow).toContainText('手工')
  await page.locator('.cabinet-card input[type="search"]').fill('')

  // 整排选中：点行带分组头 → 多选卡出现
  await page.locator('.cabinet-group-head').first().click()
  await expect(page.locator('.selection-head')).toContainText('已选')

  await page.screenshot({ path: 'test-results/room-layout-step4-cabinets.png', fullPage: true })
})

test('走线架：第 5 步卡片、读数、分层与自检', async ({ page }) => {
  await page.goto('/tools/room_layout')
  await page.locator('.step-item').filter({ hasText: '走线架' }).click()

  await expect(page.locator('.tray-card')).toBeVisible()
  // 刚进步骤还没生成：提示先生成
  await expect(page.locator('.tray-card')).toContainText('还没有走线架')

  // 生成本步 → 主干/分支进场景，读数与自检出现
  await page.getByRole('button', { name: '生成本步' }).click()
  await expect(page.locator('.tray-card .cabinet-row').first()).toBeVisible()
  await expect(page.locator('.tray-card')).toContainText('主干')
  // 规范对齐：梁下净空与顶部净距分开显示；列表显示桥架高度
  await expect(page.locator('.tray-card')).toContainText('梁下净空')
  await expect(page.locator('.tray-card')).toContainText('顶部净距')
  await expect(page.locator('.tray-card .cabinet-row').first()).toContainText('高 100')

  // 介质筛选（强电/弱电/光纤/混合）
  await page.locator('.tray-filter .btn').filter({ hasText: '光纤' }).click()
  await expect(page.locator('.tray-card .cabinet-row')).toHaveCount(0)
  await page.locator('.tray-filter .btn').filter({ hasText: '全部' }).click()
  await expect(page.locator('.tray-card .cabinet-row').first()).toBeVisible()

  // 选中走线架 → 属性块有桥架高度输入（30~150）
  await page.locator('.tray-card .cabinet-row').first().click()
  await expect(page.getByText('桥架高度 / 槽深')).toBeVisible()

  // 单层/多层切换（逻辑标记，不改路由）
  const viewBtn = page.locator('.tray-card .btn').filter({ hasText: '单层' })
  await viewBtn.click()
  await expect(page.locator('.tray-card')).toContainText('第 1 层')
  await page.locator('.tray-card .btn').filter({ hasText: '第 1 层' }).click()
  await expect(page.locator('.tray-card')).toContainText('单层（全部）')

  // 行带接线「不接线」声明可勾选
  await expect(page.locator('.tray-skip input').first()).toBeVisible()
  await page.locator('.tray-skip input').first().check()

  await page.screenshot({ path: 'test-results/room-layout-step5-trays.png', fullPage: true })
})
