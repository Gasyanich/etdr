import { expect, test } from '@playwright/test'
import { Combat, Enemy } from '../battle/combat'
import { Match } from '../battle/match'
import { Road } from '../battle/road'
import type { Kind, Tower } from '../placement/rules'

const tower = (kind: Kind, x: number, y: number): Tower => ({ kind, cell: { x, y }, level: 1 })

test('spawns, single breaches, wave reward and reset', () => {
  const match = new Match()
  match.advance(500)
  expect(match.enemies).toHaveLength(0)
  expect(match.start()).toBe(true)
  expect(match.start()).toBe(false)
  expect(match.enemies).toHaveLength(1)
  match.advance(1.95)
  expect(match.enemies[0]!.distance).toBeCloseTo(2.925)
  match.advance(0.05)
  expect(match.enemies).toHaveLength(2)
  match.advance(8)
  expect(match.enemies).toHaveLength(6)
  match.advance(63.3)
  expect(match.gateHp).toBe(100)
  match.advance(0.05)
  expect(match).toMatchObject({ gateHp: 90, coins: 300, breaches: 1 })
  expect(match.restart()).toBe(false)
  match.advance(10)
  expect(match).toMatchObject({ phase: 'break', tick: 1667, kills: 0, breaches: 6, gateHp: 40, coins: 360 })
  match.advance(4.95)
  expect(match.remaining).toBe(1)
  match.advance(0.05)
  expect(match).toMatchObject({ phase: 'wave', wave: 2, remaining: 0 })
  expect(match.enemies).toHaveLength(1)
  match.advance(200)
  match.advance(200)
  expect(match).toMatchObject({ phase: 'defeat', wave: 2, tick: 3270, coins: 360, gateHp: 0 })
  expect(match.build(tower('Spring', 7, 6))).toBe(false)
  expect(match.restart()).toBe(true)
  expect(match).toMatchObject({ phase: 'preparation', tick: 0, speed: 1, coins: 300, gateHp: 100, breaches: 0 })
  expect(match.impacts).toHaveLength(0)
})

test('first-wave reference results at both speeds and different frame times', () => {
  // Конец первой волны в Luau. Все башни без улучшений.
  for (const [towers, tick, gateHp, coins] of [
    [[tower('Geyser', 5, 6), tower('Catapult', 7, 6)], 241, 100, 188],
    [[tower('Spring', 5, 6), tower('Catapult', 7, 6)], 241, 100, 188],
    [[tower('Obelisk', 5, 6), tower('Obelisk', 7, 6), tower('Brazier', 5, 7)], 1667, 50, 88],
    [[tower('Obelisk', 5, 6), tower('Obelisk', 7, 6), tower('Brazier', 7, 7)], 1667, 40, 80],
  ] as const) {
    for (const speed of [1, 2] as const) {
      const match = new Match()
      for (const t of towers) expect(match.build(t)).toBe(true)
      match.start()
      match.speed = speed
      const frame = speed === 1 ? 1 / 60 : 0.13
      for (let t = 0; t < 90 / speed && match.wave === 1 && match.phase === 'wave'; t += frame) {
        match.advance(Math.min(frame, (tick - match.tick) / 20 / speed))
      }
      expect(match).toMatchObject({ tick, gateHp, coins, phase: 'break' })
      expect([...match.flights]).toHaveLength(0)
    }
  }
})

test('pause stops a projectile, sale cancels it and stale offers fail', () => {
  const game = new Match()
  const catapult = tower('Catapult', 7, 6)
  game.build(catapult)
  const offer = game.refund(catapult)
  game.start()
  game.advance(1.8)
  expect([...game.flights]).toHaveLength(1)
  game.paused = true
  game.advance(20)
  expect(game.tick).toBe(36)
  expect(game.sell(catapult, offer)).toBe(false)
  expect(game.sell(catapult, 90)).toBe(true)
  expect([...game.flights]).toHaveLength(0)
  expect(game.coins).toBe(270)
  game.paused = false
  game.advance(0.6)
  expect(game.enemies[0]!.hp).toBe(40)
})

