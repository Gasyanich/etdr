import type { Page } from '@playwright/test'
import type { Point } from '../map/camera'

export async function gesture(page: Page, start: Point[], end: Point[]) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: start })
  for (let step = 1; step <= 5; step++) {
    const touchPoints = start.map(({ x, y }, i) => ({
      x: x + (end[i]!.x - x) * step / 5,
      y: y + (end[i]!.y - y) * step / 5,
    }))
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}
