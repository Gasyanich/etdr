import { expect, test } from '@playwright/test'
import { Match } from '../battle/match'
import type { Kind, Tower } from '../placement/rules'

// Все варианты начинают с пустой карты. К следующей покупке приходим с фактическим балансом.
function place(game: Match, kind: Kind, x: number, y: number) {
  const tower: Tower = { kind, cell: { x, y }, level: 1 }
  expect(game.build(tower), kind + ' (' + x + ', ' + y + ')').toBe(true)
  return tower
}

function prepare(game: Match, wave: number) {
  switch (wave) {
    case 1:
      place(game, 'Geyser', 5, 6)
      expect(game.upgrade(place(game, 'Catapult', 7, 6), 1)).toBe(true)
      break
    case 2: place(game, 'Spring', 5, 5); break
    case 3: place(game, 'Catapult', 8, 6); break
    case 4: place(game, 'Catapult', 7, 7); break
    case 5:
      place(game, 'Obelisk', 30, 15)
      place(game, 'Brazier', 28, 16)
  }
}

function frameUntil(game: Match, stop: () => boolean) {
  for (let i = 0; i < 15_000 && game.running && !stop(); i++) game.advance(1 / 60)
  expect(stop(), 'tick ' + game.tick).toBe(true)
}

type Changes = Partial<Record<number, (game: Match) => void>>

function playTo(wave: number, speed: 1 | 2, changes: Changes = {}) {
  const game = new Match()
  game.speed = speed
  const breaks = []
  for (let n = 1; n <= wave; n++) {
    if (n > 1) {
      frameUntil(game, () => game.phase === 'break')
      breaks.push([game.tick, game.gateHp, game.coins])
    }
    const buy = changes[n] ?? prepare
    buy(game, n)
    if (n === 1) game.start()
    else frameUntil(game, () => game.wave === n)
  }
  return { game, breaks }
}

test('the reference route matches every wave boundary at 60 fps, ×1 and ×2', () => {
  for (const speed of [1, 2] as const) {
    const { game, breaks } = playTo(5, speed)
    expect(breaks).toEqual([[241, 100, 108], [652, 100, 148], [933, 100, 148], [1331, 100, 184]])
    frameUntil(game, () => game.finished)
    expect(game).toMatchObject({ phase: 'victory', tick: 3258, kills: 35, breaches: 0,
      gateHits: 0, gateHp: 100, coins: 146, reward: 666 })
    expect(game.flights).toHaveLength(0)
    expect(game.restart()).toBe(true)
    expect(game).toMatchObject({ phase: 'preparation', tick: 0, speed: 1, coins: 300, wave: 1, gateHits: 0 })
    expect(game.towers).toHaveLength(0)
    expect(game.road.some(t => t.water || t.ice || t.heated || t.steam)).toBe(false)
  }
})

function siege(speed: 1 | 2) {
  const { game } = playTo(5, speed, { 5: () => {} })
  frameUntil(game, () => !!game.boss?.nextHit)
  expect(game).toMatchObject({ tick: 4024, coins: 216, gateHp: 100 })
  expect(game.boss).toMatchObject({ hp: 44, nextHit: 4064, distance: 110 })
  return game
}

test('siege pauses, repeats every two seconds and awards nothing for a lost wave', () => {
  for (const speed of [1, 2] as const) {
    const game = siege(speed)
    for (let hit = 1; hit <= 7; hit++) {
      frameUntil(game, () => game.gateHits === hit)
      expect(game.tick).toBe(4024 + 40 * hit)
      expect(game.gateHp).toBe(Math.max(0, 100 - 15 * hit))
    }
    game.advance(120)
    expect(game).toMatchObject({ phase: 'defeat', tick: 4304, gateHits: 7, reward: 556, coins: 216 })
    expect(game.sell(game.towers[0]!)).toBe(false)
    expect(game.upgrade(game.towers[0]!, 1)).toBe(false)
  }
})

