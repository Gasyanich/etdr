import { expect, test } from '@playwright/test'
import { MapCamera, pitch } from '../map/camera'
import { toWorld } from '../map/crystalDepths'
import { gesture } from './gesture'
import { openMap } from './board'

test('map overview and gestures', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' || message.text().includes('Max number of touches exceeded')) {
      errors.push(message.text())
    }
  })
  await page.goto('./')
  await expect(page.locator('p[role=status]')).toBeHidden({ timeout: 15000 })
  expect(errors).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('overview.png') })
  const { width, height } = page.viewportSize()!
  const view = new MapCamera(width, height)
  const { center } = view
  const touch = testInfo.project.use.hasTouch
  const tap = (x: number, y: number) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
  const info = page.locator('output')
  if (!touch) {
    await page.mouse.move(center.x, center.y)
    await page.mouse.down()
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.mouse.up()
    await expect(info).toBeHidden()
  }
  await tap(center.x, center.y)
  await expect(info).toHaveText('Разлом · 21, 12')
  await page.getByRole('button', { name: 'Снять выделение' }).click()
  await expect(info).toBeHidden()

  const { z } = toWorld({ x: 21, y: 17 })
  const y = center.y + view.focal * z * Math.sin(pitch) / (view.distance - z * Math.cos(pitch))
  const fingers = (span: number) => [{ x: center.x - span, y }, { x: center.x + span, y }]
  const zoom = page.locator('#zoom')
  if (touch) {
    await gesture(page, fingers(50), fingers(150))
  } else {
    await page.mouse.move(center.x, y)
    await page.mouse.wheel(0, -550)
  }
  await expect(zoom).toHaveText('3×')
  await expect(info).toBeHidden()
  await tap(center.x, y)
  await expect(info).toHaveText('Мост · 21, 17')
  await page.screenshot({ path: testInfo.outputPath('bridge.png') })

  const target = { x: center.x + 120, y }
  if (touch) {
    await gesture(page, [{ x: center.x, y }], [target])
  } else {
    await page.mouse.down()
    await page.mouse.move(target.x, target.y, { steps: 4 })
    await page.mouse.up()
  }
  await expect(info).toHaveText('Мост · 21, 17')
  await tap(center.x, y)
  await expect(info).not.toHaveText('Мост · 21, 17')
  await tap(target.x, y)
  await expect(info).toHaveText('Мост · 21, 17')
  if (touch) await gesture(page, fingers(180), fingers(35))
  else await page.mouse.wheel(0, 900)
  await expect(zoom).toHaveText('1×')
  await tap(center.x, center.y)
  await expect(info).toHaveText('Разлом · 21, 12')
  await page.getByRole('button', { name: 'Приблизить' }).click()
  await expect(zoom).toHaveText('1.5×')
  await page.getByRole('button', { name: 'Вся карта' }).click()
  await expect(zoom).toHaveText('1×')
  await page.getByRole('button', { name: 'Снять выделение' }).click()
  if (touch) {
    await page.setViewportSize({ width: 402, height: 874 })
    await page.setViewportSize({ width: 874, height: 402 })
    await expect(page.locator('#map')).toHaveCSS('height', '402px')
    await expect(page.getByRole('link', { name: 'Башни' })).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('wide.png'), animations: 'disabled' })
    await tap(437, 201)
    await expect(info).toHaveText('Разлом · 21, 12')
  }
  await page.getByRole('link', { name: 'Башни' }).click()
  const gallery = page.frameLocator('dialog iframe')
  await expect(gallery.getByRole('heading')).toHaveText('Источник', { timeout: 15_000 })
  await gallery.getByRole('link', { name: 'К карте' }).click()
  await expect(page.locator('#viewer')).toBeHidden()
  await expect(page.locator('p[role=status]')).toBeHidden()
  if (touch) await expect(info).toHaveText('Разлом · 21, 12')
  else await expect(info).toBeHidden()
  expect(errors).toEqual([])
})

test('ambient motion respects reduced motion and combat pause', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  await expect(page.locator('p[role=status]')).toBeHidden({ timeout: 15_000 })
  const frame = () => page.locator('#map').screenshot()
  const still = await frame()
  expect((await frame()).equals(still)).toBe(true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect.poll(async () => (await frame()).equals(still)).toBe(false)
  await page.locator('#start').click()
  await page.locator('#pause').click()
  await expect(page.locator('#pause')).toHaveText('Дальше')
  const paused = await frame()
  expect((await frame()).equals(paused)).toBe(true)
})

test('building on a decorated cell and selling it keeps the original balance', async ({ page }, testInfo) => {
  const { build, tap, choose, errors } = await openMap(page, !!testInfo.project.use.hasTouch)
  await build('Geyser', 10, 8)
  await expect(page.locator('#coins')).toHaveText('200')
  await tap(10, 8)
  await expect(page.locator('#name')).toHaveText('Гейзер')
  await choose('#action')
  await choose('#action')
  await expect(page.locator('#coins')).toHaveText('300')
  await tap(10, 8)
  await expect(page.locator('output')).toHaveText('Площадка · 10, 8')
  expect(errors).toEqual([])
})

test('battle controls and sound fit a landscape viewport', async ({ page }, testInfo) => {
  const touch = !!testInfo.project.use.hasTouch
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openMap(page, touch)
  const sizes: [number, number][] = touch ? [[568, 320], [595, 345], [667, 375], [800, 360], [874, 402]] :
    [[1024, 768], [1280, 720], [1280, 800], [1280, 960], [1440, 900]]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const room = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      return Math.min(box('.hud').right - box('.tools').right,
        box('.tools').left - box('#battle').right, box('#battle').left - box('header').right)
    })
    expect(room, width + '×' + height).toBeGreaterThanOrEqual(-0.1)
    await expect(page.locator('#audio')).toBeInViewport({ ratio: 1 })
  }
})
