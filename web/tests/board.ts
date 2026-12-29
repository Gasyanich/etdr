import { expect, type Page } from '@playwright/test'
import { MapCamera } from '../map/camera'
import { toWorld } from '../map/crystalDepths'
import { gesture } from './gesture'
import type { Kind } from '../placement/rules'

export async function openMap(page: Page, touch: boolean) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('./')
  await expect(page.locator('p[role=status]')).toBeHidden({ timeout: 15_000 })
  const { width, height } = page.viewportSize()!
  const view = new MapCamera(width, height)
  const point = (x: number, y: number) => view.project(toWorld({ x, y }))
  const choose = (selector: string) => touch ? page.locator(selector).tap() : page.locator(selector).click()
  const tap = async (x: number, y: number) => {
    const p = point(x, y)
    if (touch) await page.touchscreen.tap(p.x, p.y)
    else await page.mouse.click(p.x, p.y)
  }
  async function preview(x: number, y: number) {
    const p = point(x, y)
    if (touch) await tap(x, y)
    else await page.mouse.move(p.x, p.y)
  }
  async function confirm() {
    if (touch) await choose('#action')
    else {
      await page.mouse.down()
      await page.mouse.up()
    }
  }
  async function build(kind: Kind, x: number, y: number) {
    await choose('[data-kind=' + kind + ']')
    await preview(x, y)
    await expect(page.locator('#cell')).toHaveText('(' + x + ', ' + y + ')')
    await confirm()
  }
  async function focus(x: number, y: number, render?: () => Promise<void>) {
    const start = point(x, y)
    const end = view.center
    if (touch) await gesture(page, [{ x: start.x, y: start.y }], [end])
    else {
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      await page.mouse.move(end.x, end.y, { steps: 4 })
      await page.mouse.up()
    }
    view.move(start, end)
    for (let step = 0; step < 3; step++) {
      await choose('#in')
      view.move(end, end, 1.5)
    }
    await render?.()
    await expect(page.locator('#zoom')).toHaveText('3.4×')
  }
  async function resetView() {
    await choose('#reset')
    view.reset()
  }
  return { choose, tap, preview, confirm, build, point, focus, resetView, errors }
}
