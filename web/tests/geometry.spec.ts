import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { MapCamera, pitch } from '../map/camera'
import { atDistance, fromWorld, height, path, rows, tile, toWorld, width } from '../map/crystalDepths'

test('grid, path and bridge match the source map', () => {
  const source = readFileSync('src/shared/CrystalDepths.luau', 'utf8')
  const reference = [...source.matchAll(/"([.#~^=SB]{41})"/g)].map(match => match[1])
  expect(rows).toEqual(reference)
  expect([width, height, path.length]).toEqual([41, 23, 111])
  const turns = [
    [1, 1, 8], [6, 6, 8], [10, 6, 4], [21, 17, 4], [29, 17, 12], [41, 5, 12],
    [46, 5, 17], [72, 31, 17], [77, 31, 12], [83, 25, 12], [88, 25, 7],
    [98, 35, 7], [105, 35, 14], [111, 41, 14],
  ] as const
  for (const [step, x, y] of turns) expect(path[step - 1]).toEqual({ x, y })
  expect(path.map(tile).join('')).toMatch(/^S#{58}={5}#{46}B$/)
  expect(atDistance(-1)).toEqual(path[0])
  expect(atDistance(5.5)).toEqual({ x: 6, y: 7.5 })
  expect(atDistance(110.1)).toEqual(path.at(-1))

  // Сопоставляем маршрут с реально отрисованными плитами и балками настила.
  const model = JSON.parse(readFileSync('scene/Maps/CrystalDepths.model.json', 'utf8'))
  const surface = new Map<string, string>()
  for (const group of model.Children) {
    for (const part of group.Children) {
      if (part.Name !== 'Paver' && part.Name !== 'Bearer') continue
      const [x, , z] = part.Properties.CFrame
      surface.set(`${x},${z}`, part.Name)
    }
  }
  expect(surface.size).toBe(path.length)
  for (const cell of path) {
    const { x, z } = toWorld(cell)
    expect(surface.get(`${x},${z}`)).toBe(tile(cell) === '=' ? 'Bearer' : 'Paver')
  }
})

test('cell boundaries and inverse projection', () => {
  const cells = rows.flatMap((row, y) => [...row].map((_, x) => ({ x: x + 1, y: y + 1 })))
  expect(cells.map(cell => fromWorld(toWorld(cell)))).toEqual(cells)
  expect(fromWorld({ x: -164, z: -92 })).toEqual({ x: 1, y: 1 })
  expect(fromWorld({ x: 164, z: 0 })).toBeUndefined()
  expect(fromWorld({ x: 0, z: 92 })).toBeUndefined()
  expect(fromWorld({ x: NaN, z: 0 })).toBeUndefined()
  expect(tile({ x: 7.5, y: 5 })).toBeUndefined()
})

test('portals stay inside the safe area of a landscape phone', () => {
  const view = new MapCamera(874, 402, 60)
  const right = view.center.x + 192 * view.focal /
    (view.distance - 16 * Math.cos(pitch) - 27 * Math.sin(pitch))
  expect(right).toBeLessThanOrEqual(874 - 60)
})

for (const [w, h] of [[800, 360], [874, 402], [1280, 720], [402, 874]] as const) {
  test(`route fits and gestures keep their anchor at ${w}x${h}`, () => {
    const view = new MapCamera(w, h)
    const visible = path.map(cell => {
      const { x, z } = toWorld(cell)
      const scale = view.focal / (view.distance - z * Math.cos(pitch))
      const screen = { x: w / 2 + x * scale, y: h / 2 + z * Math.sin(pitch) * scale }
      if (screen.x < 0 || screen.x >= w || screen.y < 60 || screen.y >= h - 60) return
      return fromWorld(view.ground(screen))
    })
    expect(visible).toEqual(path)

    const cursor = { x: w * 0.65, y: h * 0.55 }
    const anchor = view.ground(cursor)
    view.move(cursor, view.center, 2)
    expect(view.focus.x).toBeCloseTo(anchor.x)
    expect(view.focus.z).toBeCloseTo(anchor.z)
    view.move(view.center, view.center, 100)
    expect(view.zoom).toBe(view.maxZoom)
    for (const side of [-1, 1]) {
      view.move(view.center, { x: -side * 10_000, y: h / 2 }, 1)
      expect(view.focus.x).toBe(side * 160)
    }
    view.move(cursor, cursor, 0.001)
    expect(view.zoom).toBe(1)
    expect(view.focus).toEqual({ x: 0, z: 0 })
  })
}
