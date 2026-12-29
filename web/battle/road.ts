import { path, type Cell } from '../map/crystalDepths'
import { covers, stats, type Tower } from '../placement/rules'
import { ticksPerSecond as hz } from './waves'

export type VortexKind = 'wind' | 'water' | 'fire' | 'lightning'

export class RoadTile {
  water = false
  source = false
  waterBonus = 0
  heatBonus = 0
  heated = false
  iceUntil = 0
  meltUntil = 0
  steamUntil = 0
  storm = false
  chargeUntil = 0
  oilDamage = 0
  fireUntil = 0
  refillAt = 0
  steamAt = 0

  get steam() { return this.steamUntil > 0 }
  get ice() { return this.iceUntil > 0 }
  get charged() { return this.chargeUntil > 0 }
  get hasFuel() { return this.oilDamage > 0 && !this.source && !this.refillAt }
  get oil() { return this.hasFuel && !this.fire }
  get fire() { return this.hasFuel && (this.heated || this.fireUntil > 0) }

  constructor(readonly cell: Cell) {}

  evaporate(tick: number) {
    this.water = false
    this.meltUntil = 0
    this.storm = this.charged
    this.chargeUntil = 0
    this.steamUntil = tick + 2 * hz
    this.steamAt = tick + 4 * hz
  }

  advance(tick: number) {
    let changed = false
    if (this.chargeUntil && tick >= this.chargeUntil) {
      this.chargeUntil = 0
      changed = true
    }
    if (this.fireUntil && tick >= this.fireUntil) {
      this.fireUntil = 0
      changed = true
    }
    if (this.iceUntil && tick >= this.iceUntil) {
      this.iceUntil = 0
      this.water = true
      changed = true
    }
    if (this.refillAt && tick >= this.refillAt) {
      this.refillAt = 0
      this.water = this.source
      if (this.source && this.heated) this.evaporate(tick)
      changed = true
    }
    if (this.steamUntil && tick >= this.steamUntil) {
      this.steamUntil = 0
      this.storm = false
      changed = true
    }
    if ((this.meltUntil && tick >= this.meltUntil) || (this.steamAt && tick >= this.steamAt)) {
      this.evaporate(tick)
      changed = true
    }
    return changed
  }

  refresh(towers: readonly Tower[], tick: number) {
    const wasSource = this.source
    const wasHeated = this.heated
    this.source = this.heated = false
    this.waterBonus = this.heatBonus = this.oilDamage = 0
    for (const tower of towers) {
      if (tower.kind !== 'Spring' && tower.kind !== 'Brazier' && tower.kind !== 'Oil') continue
      if (!covers(tower, this.cell)) continue
      const config = stats(tower)
      if (tower.kind === 'Spring') {
        this.source = true
        this.waterBonus = Math.max(this.waterBonus, config.bonus)
      } else if (tower.kind === 'Brazier') {
        this.heated = true
        this.heatBonus = Math.max(this.heatBonus, config.bonus)
      } else this.oilDamage = Math.max(this.oilDamage, config.damage)
    }
    if (wasSource !== this.source || (!this.source && !this.oilDamage)) this.refillAt = 0
    if (!this.hasFuel) this.fireUntil = 0
    if (!this.source || !this.heated) this.steamAt = 0
    // Перестройка вдали от лужи не продлевает нагрев и не создаёт пар повторно.
    if (!this.source || this.refillAt) {
      this.water = false
      this.chargeUntil = this.iceUntil = this.meltUntil = 0
    } else if (!this.heated) {
      this.water = !this.ice
      this.meltUntil = 0
    } else if (this.ice) {
      this.iceUntil = 0
      this.water = true
      this.meltUntil = tick + hz
    } else if (!wasHeated || !wasSource) {
      this.evaporate(tick)
    }
  }
}

// Совпадение на половине шага относится к следующей клетке маршрута.
const indexAt = (distance: number) => Math.floor(distance + 0.5 + 1e-9)

export class Road {
  readonly tiles = path.map(cell => new RoadTile(cell))
  version = 0

  at(distance: number) { return this.tiles[indexAt(distance)]! }

  advance(tick: number) {
    for (const tile of this.tiles) if (tile.advance(tick)) this.version++
  }

  refresh(towers: readonly Tower[], tick: number) {
    this.version++
    for (const tile of this.tiles) tile.refresh(towers, tick)
  }

  ignite(distance: number, tick: number) {
    const tile = this.at(distance)
    if (!tile.hasFuel) return
    if (!tile.fire) this.version++
    tile.fireUntil = tick + 3 * hz
  }

  electrify(tower: Tower, tick: number) {
    for (const tile of this.tiles) {
      if ((!tile.water && !tile.steam) || !covers(tower, tile.cell)) continue
      if ((tile.water && !tile.charged) || (tile.steam && !tile.storm)) this.version++
      if (tile.water) tile.chargeUntil = tick + 2 * hz
      if (tile.steam) tile.storm = true
    }
  }

  absorb(tower: Tower, tick: number) {
    const kinds = new Set<VortexKind>()
    for (const tile of this.tiles) {
      if (!covers(tower, tile.cell)) continue
      if (tile.steam) {
        kinds.add(tile.storm ? 'lightning' : 'water')
        tile.steamUntil = 0
        tile.storm = false
        this.version++
      }
      if (!tile.water && !tile.fire) continue
      kinds.add(tile.charged ? 'lightning' : tile.water ? 'water' : 'fire')
      tile.water = false
      tile.chargeUntil = tile.fireUntil = tile.meltUntil = 0
      if (tile.source || tile.oilDamage) tile.refillAt = tick + 4 * hz
      this.version++
    }
    if (!kinds.size) kinds.add('wind')
    return kinds
  }

  freeze(distance: number, tick: number) {
    const origin = indexAt(distance)
    const freezeOne = (tile?: RoadTile) => {
      if (!tile?.water || tile.heated) return false
      tile.water = false
      tile.chargeUntil = 0
      tile.iceUntil = tick + 2 * hz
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
