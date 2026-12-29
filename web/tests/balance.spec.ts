import { expect, test } from '@playwright/test'
import { Match } from '../battle/match'
import { enemyStats, ticksPerSecond as hz, waves } from '../battle/waves'
import type { Tower } from '../placement/rules'
import { checkpoints, classic, combined, combinedCheckpoints, type Order, type Plan } from './defense'

function buy(game: Match, [kind, x, y, level = 1]: Order) {
  const cell = { x, y }
  const tower: Tower = game.at(cell) ?? { kind, cell, level: 1 }
  if (!game.at(cell)) expect(game.build(tower), kind + ' (' + x + ', ' + y + ')').toBe(true)
  expect(tower.kind).toBe(kind)
  while (tower.level < level) expect(game.upgrade(tower, tower.level)).toBe(true)
}

function frameUntil(game: Match, stop: () => boolean) {
  for (let i = 0; i < 15_000 && game.running && !stop(); i++) game.advance(1 / 60)
  expect(stop(), 'tick ' + game.tick).toBe(true)
}

// Начинаем с пустой карты. К следующей покупке приходим с фактическим балансом.
function play(plan: Plan, speed: 1 | 2, beforeLast?: (game: Match) => void) {
  const game = new Match()
  game.speed = speed
  const breaks = []
  for (const [i, orders] of plan.entries()) {
    if (i > 0) {
      frameUntil(game, () => game.phase === 'break')
      breaks.push([game.tick, game.coins])
    }
    for (const order of orders) buy(game, order)
    if (i === plan.length - 1) beforeLast?.(game)
    if (i === 0) game.start()
    else frameUntil(game, () => game.wave === i + 1)
  }
  return { game, breaks }
}

test('ten waves, one final boss and a unique spawn time for each enemy', () => {
  expect(waves).toHaveLength(10)
  expect(waves.flat().filter(e => e.kind === 'Troll')).toHaveLength(1)
  expect(waves.at(-1)!.at(-1)!.kind).toBe('Troll')
  for (const schedule of waves) {
    expect(schedule[0]!.tick).toBe(0)
    expect(schedule.every((entry, i) => !i || entry.tick > schedule[i - 1]!.tick)).toBe(true)
  }
  expect(waves.map((schedule, index) => schedule.reduce((hp, spawn) =>
    hp + enemyStats(spawn.kind, index + 1).hp, 0))).toEqual([
      240, 1600, 2880, 6960, 7680, 19360, 16800, 31864, 40260, 29338,
    ])
})

test('three and six elements both clear the level in 15–20 game minutes at ×1 and ×2', () => {
  for (const speed of [1, 2] as const) {
    for (const plan of [classic, combined]) {
      const { game, breaks } = play(plan, speed)
      const damage: Record<string, number> = {}
      while (game.running && game.tick < 20 * 60 * hz) {
        game.advance(1 / hz / speed)
        for (const hit of game.impacts) {
          if (hit.tick === game.tick) damage[hit.attack] = (damage[hit.attack] ?? 0) + hit.damage
        }
      }
      expect(game.tick).toBeGreaterThanOrEqual(15 * 60 * hz)
      expect(game).toMatchObject({ phase: 'victory', kills: 455, breaches: 0, gateHits: 0, gateHp: 100, reward: 6242 })
      expect([...breaks, [game.tick, game.coins]]).toEqual(plan === classic ? checkpoints : combinedCheckpoints)
      if (plan === combined) {
        for (const attack of ['Storm', 'Tornado', 'Thorn', 'Oil', 'Cloud']) expect(damage[attack]).toBeGreaterThan(0)
      }
      expect(game.flights).toHaveLength(0)
      expect(game.restart()).toBe(true)
      expect(game).toMatchObject({ phase: 'preparation', tick: 0, speed: 1, coins: 300, wave: 1, gateHits: 0 })
      expect(game.towers).toHaveLength(0)
      expect(game.vortices).toHaveLength(0)
      expect(game.road.some(t => t.water || t.ice || t.heated || t.steam || t.oil || t.charged || t.fire)).toBe(false)
    }
  }
})

function siege(speed: 1 | 2) {
  const { game } = play([...classic.slice(0, -1), []], speed)
  frameUntil(game, () => !!game.boss?.nextHit)
  expect(game).toMatchObject({ tick: 21382, coins: 2892, gateHp: 100 })
  expect(game.boss).toMatchObject({ hp: 44, nextHit: 21422, distance: 110 })
  return game
}