test('lethal damage takes priority on the gate hit tick and rebuilding after a hit still works', () => {
  for (const speed of [1, 2] as const) {
    for (const hits of [0, 1]) {
      const game = siege(speed)
      // Первый импульс через шаг после стройки, второй через 30 шагов после первого.
      frameUntil(game, () => game.tick === (hits ? 4064 : 4033))
      game.paused = true
      expect(game.sell(game.at({ x: 7, y: 6 })!, 150)).toBe(true)
      const catapult = place(game, 'Catapult', 39, 13)
      place(game, 'Geyser', 39, 15)
      expect(game.upgrade(catapult, 1)).toBe(true)
      game.advance(10)
      expect(game.boss?.hp).toBe(44)
      game.paused = false
      frameUntil(game, () => game.finished)
      expect(game).toMatchObject({ phase: 'victory', tick: hits ? 4095 : 4064, gateHits: hits,
        gateHp: hits ? 85 : 100, kills: 35, reward: 666, coins: 176 })
    }
  }
})

// Считаем попадания на шаге их разрешения, пока эффекты видны в журнале.
function measure(wave: number, changes: Changes) {
  const { game } = playTo(wave, 1, changes)
  const coins = game.coins
  let direct = 0, shards = 0, shardDamage = 0, arrival = 0
  while (game.phase === 'wave' && game.tick < 6000) {
    game.advance(0.05)
    if (game.boss?.nextHit) arrival ||= game.boss.hp
    for (const hit of game.impacts) {
      if (hit.tick !== game.tick) continue
      if (hit.attack === 'Catapult') direct++
      if (hit.attack === 'Shard') {
        shards++
        shardDamage += hit.damage
      }
    }
  }
  return { coins, direct, shards, shardDamage, arrival, tick: game.tick, gate: game.gateHp }
}

test('dry catapults at the bend, including 75% refunds for both water towers', () => {
  for (const [wave, coins, direct, gate] of [[2, 63, 22, 20], [3, 58, 18, 50], [4, 58, 42, 30], [5, 94, 61, 0]] as const) {
    const result = measure(wave, { [wave]: game => {
      for (const tower of game.towers.slice()) {
        if (tower.kind !== 'Catapult') expect(game.sell(tower)).toBe(true)
      }
      for (const [x, y] of [[5, 6], [8, 6], [7, 7], [7, 5]] as const) {
        if (!game.at({ x, y }) && game.coins >= 120) place(game, 'Catapult', x, y)
      }
    } })
    expect(result).toMatchObject({ coins, direct, gate })
  }
})

test('shards, rider slowdown, third catapult and separated fire coverage', () => {
  expect(measure(2, {})).toMatchObject({ direct: 10, shards: 10, shardDamage: 40, tick: 652 })
  expect(measure(2, { 1: game => {
    place(game, 'Geyser', 5, 6)
    place(game, 'Catapult', 7, 6)
  }, 2: () => {} })).toMatchObject({ coins: 188, direct: 10, shards: 0, gate: 100, tick: 652 })
  expect(measure(2, { 2: game => {
    game.sell(game.towers[0]!)
    place(game, 'Geyser', 39, 13)
  } })).toMatchObject({ gate: 10, tick: 1976 })
  for (const variant of [{}, { 2: () => {} }, { 2: (game: Match) => place(game, 'Spring', 39, 13) }]) {
    expect(measure(3, variant)).toMatchObject({ direct: 12, gate: 100, tick: 933 })
  }
  expect(measure(4, { 4: () => {} })).toMatchObject({ coins: 148, gate: 100, tick: 1408 })
  expect(measure(4, { 4: game => game.upgrade(game.at({ x: 7, y: 6 })!, 2) }))
    .toMatchObject({ coins: 48, direct: 18, gate: 100, tick: 1348 })
  expect(measure(5, { 5: game => {
    place(game, 'Obelisk', 30, 15)
    place(game, 'Brazier', 39, 13)
  } })).toMatchObject({ coins: 4, arrival: 9, gate: 0, tick: 4304 })
})
