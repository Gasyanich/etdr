import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { toWorld } from '../map/crystalDepths'
import { MapCamera } from '../map/camera'
import { Match } from '../battle/match'
import { catalog, covers, kinds, type Kind, type Tower } from '../placement/rules'

const tower = (kind: Kind, x: number, y: number): Tower => ({ kind, cell: { x, y }, level: 1 })

test('the first five towers retain prototype prices and radii, all nine have three levels', () => {
  const config = readFileSync('src/shared/TowerConfig.luau', 'utf8')
  const reference = [...config.matchAll(/\blevel\((\d+), (\d+),/g)].map(([, price, radius]) => [Number(price), Number(radius)])
  expect(reference).toHaveLength(15)
  const original = ['Spring', 'Geyser', 'Catapult', 'Obelisk', 'Brazier'] as const
  expect(original.flatMap(kind => catalog[kind].levels.map(step => [step.price, step.radius]))).toEqual(reference)
  expect(kinds).toHaveLength(9)
  for (const kind of kinds) expect(catalog[kind].levels).toHaveLength(3)
})

test('placement, exact balance and stale commands', () => {
  const game = new Match()
  const spring = tower('Spring', 7, 5)
  for (const [x, y] of [[0, 7], [42, 7], [7, 24], [7.1, 5], [1, 8], [41, 14],
      [6, 5], [20, 17], [20, 16], [1, 1]] as const) {
    expect(game.build(tower('Spring', x, y))).toBe(false)
  }
  expect(game.coins).toBe(300)
  expect(game.build(spring)).toBe(true)
  expect(game.build(spring)).toBe(false)
  expect(game.build(tower('Obelisk', 7, 5))).toBe(false)
  expect(game.coins).toBe(200)
  expect(game.sell(spring)).toBe(true)
  expect(game.sell(spring)).toBe(false)
  expect(game.build({ ...spring })).toBe(true)
  expect(game.sell(spring)).toBe(false)
  expect(game.build(tower('Catapult', 8, 6))).toBe(true)
  expect(game.build(tower('Geyser', 9, 6))).toBe(false)
  expect(game.coins).toBe(80)
  expect(game.build(tower('Brazier', 9, 6))).toBe(true)
  expect(game.coins).toBe(0)
  expect(game.towers).toHaveLength(3)
})

test('fields touch squares and direct attacks target points', () => {
  for (const kind of ['Spring', 'Brazier'] as const) {
    const field = tower(kind, 7, 5)
    expect(covers(field, { x: 9, y: 4 })).toBe(true)
    expect(covers(field, { x: 10, y: 4 })).toBe(false)
  }
  const geyser = tower('Geyser', 7, 5)
  expect(covers(geyser, { x: 10, y: 4 })).toBe(false)
  expect(covers(geyser, { x: 10 + 1e-13, y: 5 })).toBe(true)
  expect(covers(geyser, { x: 10.001, y: 5 })).toBe(false)
  expect(covers(tower('Catapult', 7, 5), { x: 10, y: 4 })).toBe(true)
  expect(covers(tower('Catapult', 7, 5), { x: 11, y: 4 })).toBe(false)
})

test('only the overlap evaporates, regardless of build order', () => {
  const spring = tower('Spring', 11, 5)
  const brazier = tower('Brazier', 14, 5)
  for (const order of [[spring, brazier], [brazier, spring]]) {
    const game = new Match()
    const road = (x: number) => game.road.find(t => t.cell.x === x && t.cell.y === 4)
    for (const t of order) expect(game.build(t)).toBe(true)
    expect(road(11)).toMatchObject({ water: true, heated: false, steam: false })
    expect(road(12)).toMatchObject({ water: false, heated: true, steam: true })
    expect(road(14)).toMatchObject({ water: false, heated: true, steam: false })
    expect(game.road.filter(t => t.steam).map(t => t.cell.x)).toEqual([12, 13])
    expect(game.sell(brazier)).toBe(true)
    expect(road(12)).toMatchObject({ water: true, heated: false, steam: true })
    expect(game.sell(spring)).toBe(true)
    expect(game.road.some(t => t.water || t.heated)).toBe(false)
    expect(game.coins).toBe(300)
  }
})

test('attacks need a target and field coverage extends onto the bridge', () => {
  const game = new Match()
  const spring = tower('Spring', 18, 16)
  expect(game.build(spring)).toBe(true)
  expect(game.road.find(t => t.cell.x === 20 && t.cell.y === 17)?.water).toBe(true)
  const before = game.road
  for (const kind of ['Geyser', 'Obelisk', 'Catapult'] as const) {
    const attacker = tower(kind, 18, 18)
    expect(game.build(attacker)).toBe(true)
    expect(game.road).toEqual(before)
    game.sell(attacker)
  }
})

test('selected edge cells remain between panels through zoom and pan', () => {
  for (const [w, h] of [[800, 360], [874, 402], [1280, 720]] as const) {
    const view = new MapCamera(w, h)
    for (const x of [1, 41]) for (const y of [1, 23]) {
      const anchor = toWorld({ x, y })
      for (const factor of [1, 5, 50, 0.01]) {
        view.move(view.center, { x: x * 100 - 2000, y: y * 100 - 1000 }, factor)
        view.keepVisible(anchor, 70, h - 87)
        const point = view.project(anchor)
        expect(point.x).toBeGreaterThan(0)
        expect(point.x).toBeLessThan(w)
        expect(point.y).toBeGreaterThan(70)
        expect(point.y).toBeLessThan(h - 87)
        expect(view.ground(point).x).toBeCloseTo(anchor.x)
        expect(view.ground(point).z).toBeCloseTo(anchor.z)
      }
    }
  }
})

test('only the next affordable level is accepted and refunds include all upgrades', () => {
  const game = new Match()
  const spring = tower('Spring', 7, 5)
  const covered = (x: number) => game.road.find(t => t.cell.x === x && t.cell.y === 4)?.water
  expect(game.build({ ...spring, level: 2 })).toBe(false)
  expect(game.build(spring)).toBe(true)
  expect(covered(10)).toBe(false)
  expect(game.upgrade({ ...spring }, 1)).toBe(false)
  expect(game.upgrade(spring, 1)).toBe(true)
  expect(game.upgrade(spring, 1)).toBe(false)
  expect([covered(10), covered(11)]).toEqual([true, false])
  expect(game.coins).toBe(160)
  expect(game.upgrade(spring, 2)).toBe(true)
  expect(game.upgrade(spring, 3)).toBe(false)
  expect(covered(11)).toBe(true)
  expect(game.refund(spring)).toBe(200)
  const geyser = tower('Geyser', 5, 6)
  expect(game.build(geyser)).toBe(true)
  expect(game.upgrade(geyser, 1)).toBe(false)
  expect(geyser.level).toBe(1)
  expect(game.coins).toBe(0)
  game.start()
  expect(game.sell(spring, 200)).toBe(false)
  expect(game.sell(spring, 150)).toBe(true)
  expect(game.sell(geyser)).toBe(true)
  expect(game.upgrade(geyser, 1)).toBe(false)
  expect(game.coins).toBe(225)
})
