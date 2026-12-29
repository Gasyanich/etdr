import { expect, test } from '@playwright/test'
import { catalog, kinds } from '../placement/rules'

test('load, switch and rotate towers', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.goto('./towers.html')
  const title = page.getByRole('heading')
  const canvas = page.locator('canvas')
  await expect(title).toHaveText('Источник', { timeout: 15_000 })
  await expect(canvas).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: testInfo.outputPath('water.png') })

  await expect(page.locator('nav button')).toHaveCount(9)
  for (const kind of kinds) {
    const { name, element, levels } = catalog[kind]
    const button = page.getByRole('button', { name: name + ' · ' + element })
    await expect(button).toBeInViewport({ ratio: 1 })
    if (testInfo.project.use.hasTouch) await button.tap()
    else await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(title).toHaveText(name)
    await expect(page.locator('#element')).toContainText(element)
    await expect(page.locator('li small')).toHaveText(levels.map(level => String(level.price)))
    await expect(page.locator('#reaction')).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath(`${kind}.png`) })
  }

  const before = await canvas.screenshot()
  const box = (await canvas.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  if (testInfo.project.use.hasTouch) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 120, y }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 120, y, { steps: 5 })
    await page.mouse.up()
  }
  expect((await canvas.screenshot()).equals(before)).toBe(false)
  await page.reload()
  await expect(title).toHaveText('Источник')
  expect(errors).toEqual([])
})
