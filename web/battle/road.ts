import { path, type Cell } from '../map/crystalDepths'
import { covers, stats, type Tower } from '../placement/rules'
import { ticksPerSecond } from './waves'

export class RoadTile {
  water = false
  source = false
  waterBonus = 0
  heatBonus = 0
  heated = false
  iceUntil = 0
  meltUntil = 0
  steamUntil = 0
  get steam() { return this.steamUntil > 0 }
  get ice() { return this.iceUntil > 0 }

  constructor(readonly cell: Cell) {}

  evaporate(tick: number) {
    this.water = false
    this.meltUntil = 0
    this.steamUntil = tick + 2 * ticksPerSecond
  }
}

// Совпадение на половине шага относится к следующей клетке маршрута.
const indexAt = (distance: number) => Math.floor(distance + 0.5 + 1e-9)

export class Road {
  readonly tiles = path.map(cell => new RoadTile(cell))
  version = 0

  at(distance: number) { return this.tiles[indexAt(distance)]! }

  advance(tick: number) {
    for (const tile of this.tiles) {
      if (tile.iceUntil && tick >= tile.iceUntil) {
        tile.iceUntil = 0
        tile.water = true
        this.version++
      }
      if (tile.meltUntil && tick >= tile.meltUntil) {
        tile.evaporate(tick)
        this.version++
      }
      if (tile.steamUntil && tick >= tile.steamUntil) {
        tile.steamUntil = 0
        this.version++
      }
    }
  }

  refresh(towers: readonly Tower[], tick: number) {
    this.version++
    for (const tile of this.tiles) {
      let source = false
      let heated = false
      tile.waterBonus = tile.heatBonus = 0
      for (const tower of towers) {
        if (tower.kind !== 'Spring' && tower.kind !== 'Brazier') continue
        if (!covers(tower, tile.cell)) continue
        if (tower.kind === 'Spring') {
          source = true
          tile.waterBonus = Math.max(tile.waterBonus, stats(tower).bonus)
        } else {
          heated = true
          tile.heatBonus = Math.max(tile.heatBonus, stats(tower).bonus)
        }
      }
      // Перестройка вдали от лужи не продлевает нагрев и не создаёт пар повторно.
      if (!source) {
        tile.water = false
        tile.iceUntil = tile.meltUntil = 0
      } else if (!heated) {
        tile.water = !tile.ice
        tile.meltUntil = 0
      } else if (tile.ice) {
        tile.iceUntil = 0
        tile.water = true
        tile.meltUntil = tick + ticksPerSecond
      } else if (!tile.heated || !tile.source) {
        tile.evaporate(tick)
      }
      tile.source = source
      tile.heated = heated
    }
  }

  freeze(distance: number, tick: number) {
    const origin = indexAt(distance)
    const freezeOne = (tile?: RoadTile) => {
      if (!tile?.water || tile.heated) return false
      tile.water = false
      tile.iceUntil = tick + 2 * ticksPerSecond
      return true
    }
    if (!freezeOne(this.tiles[origin])) return
    this.version++
    for (const direction of [-1, 1]) {
      let i = origin + direction
      while (freezeOne(this.tiles[i])) i += direction
    }
  }
}
