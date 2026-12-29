import { expect, test } from '@playwright/test'
import { openMap } from './board'

test('original music and hits, gallery, mute and reload', async ({ page }, testInfo) => {
  // Наблюдаем реальный микшер Chrome, не подменяя загрузку, декодирование и воспроизведение.
  await page.addInitScript(() => {
    const tracks: HTMLMediaElement[] = []
    const hits: number[] = []
    const media = AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource = function (element) {
      tracks.push(element)
      return media.call(this, element)
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) hits.push(Math.round(this.buffer.duration * 1000))
      start.apply(this, args)
    }
    Object.assign(window, { tracks, hits })
  })
  const touch = !!testInfo.project.use.hasTouch
  const { build, choose, errors } = await openMap(page, touch)
  const sound = page.locator('#audio')
  const playing = () => page.evaluate(() => {
    const { tracks } = window as Window & { tracks?: HTMLMediaElement[] }
    return tracks?.filter(t => t.loop && !t.paused && t.currentTime > 0 && t.src.includes('Sanctum')).length
  })
  expect(await playing()).toBe(0)
  await build('Geyser', 5, 6)
  await build('Catapult', 7, 6)
  await expect.poll(playing).toBe(1)
  await choose('#gallery')
  await expect.poll(playing).toBe(0)
  await page.frameLocator('#viewer iframe').getByRole('link', { name: 'К карте' }).click()
  await expect.poll(playing).toBe(1)
  await choose('#speed')
  await choose('#start')
  await expect.poll(() => page.evaluate(() => (window as Window & { hits?: number[] }).hits),
    { timeout: 10_000 }).toEqual(expect.arrayContaining([1100, 910]))
  await choose('#pause')
  await expect.poll(playing).toBe(1)
  await choose('#audio')
  await expect.poll(playing).toBe(0)
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await page.reload()
  await expect(page.locator('p[role=status]')).toBeHidden({ timeout: 15_000 })
  await expect(sound).toHaveAttribute('aria-pressed', 'false')
  await build('Obelisk', 5, 6)
  expect(await playing()).toBe(0)
  await choose('#audio')
  await expect.poll(playing).toBe(1)
  await choose('#start')
  await expect.poll(() => page.evaluate(() => (window as Window & { hits?: number[] }).hits),
    { timeout: 10_000 }).toContain(1255)
  expect(errors).toEqual([])
})
