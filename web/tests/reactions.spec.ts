import { expect, test } from '@playwright/test'
import { Combat, Enemy } from '../battle/combat'
import { Road } from '../battle/road'
import type { Kind, Level, Tower } from '../placement/rules'

const tower = (kind: Kind, x = 11, y = 5, level: Level = 1): Tower => ({ kind, cell: { x, y }, level })

function battle() {
  const combat = new Combat()
  const ground = new Enemy(1, 'Ogre')
  const air = new Enemy(2, 'Wraith')
  ground.distance = air.distance = 14
  const tile = combat.road.at(14)
  const step = (tick: number, towers: readonly Tower[] = []) => combat.step(tick, towers, [ground, air])
  return { combat, road: combat.road, ground, air, tile, step }
}

test('electricity stays in range and cannot wait on a dry tile for a future spring', () => {
  const road = new Road()
  const spring = tower('Spring')
  const storm = tower('Storm', 8, 5)
  road.electrify(storm, 1)
  road.refresh([spring], 2)
  const a = road.at(14), b = road.at(15)
  expect(a.water && b.water).toBe(true)
  expect(a.charged).toBe(false)
  road.electrify(storm, 3)
  expect([a.charged, b.charged]).toEqual([true, false])
  road.electrify(storm, 23)
  road.advance(43)
  expect(a.charged).toBe(true)
  road.advance(63)
  expect(a.charged).toBe(false)
  road.electrify(storm, 64)
  road.freeze(14, 65)
  expect([a.charged, a.ice, b.ice]).toEqual([false, true, true])
  road.advance(105)
  expect(a).toMatchObject({ water: true, charged: false })
})

test('ground shock pulses for six ticks per second even under continuous discharges', () => {
  const { ground, air, road, step } = battle()
  road.refresh([tower('Spring', 13)], 0)
  const storm = tower('Storm', 12)
  let shocked = 0
  for (let tick = 1; tick <= 100; tick++) {
    road.electrify(storm, tick)
    step(tick)
    if (ground.stunned) shocked++
    if (air.stunned) throw new Error('Shock reached the airborne target')
    ground.move(road.at(ground.distance))
    air.move(road.at(air.distance))
  }
  expect(shocked).toBe(30)
  expect(ground.distance).toBeCloseTo(14 + ground.stats.speed * 3.5)
  expect(air.distance).toBeCloseTo(14 + air.stats.speed * 5)
  expect(ground.status).toBe('Wet')
  expect(air.status).toBeUndefined()
  expect(ground.hp).toBe(ground.stats.hp)
})

test('charged steam works on both heights, stops on expiry and keeps its own timer after sale', () => {
  for (const chargeFirst of [true, false]) {
    const { ground, air, tile, road, step } = battle()
    const spring = tower('Spring')
    const hot = tower('Brazier', 12)
    const storm = tower('Storm')
    road.refresh([spring], 0)
    if (chargeFirst) road.electrify(storm, 1)
    road.refresh([spring, hot], 2)
    expect(tile).toMatchObject({ steam: true, water: false, storm: chargeFirst })
    if (!chargeFirst) {
      step(2)
      expect(air.hp).toBe(air.stats.hp)
      expect(air.stunned).toBe(false)
      road.electrify(storm, 3)
    }
    step(3)
    expect([ground.stunned, air.stunned]).toEqual([true, true])
    road.electrify(storm, 4)
    road.refresh([], 5)
    expect(tile).toMatchObject({ storm: true, heated: false, source: false })
    step(9)
    expect([ground.stunned, air.stunned]).toEqual([false, false])
    step(23)
    step(42)
    step(82)
    expect(tile).toMatchObject({ storm: false, steam: false })
    for (const target of [ground, air]) expect(target.hp).toBe(target.stats.hp - 16)
  }
})

test('permanent fields renew steam with a gap, unrelated construction cannot restart the cycle', () => {
  const { road, tile } = battle()
  const fields = [tower('Spring'), tower('Brazier', 12)]
  road.refresh(fields, 0)
  road.advance(40)
  road.refresh([...fields, tower('Oil', 30)], 41)
  expect(tile.steam).toBe(false)
  road.advance(80)
  expect(tile.steam).toBe(true)
  road.refresh([fields[0]!], 81)
  expect(tile).toMatchObject({ water: true, steam: true })
  road.advance(120)
  road.advance(160)
  expect(tile).toMatchObject({ water: true, steam: false })
})

