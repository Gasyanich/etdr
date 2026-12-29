import { tile, toWorld } from './crystalDepths'

// Добавляем детали к существующим инстансам камня и света, без отдельных мешей.
// Код в tint.a отличает переносимый декор от постоянных скал и огней шахты.
const stone = 4, gem = 5, sprout = 6, flame = 7, cart = 8, ore = 9

export function addScenery(matrices: number[], colors: number[], lights: number[], halos: number[]) {
  // При перезапуске узор камней и расположение спор остаются прежними.
  let seed = 193
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  function tint(list: number[], rgb: number, tag: number) {
    list.push((rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, tag)
  }

  function glow(x: number, y: number, z: number, size: number, rgb: number, strength: number) {
    lights.push(size, 0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, x, y, z, 1)
    tint(halos, rgb, strength)
  }

  let cx = 0, cz = 0
  function at(x: number, y: number) {
    if (tile({ x, y }) !== '.') throw new Error('Scenery outside the shelf ' + x + ', ' + y)
    const p = toWorld({ x, y })
    cx = p.x
    cz = p.z
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number,
      rgb: number, tag = stone, angle = 0) {
    const s = Math.sin(angle), c = Math.cos(angle)
    matrices.push(c * w, s * w, 0, 0, -s * h, c * h, 0, 0, 0, 0, d, 0, cx + x, y, cz + z, 1)
    tint(colors, rgb, tag)
  }

  function chips(x: number, z: number, size: number) {
    box(x - 0.3, 0.04, z + 0.3, size * 1.24, 0.05, size, 0x101944)
    box(x, size * 0.17, z, size, size * 0.34, size * 0.85, random() > 0.5 ? 0x394780 : 0x344c8a)
  }

  // Друзы самоцветов с огранёнными вершинами, в том числе у краёв разлома.
  for (const [x, y, size, purple] of [
    [4, 5, 0.7], [9, 6, 0.6, true], [14, 9, 1], [15, 9, 0.5],
    [3, 12, 0.6], [7, 15, 0.75, true], [12, 14, 0.55], [17, 15, 0.75, true],
    [10, 19, 0.9], [24, 5, 0.65], [28, 4, 1, true], [29, 4, 0.55, true],
    [33, 10, 0.68], [28, 10, 0.6, true], [37, 8, 1], [37, 9, 0.53],
    [25, 15, 0.8], [35, 17, 1, true], [39, 17, 0.57], [29, 19, 0.5],
  ] as const) {
    at(x, y)
    const mineral = purple ? 0x9646df : 0x00a8cb
    const tip = purple ? 0xec94ff : 0x5ffaf1
    chips(-0.2, 0.05, 5 * size)
    for (const [dx, dz, scale, angle] of [[0, -0.5, 1, -0.08], [-2, 0.3, 0.6, 0.3], [1.7, 1.15, 0.43, -0.4]] as const) {
      const w = size * (0.8 + scale), h = size * scale * 5.2
      box(dx * size, h / 2, dz * size, w, h, w, mineral, gem, angle)
      box(dx * size - Math.sin(angle) * h / 2, h, dz * size, w * 0.71, w * 0.71, w * 0.98,
        tip, gem, Math.PI / 4 + angle)
    }
    chips(1.7, 2.4, 1.45 * size)
    glow(cx, 2.4 * size, cz, 22 * size, mineral, -0.52)
  }

  for (const [x, y] of [[3, 10], [10, 10], [15, 6], [4, 18], [15, 19], [31, 5], [38, 11],
    [26, 10], [33, 14], [27, 19]] as const) {
    at(x, y)
    for (const [dx, dz, s] of [[-1.25, -0.75, 1], [1.6, 1, 0.68], [-1, 2.1, 0.4]] as const) {
      box(dx, 0.06, dz, 3 * s, 0.08, 2.8 * s, 0x101944)
      box(dx, 1.3 * s, dz, s, 2.6 * s, s, 0xac88d4)
      box(dx, 2.4 * s, dz, 3.25 * s, 0.65 * s, 3.25 * s, 0xe883f8, gem)
      box(dx, 3 * s, dz, 3.6 * s, 0.8 * s, 3.6 * s, 0x8138c8)
      box(dx, 3.6 * s, dz, 2.35 * s, 0.56 * s, 2.35 * s, 0xa455e3)
      box(dx - 0.4 * s, 3.93 * s, dz, 0.73 * s, 0.12 * s, 0.68 * s, 0xffc6fc, gem)
    }
    glow(cx, 2.6, cz, 17, 0xba52fe, -0.52)
  }

  // Шпалы и гружёные вагонетки в старых выработках.
  for (const [column, row] of [[10, 8], [27, 14], [35, 5]] as const) {
    for (let i = -1; i <= 1; i++) {
      at(column + i, row)
      for (const dx of [-2, 2]) box(dx, 0.23, 0, 1.3, 0.46, 5.5, 0x74435b)
      for (const z of [-1.6, 1.6]) box(0, 0.6, z, 8, 0.36, 0.42, 0x7474a1)
    }
    at(column, row)
    for (const dx of [-1.9, 1.9]) box(dx, 1.39, 0, 1.45, 1.45, 4.25, 0x121433, cart)
    box(0, 2.8, 0, 5.8, 2.4, 3.9, 0xa36269, cart)
    box(0, 4, 0, 6.7, 0.68, 4.6, 0x757ba1, cart)
    for (const dx of [-2.32, 2.32]) box(dx, 2.8, 2.01, 0.65, 2.4, 0.18, 0x4b3b5f, cart)
    for (let i = -1; i <= 1; i++) box(i * 1.62, 4.6, 0, 1.51, 1.86 - Math.abs(i), 2.4,
      i === 0 ? 0x57f8ff : 0x18b5d3, ore, -0.55 * i)
  }

  for (const [x, y] of [[7, 6], [14, 8], [8, 10], [12, 10], [15, 14], [9, 15], [2, 15],
    [8, 19], [12, 19], [26, 4], [30, 5], [32, 9], [26, 9], [36, 8], [37, 12],
    [32, 16], [36, 17], [25, 18], [31, 19], [16, 5], [5, 4], [3, 17], [39, 7]] as const) {
    at(x, y)
    chips(-1.25, -0.6, 1.7 + random() * 1.8)
    chips(1.5, 1.5, 1.45)
    const colour = random() > 0.65 ? 0x8446bd : 0x177891
    for (let i = -2; i <= 2; i++) {
      const h = 1.5 + 2.1 * random()
      box(1 + i * 0.5, h * 0.43, -1.6 + random(), 0.51, h, 0.51, colour, sprout, -i * 0.36)
    }
  }

  // Факелы у входа и парящие над пропастью споры находятся вне площадок.
  cx = cz = 0
  for (const x of [-187.5, -168.5]) {
    box(x, 10.1, -33, 2.2, 3.6, 2.2, 0xff46ba, flame)
    box(x - 0.16, 11.6, -33, 1.38, 3.7, 1.38, 0xffdfce, flame)
    glow(x, 11, -33, 24, 0xff37de, 0.85)
  }
  for (const z of [-126, -82, -38, 6, 50, 94]) glow(0, -19, z, 65, 0x833bff, 0.45)
  for (let i = 0; i < 96; i++) {
    glow((random() - 0.5) * 29, -13 + random() * 10, -115 + random() * 197,
      1.15 + random() * 1.9, random() < 0.5 ? 0xc98bff : 0x40f8ff, 2)
  }
}