test('siege repeats every two seconds and awards nothing for a lost wave', () => {
  for (const speed of [1, 2] as const) {
    const game = siege(speed)
    for (let hit = 1; hit <= 7; hit++) {
      frameUntil(game, () => game.gateHits === hit)
      expect(game.tick).toBe(21382 + 40 * hit)
      expect(game.gateHp).toBe(Math.max(0, 100 - 15 * hit))
    }
    game.advance(120)
    expect(game).toMatchObject({ phase: 'defeat', tick: 21662, gateHits: 7, reward: 6132, coins: 2892 })
    expect(game.sell(game.towers[0]!)).toBe(false)
    expect(game.upgrade(game.towers[0]!, 1)).toBe(false)
  }
})

test('lethal damage takes priority on the gate hit tick and rebuilding after a hit still works', () => {
  for (const speed of [1, 2] as const) {
    for (const hits of [0, 1]) {
      const game = siege(speed)
      // Два импульса и две мокрые глыбы. Вторая глыба долетает через 37 шагов после стройки.
      frameUntil(game, () => game.tick === (hits ? 21422 : 21385))
      game.paused = true
      expect(game.sell(game.at({ x: 7, y: 6 })!, 150)).toBe(true)
      buy(game, ['Catapult', 39, 13, 2])
      buy(game, ['Geyser', 39, 15])
      game.advance(10)
      expect(game.boss?.hp).toBe(44)
      game.paused = false
      frameUntil(game, () => game.finished)
      expect(game).toMatchObject({ phase: 'victory', tick: hits ? 21459 : 21422, gateHits: hits,
        gateHp: hits ? 85 : 100, kills: 455, reward: 6242, coins: 2852 })
    }
  }
})

// Сохраняем купленные катапульты, возвращаем 75% за воду. Заполняем свободные клетки по порядку.
function dry(game: Match) {
  for (const tower of game.towers.slice()) {
    if (tower.kind !== 'Catapult') expect(game.sell(tower)).toBe(true)
  }
  for (const [x, y] of [
    [5, 6], [8, 6], [7, 7], [7, 5], [5, 7], [7, 10], [6, 10], [15, 6], [16, 6], [16, 7], [14, 6],
    [13, 10], [15, 10], [8, 15], [6, 15], [13, 14], [11, 14], [5, 10], [14, 5], [14, 10], [7, 15],
    [12, 14], [5, 5], [9, 6], [10, 5], [11, 5], [12, 5], [13, 5], [16, 5], [16, 8], [16, 9], [16, 10],
    [16, 11], [15, 11], [14, 11], [13, 11], [12, 11], [11, 11], [10, 11], [9, 11], [8, 11], [7, 11],
    [6, 11], [5, 11], [4, 11], [4, 13], [4, 14], [5, 15], [7, 14],
  ] as const) {
    if (game.coins < 120) break
    if (!game.at({ x, y })) buy(game, ['Catapult', x, y])
  }
}

function separate(game: Match) {
  const positions = [[39, 13], [39, 15], [38, 13], [37, 13], [36, 13], [36, 15], [37, 15]] as const
  let i = 0
  for (const tower of game.towers.slice()) {
    if (tower.kind === 'Catapult') continue
    const [x, y] = positions[i++]!
    expect(game.sell(tower)).toBe(true)
    buy(game, [tower.kind, x, y, tower.level])
  }
}

test('dry catapults or late preparation lose each wave after a clean start', () => {
  for (let wave = 2; wave <= 10; wave++) {
    const start = classic.slice(0, wave - 1)
    const misplaced = wave === 10
      ? play([...start, [['Brazier', 39, 13], ['Obelisk', 30, 15]]], 1)
      : play([...start, wave === 2 ? [] : classic[wave - 1]!], 1, separate)
    const direct = play([...start, []], 1, dry)
    expect([direct.game.coins, misplaced.game.coins]).toEqual([
      [63, 83], [58, 98], [38, 263], [71, 271], [17, 217], [25, 765], [65, 985], [47, 907], [27, 2172],
    ][wave - 2])
    for (const { game } of [direct, misplaced]) {
      expect(game.gateHp).toBe(100)
      frameUntil(game, () => game.phase !== 'wave')
      expect(game).toMatchObject({ phase: 'defeat', wave, gateHp: 0 })
    }
    if (wave === 10) expect(misplaced.game.boss?.hp).toBe(9)
  }
})

test('one-cell shift keeps the route viable', () => {
  const shifted = classic.map(orders => orders.map(([kind, x, y, level]): Order => {
    if (kind === 'Geyser' && x === 5 && y === 6) return [kind, 4, 6, level]
    if (kind === 'Brazier') return [kind, 29, 16]
    return [kind, x, y, level]
  }))
  const { game } = play(shifted, 1)
  frameUntil(game, () => game.finished)
  expect(game).toMatchObject({ phase: 'victory', gateHp: 100, kills: 455 })
})