test('west bend balance depends on the order of water and ice along the path', () => {
  for (const [first, iceHits, waterHits, breachTick, hp, coins, finish] of [
    [tower('Catapult', 5, 6), 23, 0, 1587, 70, 144, 1667],
    [tower('Geyser', 5, 6), 6, 6, 0, 100, 188, 241],
    [tower('Geyser', 39, 13), 12, 12, 1507, 50, 148, 1667],
    [tower('Geyser', 5, 5), 9, 6, 0, 100, 188, 281],
    [tower('Geyser', 5, 7), 6, 6, 0, 100, 188, 241],
    [tower('Geyser', 4, 6), 6, 6, 0, 100, 188, 241],
  ] as const) {
    const game = new Match()
    game.build(first)
    game.build(tower('Catapult', 7, 6))
    game.start()
    let ice = 0, water = 0, firstBreach = 0
    while (game.phase === 'wave' && game.tick < 1700) {
      game.advance(0.05)
      for (const hit of game.impacts) {
        if (hit.tick !== game.tick) continue
        if (hit.attack === 'Catapult') ice++
        if (hit.attack === 'Geyser') water++
        if (hit.attack === 'Breach') firstBreach ||= hit.tick
      }
    }
    expect([ice, water, firstBreach]).toEqual([iceHits, waterHits, breachTick])
    expect(game).toMatchObject({ gateHp: hp, coins, tick: finish, phase: 'break' })
  }
})

test('same tick uses build order and the actual target location', () => {
  const geyser = tower('Geyser', 5, 6)
  const catapult = tower('Catapult', 7, 6)
  for (const [towers, hp] of [[[geyser, catapult], 0], [[catapult, geyser], 30], [[catapult], 32]] as const) {
    const combat = new Combat()
    const enemy = new Enemy(1)
    enemy.distance = 6
    combat.flights.set(catapult, [{ tower: catapult, target: enemy, fired: 1, attack: 'Catapult', level: 1 }])
    combat.step(7, towers, [enemy])
    expect(enemy.hp).toBe(hp)
    expect(combat.road.tiles.some(t => t.water || t.ice || t.steam)).toBe(false)
  }
  const combat = new Combat()
  const source = tower('Spring', 11, 5)
  const towers = [source, catapult]
  const target = new Enemy(1)
  target.distance = 10
  combat.road.refresh(towers, 0)
  combat.step(1, towers, [target])
  target.distance = 14
  combat.step(7, towers, [target])
  expect(target.hp).toBe(0)
  expect(combat.road.at(16).ice).toBe(true)
})

test('freeze crosses a corner, respects gaps, does not extend and thaws under a target', () => {
  const road = new Road()
  const towers = [tower('Spring', 7, 5), tower('Spring', 13, 5)]
  road.refresh(towers, 0)
  road.freeze(8.5, 1)
  expect(road.at(12).ice).toBe(true)
  expect(road.at(13).water).toBe(false)
  expect(road.at(14).water).toBe(true)
  const enemy = new Enemy(1)
  enemy.contact(road.at(12), 2)
  expect(enemy.status).toBeUndefined()
  road.freeze(12, 36)
  road.advance(41)
  enemy.contact(road.at(12), 41)
  expect(enemy.status).toBe('Wet')
  road.freeze(12, 42)
  expect(road.at(12).ice).toBe(true)
  road.refresh([], 43)
  expect(road.at(12).ice).toBe(false)
  enemy.contact(road.at(12), 101)
  expect(enemy.status).toBe('Wet')
  enemy.contact(road.at(12), 102)
  expect(enemy.status).toBeUndefined()
})

test('only heated ice melts, then water evaporates and steam expires independently', () => {
  const road = new Road()
  const spring = tower('Spring', 11, 5)
  const brazier = tower('Brazier', 14, 5)
  const enemy = new Enemy(1)
  const a = road.at(15)
  const b = road.at(14)
  road.refresh([spring], 0)
  road.freeze(14, 1)
  road.refresh([spring, brazier], 3)
  road.refresh([spring, brazier], 4)
  road.freeze(15, 5)
  expect(a).toMatchObject({ water: true, steam: false, ice: false })
  enemy.contact(a, 5)
  expect(enemy.status).toBe('Wet')
  road.advance(23)
  expect(b.ice).toBe(true)
  expect(a).toMatchObject({ water: false, heated: true, steam: true })
  enemy.contact(a, 23)
  expect(enemy.status).toBe('Warm')
  road.refresh([spring], 25)
  expect(a).toMatchObject({ water: true, steam: true, heated: false })
  road.advance(63)
  expect(a.steam).toBe(false)
  expect(b.water).toBe(true)
})

