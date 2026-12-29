import { atDistance, type Cell } from '../map/crystalDepths'
import { catalog, covers, inRadius, stats, type Level, type Tower } from '../placement/rules'
import { Enemy, type Strike } from './enemy'
import { Road, type VortexKind } from './road'
import { ticksPerSecond as hz, type EnemyKind } from './waves'

export { Enemy }

type Weapon = 'Catapult' | 'Obelisk'
export type Flight = { tower: Tower; target: Enemy; fired: number; attack: Weapon; level: Level }
export type Impact = {
  tick: number
  distance: number
  attack: Strike | 'Tornado' | 'Oil' | 'Cloud' | 'Burn' | 'Breach' | 'GateHit'
  damage: number
  reward: number
  victim: EnemyKind
  targetId: number
  tower?: Tower
}
type Vortex = {
  tower: Tower
  kind: VortexKind
  center: Cell
  radius: number
  damage: number
  until: number
}

export class Combat {
  readonly road = new Road()
  readonly flights = new Map<Tower, Flight[]>()
  impacts: Impact[] = []
  vortices: Vortex[] = []
  private lastShot = new Map<Tower, number>()

  remove(tower: Tower) {
    this.lastShot.delete(tower)
    this.flights.delete(tower)
    this.vortices = this.vortices.filter(v => v.tower !== tower)
  }

  prune(enemies: readonly Enemy[]) {
    for (const [tower, shots] of this.flights) {
      const live = shots.filter(shot => enemies.includes(shot.target))
      if (live.length) this.flights.set(tower, live)
      else this.flights.delete(tower)
    }
  }

  private record(tick: number, enemy: Enemy, attack: Impact['attack'], damage: number, tower?: Tower) {
    if (!damage) return
    this.impacts.push({ tick, distance: enemy.distance, attack, damage, tower,
      victim: enemy.kind, targetId: enemy.id, reward: enemy.hp ? 0 : enemy.stats.reward })
  }

  private land({ attack, target, tower, level }: Flight, tick: number, enemies: readonly Enemy[]) {
    if (target.hp <= 0) return
    this.record(tick, target, attack, target.hit(attack, tick, level), tower)
    if (attack === 'Obelisk') {
      if (!target.stats.flying) this.road.ignite(target.distance, tick)
      return
    }
    // Заморозка происходит и при смертельном попадании, до движения остальных.
    if (!target.stats.flying) this.road.freeze(target.distance, tick)
    const radius = catalog.Catapult.levels[level - 1]!.splashRadius
    if (!radius) return
    const center = atDistance(target.distance)
    for (const enemy of enemies) {
      if (enemy !== target && enemy.hp > 0 && inRadius(center, atDistance(enemy.distance), radius)) {
        this.record(tick, enemy, 'Shard', enemy.hit('Shard', tick, level), tower)
      }
    }
  }

  private fire(tower: Tower, tick: number, enemies: readonly Enemy[]) {
    const attack = tower.kind
    if (attack === 'Spring' || attack === 'Brazier' || attack === 'Oil') return
    const config = stats(tower)
    const shots = this.flights.get(tower)
    if (shots) {
      const first = shots[0]!
      if (tick < first.fired + catalog[first.attack].levels[first.level - 1]!.flight) return
      this.flights.delete(tower)
      for (const shot of shots) this.land(shot, tick, enemies)
    }
    if (tick - (this.lastShot.get(tower) ?? -Infinity) < config.interval) return
    const targets = enemies.filter(enemy => enemy.hp > 0 &&
      (attack !== 'Thorn' || !enemy.stats.flying) && covers(tower, atDistance(enemy.distance)))
    if (!targets.length) return
    this.lastShot.set(tower, tick)
    if (attack === 'Geyser' || attack === 'Thorn') {
      for (const target of targets) this.record(tick, target, attack, target.hit(attack, tick, tower.level), tower)
      return
    }
    targets.sort((a, b) => b.distance - a.distance || a.id - b.id)
    if (attack === 'Tornado') {
      const center = atDistance(targets[0]!.distance)
      for (const kind of this.road.absorb(tower, tick)) {
        this.vortices.push({ tower, center, kind, radius: config.splashRadius, damage: config.damage, until: tick + 4 * hz })
      }
      return
    }
    const selected = targets.slice(0, config.targets)
    if (attack === 'Storm') {
      this.road.electrify(tower, tick)
      for (const target of selected) this.record(tick, target, attack, target.hit(attack, tick, tower.level), tower)
    } else {
      this.flights.set(tower, selected.map(target => ({ attack, tower, target, fired: tick, level: tower.level })))
    }
  }

  private wind(tick: number, enemies: readonly Enemy[]) {
    if (!this.vortices.length) return
    this.vortices = this.vortices.filter(v => tick < v.until)
    // Все пары проверяем по одному снимку, чтобы результат не зависел от порядка гашения.
    this.vortices = this.vortices.filter(v => {
      if (v.kind !== 'water' && v.kind !== 'fire') return true
      const opposite = v.kind === 'water' ? 'fire' : 'water'
      return !this.vortices.some(w => w.kind === opposite && inRadius(v.center, w.center, v.radius + w.radius))
    })
    for (const v of this.vortices) {
      const amount = (v.until - tick) % hz === 0 ? v.damage : 0
      for (const enemy of enemies) {
        if (enemy.hp > 0 && inRadius(v.center, atDistance(enemy.distance), v.radius)) {
          this.record(tick, enemy, 'Tornado', enemy.vortex(v.kind, amount), v.tower)
        }
      }
    }
  }

  step(tick: number, towers: readonly Tower[], enemies: readonly Enemy[]) {
    this.impacts = this.impacts.filter(hit => tick - hit.tick < hz)
    this.road.advance(tick)
    for (const enemy of enemies) enemy.contact(this.road.at(enemy.distance), tick)

    // Мгновенный импульс и прилетевшие снаряды разрешаются в порядке постройки.
    for (const tower of towers) this.fire(tower, tick, enemies)
    this.wind(tick, enemies)
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue
      const tile = this.road.at(enemy.distance)
      this.record(tick, enemy, 'Cloud', enemy.cloud(tile))
      this.record(tick, enemy, 'Oil', enemy.oil(tile))
      this.record(tick, enemy, 'Burn', enemy.burn(tick))
    }
  }
}