test('oil burns only inside the overlap, in both build orders, and fire damage respects resistance', () => {
  const oil = tower('Oil'), brazier = tower('Brazier', 14)
  for (const fields of [[oil, brazier], [brazier, oil]]) {
    const { combat, road, tile, ground, air, step } = battle()
    const rider = new Enemy(3, 'Rider')
    road.refresh(fields, 0)
    expect(tile).toMatchObject({ oil: true, fire: false })
    ground.move(tile)
    expect(ground.distance).toBeCloseTo(14 + 0.7 * ground.stats.speed / 20)
    ground.distance = air.distance = rider.distance = 15
    const hot = road.at(15)
    expect(hot).toMatchObject({ oil: false, fire: true })
    combat.step(1, fields, [ground, air, rider])
    expect(rider.hp).toBe(rider.stats.hp - 5)
    expect([air.status, air.hp]).toEqual([undefined, air.stats.hp])
    oil.level = 3
    road.refresh(fields, 10)
    step(20)
    step(21)
    expect(ground.hp).toBe(ground.stats.hp - 8 - 12)
    road.refresh([oil, tower('Spring')], 25)
    expect(hot).toMatchObject({ water: true, oil: false, fire: false })
    road.refresh([oil], 26)
    expect(hot.oil).toBe(true)
    oil.level = 1
  }
})

test('fireball ignites its impact cell, fire expires, airborne hits leave ground untouched', () => {
  const oil = tower('Oil')
  for (const attack of ['Catapult', 'Obelisk'] as const) {
    const { combat, air, road, tile } = battle()
    road.refresh([attack === 'Catapult' ? tower('Spring') : oil], 0)
    const shooter = tower(attack)
    combat.step(1, [shooter], [air])
    combat.step(7, [shooter], [air])
    expect(air.hp).toBe(air.stats.hp - (attack === 'Catapult' ? 4 : 3))
    expect([tile.ice, tile.fire, air.stunned]).toEqual([false, false, false])
    air.move(tile)
    expect(air.distance).toBeCloseTo(14 + air.stats.speed / 20)
  }
  const { step, road, tile } = battle()
  const obelisk = tower('Obelisk')
  road.refresh([oil], 0)
  step(1, [obelisk])
  step(5, [obelisk])
  expect([tile.fire, road.at(15).oil]).toEqual([true, true])
  road.ignite(14, 10)
  road.advance(65)
  expect(tile.fire).toBe(true)
  road.advance(70)
  expect(tile.oil).toBe(true)
})

test('thorns strike only grounded targets, cannot lock them down and never fire at an empty road', () => {
  const { combat, ground, air, step } = battle()
  const thorns = [tower('Thorn')]
  combat.step(1, thorns, [air])
  step(2, thorns)
  expect(ground.hp).toBe(ground.stats.hp - 6)
  expect(ground.rooted).toBe(true)
  expect([air.hp, air.rooted]).toEqual([air.stats.hp, false])
  step(8, [tower('Thorn', 12, 5, 3)])
  step(9)
  expect(ground.rooted).toBe(false)
  step(22, [tower('Thorn', 13, 5, 2)])
  expect(ground.rooted).toBe(true)
  step(32)
  expect(ground.rooted).toBe(false)
})

test('direct lightning uses prior moisture, including airborne targets, before resistance', () => {
  for (const wetFirst of [false, true]) {
    const { step, combat, air } = battle()
    const storm = tower('Storm', 11, 5, 2), geyser = tower('Geyser', 12)
    step(1, wetFirst ? [geyser, storm] : [storm, geyser])
    expect(combat.impacts.filter(h => h.attack === 'Storm').map(h => h.damage))
      .toEqual(wetFirst ? [20, 20] : [10, 10])
    expect(air.hit('Catapult', 2)).toBe(20)
  }
  const boss = new Enemy(5, 'Troll')
  boss.hit('Geyser', 1)
  expect(boss.hit('Storm', 2)).toBe(15)
})

