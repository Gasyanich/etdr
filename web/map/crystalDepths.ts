// Координаты клеток начинаются с единицы. В мире X направлен вправо, Z — к зрителю.
export type Cell = Readonly<{ x: number; y: number }>
export type Ground = Readonly<{ x: number; z: number }>

export const rows = [
  '^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^',
  '^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^',
  '^^^^..............~~~~~..............^^^^',
  '^^...############.~~~~~................^^',
  '^^...#..........#.~~~~~................^^',
  '^....#..........#.~~~~~.................^',
  '.....#..........#.~~~~~.###########.....^',
  'S#####..........#.~~~~~.#.........#.....^',
  '................#.~~~~~.#.........#.....^',
  '^...............#.~~~~~.#.........#.....^',
  '^...............#.~~~~~.#.........#....^^',
  '^...#############.~~~~~.#######...#....^^',
  '^...#.............~~~~~.......#...#....^^',
  '^...#.............~~~~~.......#...######B',
  '^...#.............~~~~~.......#........^^',
  '^...#.............~~~~~.......#........^^',
  '^...##############=====########.........^',
  '^.................~~~~~.................^',
  '^^................~~~~~................^^',
  '^^^...............~~~~~...............^^^',
  '^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^',
  '^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^',
  '^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^',
] as const

export const width = rows[0].length
export const height = rows.length
export const cellSize = 8

export function tile({ x, y }: Cell) {
  return Number.isInteger(x) && Number.isInteger(y) ? rows[y - 1]?.[x - 1] : undefined
}

export function toWorld({ x, y }: Cell): Ground {
  return { x: (x - (width + 1) / 2) * cellSize, z: (y - (height + 1) / 2) * cellSize }
}

export function fromWorld({ x, z }: Ground): Cell | undefined {
  const cell = {
    x: Math.floor(x / cellSize + width / 2) + 1,
    y: Math.floor(z / cellSize + height / 2) + 1,
  }
  return tile(cell) ? cell : undefined
}

function tracePath(): readonly Cell[] {
  const road: Cell[] = []
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error('Unequal row lengths')
    for (let x = 0; x < width; x++) {
      if ('S#=B'.includes(row[x]!)) road.push({ x: x + 1, y: y + 1 })
    }
  })

  const remaining = new Set(road)
  let next = road.filter(cell => tile(cell) === 'S')
  const path: Cell[] = []
  while (next.length === 1) {
    const current = next[0]!
    path.push(current)
    remaining.delete(current)
    if (tile(current) === 'B') {
      if (remaining.size !== 0) throw new Error('Unreachable road cells')
      return path
    }
    next = [...remaining].filter(cell =>
      Math.abs(cell.x - current.x) + Math.abs(cell.y - current.y) === 1)
  }
  throw new Error('Missing or branching road')
}

export const path = tracePath()

export function atDistance(distance: number): Cell {
  const d = Math.max(0, Math.min(distance, path.length - 1))
  const i = Math.floor(d)
  const a = path[i]!
  const b = path[i + 1] ?? a
  return { x: a.x + (b.x - a.x) * (d - i), y: a.y + (b.y - a.y) * (d - i) }
}
