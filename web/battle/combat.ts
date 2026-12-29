import { atDistance, path } from '../map/crystalDepths'
import { catalog, covers, inRadius, stats, type Level, type Tower } from '../placement/rules'
import { Road, type RoadTile } from './road'
import { enemies as roster, ticksPerSecond as hz, type EnemyKind } from './waves'

type Weapon = 'Geyser' | 'Catapult' | 'Obelisk'
type Status = 'Wet' | 'Warm' | 'Burning'
export type Flight = { tower: Tower; target: Enemy; fired: number; attack: Weapon; level: Level }
export type Impact = {
  tick: number
  distance: number
  attack: Weapon | 'Shard' | 'Burn' | 'Breach' | 'GateHit'
  damage: number
  reward: number
  victim: EnemyKind
  tower?: Tower
}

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

  constructor(readonly id: number, readonly kind: EnemyKind = 'Goblin') {
    this.stats = roster[kind]
    this.hp = this.stats.hp
  }

  move(slowed: boolean) {
    this.previous = this.distance
    this.distance += this.stats.speed * (slowed ? 0.6 : 1) / hz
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
    if (tick >= this.until && this.status !== 'Burning') this.status = undefined
    this.waterBonus = tile.water ? tile.waterBonus : undefined
    const heated = tile.heated && !tile.water
    if (tile.water) this.wet(tick)
    else if (heated && !this.wasHeated) this.heat(tick, false, tile.heatBonus)
    this.wasHeated = heated
  }

  hit(attack: Weapon | 'Shard', tick: number, level: Level = 1) {
    const shot = catalog[attack === 'Shard' ? 'Catapult' : attack].levels[level - 1]!
    const warm = attack === 'Obelisk' ? 5 : attack === 'Geyser' ? 0.5 : 1
    const multiplier = this.status === 'Wet' ? shot.wet : this.status === 'Warm' ? warm : 1
    const damage = Math.min(this.hp, attack === 'Shard' ? shot.splash : Math.round(shot.damage * multiplier))
    this.hp -= damage
    if (this.hp > 0) {
      if (attack === 'Geyser') this.wet(tick)
      if (attack === 'Obelisk') this.heat(tick, true)
    }
    return damage
  }

  burn(tick: number) {
    if (this.status !== 'Burning' || this.hp <= 0) return 0
    const damage = tick >= this.nextBurn ? 1 : 0
    if (damage) {
      this.hp -= damage
      this.nextBurn += hz
    }
    if (tick >= this.until) {
      this.status = undefined
      this.nextBurn = 0
    }
    return damage
  }
}

export class Combat {
  readonly road = new Road()
  readonly flights = new Map<Tower, Flight[]>()
  impacts: Impact[] = []
  private lastShot = new Map<Tower, number>()

  remove(tower: Tower) {
    this.lastShot.delete(tower)
    this.flights.delete(tower)
  }

  prune(enemies: readonly Enemy[]) {
    for (const [tower, shots] of this.flights) {
      const live = shots.filter(shot => enemies.includes(shot.target))
      if (live.length) this.flights.set(tower, live)
      else this.flights.delete(tower)
    }
  }

  private land({ attack, target, tower, level }: Flight, tick: number, enemies: readonly Enemy[]) {
    if (target.hp <= 0) return
    const hit = (enemy: Enemy, type: Weapon | 'Shard') => {
      const damage = enemy.hit(type, tick, level)
      this.impacts.push({ tick, distance: enemy.distance, attack: type, damage, tower,
        victim: enemy.kind, reward: enemy.hp ? 0 : enemy.stats.reward })
    }
    hit(target, attack)
    if (attack !== 'Catapult') return
    // Заморозка происходит и при смертельном попадании, до движения остальных.
    this.road.freeze(target.distance, tick)
    const radius = catalog.Catapult.levels[level - 1]!.splashRadius
    if (!radius) return
    const center = atDistance(target.distance)
    for (const enemy of enemies) {
      if (enemy !== target && enemy.hp > 0 && inRadius(center, atDistance(enemy.distance), radius)) hit(enemy, 'Shard')
    }
  }

  step(tick: number, towers: readonly Tower[], enemies: readonly Enemy[]) {
    this.impacts = this.impacts.filter(hit => tick - hit.tick < hz)
    this.road.advance(tick)
    for (const enemy of enemies) enemy.contact(this.road.at(enemy.distance), tick)

    // Мгновенный импульс и прилетевшие снаряды разрешаются в порядке постройки.
    for (const tower of towers) {
      const attack = tower.kind
      if (attack === 'Spring' || attack === 'Brazier') continue
      const config = stats(tower)
      const shots = this.flights.get(tower)
      // Обе цели залпа получают свои снаряды одновременно, до следующей перезарядки.
      if (shots) {
        const first = shots[0]!
        if (tick < first.fired + catalog[attack].levels[first.level - 1]!.flight) continue
        this.flights.delete(tower)
        for (const shot of shots) this.land(shot, tick, enemies)
      }
      if (tick - (this.lastShot.get(tower) ?? -Infinity) < config.interval) continue
      const targets = enemies.filter(enemy => enemy.hp > 0 && covers(tower, atDistance(enemy.distance)))
      if (!targets.length) continue
      this.lastShot.set(tower, tick)
      const fire = (target: Enemy): Flight => ({ attack, tower, target, fired: tick, level: tower.level })
      if (attack === 'Geyser') {
        for (const target of targets) this.land(fire(target), tick, enemies)
      } else {
        targets.sort((a, b) => b.distance - a.distance || a.id - b.id)
        this.flights.set(tower, targets.slice(0, config.targets).map(fire))
      }
    }
    for (const enemy of enemies) {
      const damage = enemy.burn(tick)
      if (damage) this.impacts.push({ tick, distance: enemy.distance, damage, attack: 'Burn',
        victim: enemy.kind, reward: enemy.hp ? 0 : enemy.stats.reward })
    }
  }
}
