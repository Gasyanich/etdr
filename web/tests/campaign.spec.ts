import { expect, test } from '@playwright/test'
import { openMap } from './board'
import { checkpoints, classic, combined, combinedCheckpoints } from './defense'
import { breakTicks, enemies, ticksPerSecond, waves } from '../battle/waves'

for (const [title, plan, ends, siege] of [
  ['clear all ten waves', classic, checkpoints, false],
  ['recover during siege', classic, checkpoints, true],
  ['clear with all six elements', combined, combinedCheckpoints, false],
] as const) {
  test(title, async ({ page }, testInfo) => {
    test.setTimeout(60_000)
    const touch = !!testInfo.project.use.hasTouch
    if (touch && siege) await page.setViewportSize({ width: 874, height: 402 })
    const { tap, choose, build, focus, resetView, errors } = await openMap(page, touch)
    const speed = siege ? 1 : 2
    const skip = (ms: number) => page.clock.fastForward(ms / speed)
    const shot = (file: string) => page.screenshot({ path: testInfo.outputPath(file + '.png') })
    const coins = page.locator('#coins')
    const wave = page.locator('#wave')
    async function closeup(file: string, x: number, y: number) {
      await choose('#pause')
      await focus(x, y, () => skip(80))
      await shot(file)
      await resetView()
      await skip(80)
      await choose('#pause')
    }
    await build('Geyser', 5, 6)
    await build('Catapult', 7, 6)
    await tap(7, 6)
    await expect(page.locator('#hint')).toContainText('Осколки')
    await choose('#upgrade')
    await expect(page.locator('#level')).toHaveText('II')
    await expect(page.locator('#action')).toContainText('+200')
    await expect(page.locator('#upgrade')).toBeDisabled()
    await expect(coins).toHaveText('0')
    await shot('upgrade')
    await choose('#cancel')
    if (speed === 2) await choose('#speed')
    await page.clock.install({ time: 500_000 })
    await page.clock.pauseAt(501_000)
    await choose('#start')

    let elapsed = 0
    async function skipTo(tick: number) {
      await skip((tick - elapsed) * 1000 / ticksPerSecond)
      elapsed = tick
    }
    for (let i = 1; i < plan.length; i++) {
      const [end, balance] = ends[i - 1]!
      await skipTo(end)
      await expect(wave).toContainText('До ' + (i + 1) + '-й')
      await expect(coins).toHaveText(String(balance))
      if (i === 1) {
        await choose('#pause')
        await skip(8000)
        await expect(coins).toHaveText('108')
      }
      if (!(siege && i === 9)) {
        const previous = plan.slice(0, i).flat()
        for (const [kind, x, y, level = 1] of plan[i]!) {
          const existing = previous.find(([, cx, cy]) => x === cx && y === cy)
          if (!existing) await build(kind, x, y)
          if (level > 1) {
            await tap(x, y)
            for (let n = existing?.[3] ?? 1; n < level; n++) await choose('#upgrade')
            await choose('#cancel')
          }
        }
      }
      if (i === 1) await choose('#pause')
      await skipTo(end + breakTicks + 3 * ticksPerSecond)
      await expect(wave).toHaveText('Волна ' + (i + 1) + '/10')
      if (!siege && i === 2) await closeup('riders', 5, 7)
      if (!siege && i === 3) await closeup('ogre', 5, 7)
      if (!siege && i === 4) await closeup('wraith', 5, 7)
      if (plan === combined && i === 7) {
        // Два огра под заряженным паром на повороте.
        await skipTo(end + 1354)
        await expect(page.locator('#steam .storm')).toHaveCount(7)
        await closeup('clouds', 14, 12)
      }
    }

    const full = enemies.Troll.hp + ' / ' + enemies.Troll.hp
    const bossStart = ends[8][0] + breakTicks + waves[9]!.at(-1)!.tick
    await skipTo(bossStart + 13)
    await expect(page.locator('#boss-hp')).toHaveText(full)
    await skipTo(bossStart + 138)
    await closeup('boss', 5, 7)
    await expect(page.locator('#boss-hp')).not.toHaveText(full)
    if (siege) {
      await skipTo(21_425)
      await expect(page.locator('#hp')).toHaveText('85')
      await expect(page.locator('#boss-name')).toContainText('Удар через')
      await choose('#pause')
      await skip(5000)
      await tap(7, 6)
      await expect(page.locator('#action')).toContainText('+150')
      await choose('#action')
      await choose('#action')
      await expect(coins).toHaveText('3042')
      await build('Catapult', 39, 13)
      await build('Geyser', 39, 15)
      await tap(39, 13)
      await choose('#upgrade')
      await choose('#cancel')
      await expect(coins).toHaveText('2742')
      await expect(page.locator('#hp')).toHaveText('85')
      await choose('#pause')
      await closeup('siege', 38, 14)
      await skip(2000)
    } else {
      await skipTo(ends[9][0] - 4)
      await expect(page.locator('#boss')).toBeVisible()
      await skip(300)
    }
    await expect(page.locator('#outcome')).toHaveText('Победа!')
    await expect(page.locator('#remaining')).toHaveText(siege ? '85' : '100')
    await expect(page.locator('#kills')).toHaveText('455')
    await expect(page.locator('#breaches')).toHaveText('0')
    await expect(page.locator('#reward')).toHaveText('+6242')
    await expect(coins).toHaveText(siege ? '2852' : String(ends[9][1]))
    await shot('victory')
    await choose('#restart')
    await expect(wave).toHaveText('Волна 1/10')
    await expect(page.locator('#speed')).toHaveText('×1')
    await expect(coins).toHaveText('300')
    await expect(page.locator('#boss')).toBeHidden()
    await tap(7, 6)
    await expect(page.locator('output')).toHaveText('Площадка · 7, 6')
    expect(errors).toEqual([])
  })
}
