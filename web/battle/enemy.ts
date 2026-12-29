import { path } from '../map/crystalDepths'
import { catalog, type Level } from '../placement/rules'
import type { RoadTile, VortexKind } from './road'
import { enemyStats, ticksPerSecond as hz, type EnemyKind, type Element } from './waves'

const elements = {
  Geyser: 'water', Catapult: 'ice', Shard: 'ice', Obelisk: 'fire', Storm: 'lightning', Thorn: 'earth',
} as const satisfies Record<string, Element>
export type Strike = keyof typeof elements
type Status = 'Wet' | 'Warm' | 'Burning'
const finish = path.length - 1

export class Enemy {
  distance = 0
  private previous = 0
  readonly stats
  hp: number
  status?: Status
  nextHit?: number
  lastHit?: number
  private until = 0
  private nextBurn = 0
  private waterBonus?: number
  private wasHeated = false
  private tick = 0
  private lastShock = -Infinity
  private nextRoot = 0
  private rootUntil = 0
  private nextCloud = 0
  private nextOil = 0
  private inWind = false

  constructor(readonly id: number, readonly kind: EnemyKind = 'Goblin', wave = 1) {
    this.stats = enemyStats(kind, wave)
    this.hp = this.stats.hp
  }

  get stunned() { return this.tick - this.lastShock < 0.3 * hz }
  get rooted() { return this.tick < this.rootUntil }

  move(tile: RoadTile) {
    this.previous = this.distance
    if (this.stunned || this.rooted) return
    const ground = !this.stats.flying
    const slowed = this.inWind || (ground && tile.oil)
    const factor = ground && tile.ice ? 0.6 : slowed ? 0.7 : 1
    this.distance += this.stats.speed * factor / hz
    if (this.distance >= finish - 1e-9) this.distance = finish
  }

  renderDistance(fraction: number) {
    return this.previous + (this.distance - this.previous) * fraction
  }

  private wet(tick: number) {
    this.status = 'Wet'
    // Первый шаг вне воды — начало трёх секунд остаточной влажности.
    this.until = tick + 3 * hz + (this.waterBonus === undefined ? 0 : 1 + this.waterBonus)
    this.nextBurn = 0
  }

  private heat(tick: number, ignite: boolean, bonus = 0) {
    this.until = tick + 3 * hz
    if (this.status === 'Wet' || (!this.status && !ignite)) {
      this.status = 'Warm'
      this.until += bonus
    } else {
      this.status = 'Burning'
      this.nextBurn ||= tick + hz
    }
  }

  contact(tile: RoadTile, tick: number) {
    this.tick = tick
    this.inWind = false
    if (tick >= this.until && this.status !== 'Burning') this.status = undefined
    if (this.stats.flying) return
    this.waterBonus = tile.water ? tile.waterBonus : undefined
    const heated = tile.heated && !tile.water
    if (tile.water) this.wet(tick)
    else if (heated && !this.wasHeated) this.heat(tick, false, tile.heatBonus)
    this.wasHeated = heated
  }

  private damage(amount: number, element: Element) {
    const multiplier = 1 - (this.stats.resist[element] ?? 0)
    const damage = Math.min(this.hp, Math.max(0, Math.round(amount * multiplier)))
    this.hp -= damage
    return damage
  }

  hit(attack: Strike, tick: number, level: Level = 1) {
    const shot = catalog[attack === 'Shard' ? 'Catapult' : attack].levels[level - 1]!
    const warm = attack === 'Obelisk' ? 5 : attack === 'Geyser' ? 0.5 : 1
    const multiplier = this.status === 'Wet' ? shot.wet : this.status === 'Warm' ? warm : 1
    const damage = this.damage(attack === 'Shard' ? shot.splash : shot.damage * multiplier, elements[attack])
    if (this.hp > 0) {
      if (attack === 'Geyser') this.wet(tick)
      if (attack === 'Obelisk') this.heat(tick, true)
      if (attack === 'Thorn' && tick >= this.nextRoot) {
        this.rootUntil = tick + shot.bonus
        this.nextRoot = tick + hz
      }
    }
    return damage
  }

  private shock() {
    if (this.tick - this.lastShock >= hz) this.lastShock = this.tick
  }

  cloud(tile: RoadTile) {
    if (tile.storm || (!this.stats.flying && tile.charged)) this.shock()
    if (!tile.storm || this.tick < this.nextCloud) return 0
    this.nextCloud = this.tick + hz
    return this.damage(8, 'lightning')
  }

  oil(tile: RoadTile) {
    if (!tile.fire || this.stats.flying || this.tick < this.nextOil) return 0
    this.nextOil = this.tick + hz
    return this.damage(tile.oilDamage, 'fire')
  }

  vortex(kind: VortexKind, amount: number) {
    this.inWind = true
    if (!amount) return 0
    if (kind === 'water') this.wet(this.tick)
    if (kind === 'fire') this.heat(this.tick, true)
    if (kind === 'lightning') this.shock()
    return this.damage(amount, kind)
  }

  burn(tick: number) {
    if (this.status !== 'Burning' || this.hp <= 0) return 0
    let damage = 0
    if (tick >= this.nextBurn) {
      damage = this.damage(1, 'fire')
      this.nextBurn += hz
    }
    if (tick >= this.until) {
      this.status = undefined
      this.nextBurn = 0
    }
    return damage
  }
}