test('burn damage, continued heat and extinguishing on the scheduled tick', () => {
  const enemy = new Enemy(1)
  const road = new Road()
  road.refresh([tower('Brazier', 11, 5)], 0)
  enemy.contact(road.at(14), 1)
  enemy.contact(road.at(15), 2)
  expect(enemy.status).toBe('Warm')
  expect(enemy.hit('Obelisk', 3)).toBe(15)
  expect(enemy.status).toBe('Burning')
  expect(enemy.burn(23)).toBe(1)
  enemy.hit('Obelisk', 27)
  expect(enemy.burn(43)).toBe(1)
  enemy.hit('Geyser', 63)
  expect(enemy.burn(63)).toBe(0)
  expect(enemy.status).toBe('Wet')
  expect(road.at(15).steam).toBe(false)
  enemy.hit('Obelisk', 64)
  expect(enemy.status).toBe('Warm')
  expect(enemy.hit('Geyser', 65)).toBe(1)
  expect(enemy.status).toBe('Wet')
})

test('upgrading a catapult keeps the first boulder and its reload unchanged', () => {
  const catapult = tower('Catapult', 7, 6)
  const combat = new Combat()
  const lead = new Enemy(1, 'Ogre')
  const near = new Enemy(2, 'Ogre')
  const far = new Enemy(3, 'Ogre')
  lead.distance = 6
  near.distance = 5
  far.distance = 3
  const step = (tick: number) => combat.step(tick, [catapult], [near, far, lead])
  step(1)
  catapult.level = 2
  step(7)
  expect([lead.hp, near.hp, far.hp]).toEqual([312, 320, 320])
  step(30)
  expect(combat.flights.size).toBe(0)
  step(31)
  // Две лужи по разные стороны сухой клетки на повороте.
  combat.road.at(6).water = combat.road.at(4).water = true
  near.distance = 4
  step(37)
  expect([lead.hp, near.hp, far.hp]).toEqual([272, 316, 320])
  expect(combat.road.at(6).ice).toBe(true)
  expect(combat.road.at(4).ice).toBe(false)
  catapult.level = 3
  step(61)
  step(67)
  expect([lead.hp, near.hp, far.hp]).toEqual([212, 312, 320])
})

test('level III obelisk prioritizes two distinct targets and cancels both on sale', () => {
  const combat = new Combat()
  const obelisk = tower('Obelisk', 7, 6)
  obelisk.level = 3
  const group = [new Enemy(3), new Enemy(2), new Enemy(1)]
  for (const enemy of group) enemy.distance = enemy.id === 3 ? 6 : 5
  combat.step(1, [obelisk], group)
  expect(combat.flights.get(obelisk)?.map(f => f.target.id)).toEqual([3, 1])
  combat.step(5, [obelisk], group)
  expect(group.map(e => e.hp)).toEqual([37, 40, 37])
  combat.step(18, [obelisk], group)
  expect(combat.flights.size).toBe(0)
  combat.step(19, [obelisk], group)
  expect(combat.flights.get(obelisk)).toHaveLength(2)
  combat.remove(obelisk)
  expect(combat.flights.size).toBe(0)
  combat.step(23, [], group)
  expect(group.map(e => e.hp)).toEqual([37, 40, 37])
})

test('geyser upgrades shorten the active cooldown and reach a new target', () => {
  const combat = new Combat()
  const geyser = tower('Geyser', 5, 6)
  const near = new Enemy(1)
  const far = new Enemy(2)
  near.distance = 6
  far.distance = 1
  const step = (tick: number) => combat.step(tick, [geyser], [near, far])
  step(1)
  geyser.level = 2
  step(20)
  expect(near.hp).toBe(38)
  step(21)
  expect([near.hp, far.hp]).toEqual([35, 40])
  geyser.level = 3
  step(41)
  expect([near.hp, far.hp]).toEqual([31, 37])
})

test('overlapping level III fields add a single extra second on contact', () => {
  for (const kind of ['Spring', 'Brazier'] as const) {
    const road = new Road()
    const sources = [tower(kind, 7, 5), tower(kind, 8, 5)]
    for (const t of sources) t.level = 3
    road.refresh(sources, 0)
    const target = new Enemy(1)
    target.contact(road.at(10), 1)
    road.refresh([], 2)
    const expires = kind === 'Spring' ? 82 : 81
    target.contact(road.at(10), expires - 1)
    expect(target.status).toBe(kind === 'Spring' ? 'Wet' : 'Warm')
    target.contact(road.at(10), expires)
    expect(target.status).toBeUndefined()
  }
})
