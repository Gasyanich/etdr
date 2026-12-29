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
    box(x - 0.3, 0.04, z + 0.3, size * 1.24, 0.05, size, 0x15171a)
    box(x, size * 0.17, z, size, size * 0.34, size * 0.85, random() > 0.5 ? 0x58574e : 0x4b4d48)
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
    const mineral = purple ? 0x9b5231 : 0x30867c
    const tip = purple ? 0xf5aa50 : 0x74dbba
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
      box(dx, 0.06, dz, 3 * s, 0.08, 2.8 * s, 0x15171a)
      box(dx, 1.3 * s, dz, s, 2.6 * s, s, 0xa7937a)
      box(dx, 2.4 * s, dz, 3.25 * s, 0.65 * s, 3.25 * s, 0xf68e38, gem)
      box(dx, 3 * s, dz, 3.6 * s, 0.8 * s, 3.6 * s, 0x8e3b2a)
      box(dx, 3.6 * s, dz, 2.35 * s, 0.56 * s, 2.35 * s, 0xb55429)
      box(dx - 0.4 * s, 3.93 * s, dz, 0.73 * s, 0.12 * s, 0.68 * s, 0xffd481, gem)
    }
    glow(cx, 2.6, cz, 17, 0xef7025, -0.52)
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
      i === 0 ? 0x9ae4b6 : 0x199d80, ore, -0.55 * i)
  }

  for (const [x, y] of [[7, 6], [14, 8], [8, 10], [12, 10], [15, 14], [9, 15], [2, 15],
    [8, 19], [12, 19], [26, 4], [30, 5], [32, 9], [26, 9], [36, 8], [37, 12],
    [32, 16], [36, 17], [25, 18], [31, 19], [16, 5], [5, 4], [3, 17], [39, 7]] as const) {
    at(x, y)
    chips(-1.25, -0.6, 1.7 + random() * 1.8)
    chips(1.5, 1.5, 1.45)
    const colour = random() > 0.65 ? 0x9f6127 : 0x6f813b
    for (let i = -2; i <= 2; i++) {
      const h = 1.5 + 2.1 * random()
      box(1 + i * 0.5, h * 0.43, -1.6 + random(), 0.51, h, 0.51, colour, sprout, -i * 0.36)
    }
  }

  // Выгоревшие рощи и надгробия. Каждая группа освобождает одну клетку.
  for (const [x, y] of [[4, 6], [3, 5], [8, 7], [8, 9], [13, 7], [14, 6], [16, 10],
    [3, 14], [6, 14], [10, 15], [16, 15], [14, 19], [6, 19], [25, 4], [29, 5],
    [32, 4], [36, 6], [39, 9], [29, 10], [31, 9], [24, 14], [29, 15], [34, 16],
    [38, 17], [32, 19], [27, 16]] as const) {
    at(x, y)
    const h = 4.2 + random() * 4
    box(0, 0.05, 0, 5.2, 0.11, 3.2, 0x191c1a)
    box(0, h * 0.36, 0, 1.24, h * 0.78, 1.1, 0x382921, stone, -0.07)
    box(0.1, h * 0.86, 0, 0.74, h * 0.45, 0.65, 0x453532, stone, 0.32)
    for (const sign of [-1, 1]) {
      const fork = h * (0.33 + random() * 0.22)
      box(sign * 1.2, fork + 0.81, 0, 0.67, 3.1, 0.66, 0x463129, stone, -sign * 0.99)
      box(sign * 2.6, fork + 2.53, 0, 0.43, 2.25, 0.42, 0x3e302d, stone, -sign * 0.11)
      box(sign * 2.06, 0.4, 0.37, 3.1, 0.71, 1, 0x2a211e, stone, -sign * 0.17)
      if (random() > 0.39) box(sign * 2.48, fork + 3.5, 0, 2.5, 1.03, 2.3, 0x913f1e, sprout)
    }
  }
  for (const [x, y] of [[11, 6], [12, 6], [10, 7], [11, 7], [14, 14], [13, 15],
      [26, 5], [28, 9], [28, 15], [36, 11], [37, 11], [36, 12], [34, 18]] as const) {
    at(x, y)
    const lean = random() * 0.34 - 0.17
    box(0, 0.28, 0, 4.6, 0.56, 3, 0x232327)
    box(0, 2.7, 0, 1.24, 5, 1.12, 0x81796a, stone, lean)
    box(-lean, 3.52, 0, 3.7, 1, 1.14, 0x918675, stone, lean)
    box(1.38, 1.04, 0.62, 0.42, 1.43, 0.42, 0xffc475, gem)
    glow(cx, 1.4, cz, 17, 0xff832a, -0.68)
  }

  // Низкие островки мха прерывают сетку между каменными плитами.
  for (let row = 3; row <= 20; row++) for (let col = 2; col <= 40; col++) {
    if (tile({ x: col, y: row }) !== '.' || random() > 0.46) continue
    at(col, row)
    const x = 5 * random() - 2.5, z = 5 * random() - 2.5
    for (let k = 0; k < 5; k++) {
      const h = 0.46 + 1.18 * random()
      box(x + random() * 2 - 1, h * 0.36, z + random() * 2 - 1, 0.61, h, 0.56,
        random() < 0.72 ? 0x5d6939 : 0x995128, sprout, 1.46 * random() - 0.73)
    }
  }

  // Факелы у входа и парящие над пропастью споры находятся вне площадок.
  cx = cz = 0
  // От святилища уцелели три стрельчатых окна в дальней стене.
  // Они стоят за игровым полем и служат ориентирами при перемещении камеры.
  for (const x of [-78, 111, 137]) {
    const z = -88
    const light = x < 0 ? 0xf58a35 : 0x54b99c
    const base = x === 137 ? 13 : 17
    box(x, base + 6, z, 17, 26, 4, 0x14181d, 0)
    for (const side of [-1, 1]) {
      box(x + side * 9, base + 4, z + 1, 3.8, 24, 6, 0x494447, 0)
      box(x + side * 9, base + 14, z + 1, 5.1, 2, 7, 0x89755c, 0)
      box(x + side * 4.7, base + 19, z + 1, 3.4, 15, 5, 0x635958, 0, side * 0.72)
      box(x + side * 3, base + 6, z + 2.2, 1.8, 13, 0.8, light, 1)
      box(x + side * 3, base + 6, z + 2.8, 2.2, 0.64, 0.5, 0x221f23, 0)
    }
    box(x, base + 7, z + 2.2, 1.4, 17, 0.8, light, 1)
    box(x, base + 19, z + 2.3, 3.2, 3.2, 0.8, light, 1, Math.PI / 4)
    glow(x, base + 9, z + 4, 35, light, 0.54)
  }
  for (const x of [168, 186]) {
    for (let tier = 0; tier < 4; tier++) {
      const w = 5.9 - tier * 1.5
      box(x, 21 + tier * 2.5, 10, w, 2.6, w, 0x393844, 0)
    }
    box(x, 31.7, 10, 0.74, 4.8, 0.74, 0xcc9960, 0)
    box(x, 34, 10, 1.72, 1.72, 1.72, 0x85e2a2, 1, Math.PI / 4)
    glow(x, 34, 10, 14, 0x76ffc2, 0.65)
  }
  for (const x of [-187.5, -168.5]) {
    box(x, 10.1, -33, 2.2, 3.6, 2.2, 0xff5417, flame)
    box(x - 0.16, 11.6, -33, 1.38, 3.7, 1.38, 0xffdfce, flame)
    glow(x, 11, -33, 24, 0xff700e, 0.85)
  }
  for (const z of [-126, -82, -38, 6, 50, 94]) glow(0, -19, z, 65, 0x30ac82, 0.45)
  for (let i = 0; i < 32; i++) {
    glow((random() - 0.5) * 375, 4 + random() * 6, (random() - 0.5) * 180,
      52 + random() * 56, 0x95afb0, 3)
    glow(-176 + random() * 20, -3, -23 - 13 * random(), 1 + random() * 1.2, 0xff8938, 2)
  }
  for (let i = 0; i < 96; i++) {
    glow((random() - 0.5) * 29, -13 + random() * 10, -115 + random() * 197,
      1.15 + random() * 1.9, random() < 0.5 ? 0xf6cf8f : 0x63ffc5, 2)
  }
}