test('vortex stays fixed, slows both heights, remembers its level and disappears on sale', () => {
  const { combat, ground, air, tile, step } = battle()
  const wind = tower('Tornado')
  step(1, [wind])
  expect(combat.vortices).toMatchObject([{ kind: 'wind', center: { x: 11, y: 4 }, radius: 2 }])
  for (const enemy of [ground, air]) {
    enemy.move(tile)
    expect(enemy.distance).toBeCloseTo(14 + enemy.stats.speed * 0.7 / 20)
  }
  wind.level = 3
  ground.distance = 17
  step(21, [wind])
  expect(combat.vortices[0]?.center).toEqual({ x: 11, y: 4 })
  expect(ground.hp).toBe(ground.stats.hp - 6)
  expect(air.hp).toBe(air.stats.hp - 12)
  combat.remove(wind)
  expect(combat.vortices).toHaveLength(0)
})

test('vortex only consumes eligible cells and permanent fields refill once after four seconds', () => {
  const { combat, road, tile, step, air } = battle()
  const wind = tower('Tornado', 8)
  const spring = tower('Spring')
  road.refresh([spring], 0)
  step(1, [wind])
  expect(combat.vortices.map(v => v.kind)).toEqual(['water'])
  expect(air.status).toBe('Wet')
  expect([tile.water, road.at(15).water]).toEqual([false, true])
  road.refresh([spring, tower('Brazier', 30)], 2)
  expect(tile.water).toBe(false)
  expect([...road.absorb(wind, 3)]).toEqual(['wind'])
  step(80, [wind])
  expect(tile.water).toBe(false)
  step(81, [wind])
  expect(tile.water).toBe(true)
  expect(combat.vortices).toHaveLength(0)
  road.freeze(14, 82)
  expect([...road.absorb(wind, 82)]).toEqual(['wind'])
  expect(tile.ice).toBe(true)
  step(122, [wind])
  expect(combat.vortices[0]?.kind).toBe('water')
  road.refresh([], 123)
  step(202)
  expect(tile.water).toBe(false)
})

test('steam is available to lightning and then wind on the same tick, and is consumed only once', () => {
  for (const stormFirst of [true, false]) {
    const { road, ground, air, tile, step, combat } = battle()
    const storm = tower('Storm', 10)
    const wind = tower('Tornado', 12)
    road.refresh([tower('Spring'), tower('Brazier', 11, 3)], 0)
    expect(tile).toMatchObject({ water: false, steam: true })
    step(1, stormFirst ? [storm, wind] : [wind, storm])
    expect(combat.vortices.map(v => v.kind)).toEqual([stormFirst ? 'lightning' : 'water'])
    expect(tile).toMatchObject({ water: false, storm: false, steam: false })
    expect(combat.impacts.some(hit => hit.attack === 'Cloud')).toBe(false)
    expect([...road.absorb(wind, 2)]).toEqual(['wind'])
    expect(ground.stunned && air.stunned).toBe(stormFirst)
    expect(air.status).toBe(stormFirst ? undefined : 'Wet')
  }
})

test('intersecting fire and water cancel in either order and leave the storm intact', () => {
  for (const fireFirst of [true, false]) {
    const { road, step, combat, air } = battle()
    const wind = tower('Tornado')
    road.refresh([tower('Spring')], 0)
    road.electrify(tower('Storm'), 0)
    step(1, [wind])
    const water = [tower('Spring', 12)]
    const fire = [tower('Oil'), tower('Brazier', 12, 5, 2)]
    const one = tower('Tornado', 10)
    const two = tower('Tornado', 12)
    road.refresh([], 2)
    road.refresh(fireFirst ? fire : water, 2)
    step(2, [wind, one])
    expect(combat.vortices.map(v => v.kind)).toEqual(['lightning', fireFirst ? 'fire' : 'water'])
    expect(air.status).toBe(fireFirst ? 'Burning' : 'Wet')
    road.refresh(fireFirst ? water : fire, 3)
    step(3, [wind, one, two])
    expect(combat.vortices.map(v => v.kind)).toEqual(['lightning'])
  }
})
