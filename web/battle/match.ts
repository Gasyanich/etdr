import { path, tile, type Cell } from '../map/crystalDepths'
import { catalog, nextLevel, stats, type Level, type Tower } from '../placement/rules'
import { Combat, Enemy } from './combat'
import { bossInterval, breakTicks, ticksPerSecond as hz, waveReward, waves } from './waves'

export class Match {
  private placed: Tower[] = []
  private balance = 300
  private remainder = 0
  private combat = new Combat()
  private spawned = 0
  private lastId = 0
  private waveStart = 0
  phase: 'preparation' | 'wave' | 'break' | 'victory' | 'defeat' = 'preparation'
  wave = 1
  remaining = 0
  waveKills = 0
  waveBreaches = 0
  gateHits = 0
  reward = 0
  paused = false
  speed: 1 | 2 = 1
  tick = 0
  gateHp = 100
  kills = 0
  breaches = 0
  enemies: Enemy[] = []

  get coins() { return this.balance }
  get towers(): readonly Tower[] { return this.placed }
  get road() { return this.combat.road.tiles }
  get roadVersion() { return this.combat.road.version }
  get flights() { return [...this.combat.flights.values()].flat() }
  get impacts() { return this.combat.impacts }
  get vortices() { return this.combat.vortices }
  get visualTick() { return this.tick + this.remainder }
  get fraction() { return this.remainder }
  get running() { return (this.phase === 'wave' || this.phase === 'break') && !this.paused }
  get finished() { return this.phase === 'victory' || this.phase === 'defeat' }
  get schedule() { return waves[this.wave - 1]! }
  get boss() { return this.enemies.find(enemy => enemy.kind === 'Troll') }

  at(cell: Cell) {
    return this.placed.find(t => t.cell.x === cell.x && t.cell.y === cell.y)
  }

  reason({ kind, cell, level }: Tower) {
    if (this.finished) return 'Матч завершён'
    if (level !== 1) return 'Начальный уровень — I'
    switch (tile(cell)) {
      case '.': break
      case '=': return 'На мосту строить нельзя'
      case 'S': case '#': case 'B': return 'На дороге строить нельзя'
      case '~': return 'Здесь разлом'
      case '^': return 'Здесь скалы'
      default: return 'За пределами карты'
    }
    if (this.at(cell)) return 'Место занято'
    if (this.balance < catalog[kind].levels[0].price) return 'Не хватает монет'
    return undefined
  }

  build(tower: Tower) {
    if (this.reason(tower)) return false
    this.placed.push(tower)
    this.balance -= stats(tower).price
    this.combat.road.refresh(this.placed, this.tick)
    return true
  }

  upgrade(tower: Tower, expected: Level) {
    if (this.finished || !this.placed.includes(tower) || expected !== tower.level) return false
    const next = nextLevel(tower)
    if (!next || next.price > this.balance) return false
    this.balance -= next.price
    tower.level = tower.level === 1 ? 2 : 3
    this.combat.road.refresh(this.placed, this.tick)
    return true
  }

  refund(tower: Tower) {
    const invested = catalog[tower.kind].levels.slice(0, tower.level).reduce((sum, item) => sum + item.price, 0)
    return Math.floor(invested * (this.phase === 'preparation' ? 1 : 0.75))
  }

  sell(tower: Tower, agreed = this.refund(tower)) {
    const index = this.placed.indexOf(tower)
    if (index < 0 || this.finished || agreed !== this.refund(tower)) return false
    this.placed.splice(index, 1)
    this.balance += agreed
    this.combat.remove(tower)
    this.combat.road.refresh(this.placed, this.tick)
    return true
  }

  start() {
    if (this.phase !== 'preparation' || this.paused) return false
    this.beginWave(1)
    return true
  }

  restart() {
    if (!this.finished) return false
    Object.assign(this, new Match())
    return true
  }

  advance(seconds: number) {
    if (!this.running || seconds <= 0 || !Number.isFinite(seconds)) return
    const elapsed = this.remainder + seconds * this.speed * hz
    const steps = Math.floor(elapsed + 1e-9)
    this.remainder = Math.max(0, elapsed - steps)
    for (let i = 0; i < steps && this.running; i++) this.step()
  }

  private beginWave(number: number) {
    this.phase = 'wave'
    this.wave = number
    this.waveStart = this.tick
    this.waveKills = this.waveBreaches = this.spawned = 0
    this.spawnDue()
  }

  private spawnDue() {
    const elapsed = this.tick - this.waveStart
    while (this.spawned < this.schedule.length && this.schedule[this.spawned]!.tick <= elapsed) {
      this.enemies.push(new Enemy(++this.lastId, this.schedule[this.spawned++]!.kind, this.wave))
    }
  }

  private earn(coins: number) {
    this.balance += coins
    this.reward += coins
  }

  private move() {
    const finish = path.length - 1
    for (const enemy of this.enemies) {
      enemy.move(this.combat.road.at(enemy.distance))
      if (enemy.distance < finish) continue
      const boss = enemy.kind === 'Troll'
      if (boss) {
        enemy.nextHit ??= this.tick + bossInterval
        if (this.tick < enemy.nextHit) continue
        enemy.lastHit = this.tick
        enemy.nextHit += bossInterval
        this.gateHits++
      } else {
        this.waveBreaches++
        this.breaches++
      }
      const damage = enemy.stats.gateDamage
      this.gateHp = Math.max(0, this.gateHp - damage)
      this.impacts.push({ tick: this.tick, distance: finish, attack: boss ? 'GateHit' : 'Breach',
        damage, victim: enemy.kind, targetId: enemy.id, reward: 0 })
      if (!this.gateHp) {
        this.phase = 'defeat'
        break
      }
    }
    this.enemies = this.enemies.filter(enemy => enemy.kind === 'Troll' || enemy.distance < finish)
  }

  private step() {
    this.tick++
    this.combat.step(this.tick, this.placed, this.enemies)
    if (this.phase === 'break') {
      if (--this.remaining === 0) this.beginWave(this.wave + 1)
      return
    }
    // Сначала засчитываем всех погибших. Смертельный удар на шаге прорыва спасает ворота.
    this.enemies = this.enemies.filter(enemy => {
      if (enemy.hp > 0) return true
      this.earn(enemy.stats.reward)
      this.kills++
      this.waveKills++
      return false
    })
    this.move()
    if (this.finished) {
      this.combat.flights.clear()
      return
    }
    this.combat.prune(this.enemies)
    this.spawnDue()
    if (this.spawned === this.schedule.length && !this.enemies.length) {
      this.earn(waveReward)
      if (this.wave === waves.length) this.phase = 'victory'
      else {
        this.phase = 'break'
        this.remaining = breakTicks
      }
    }
  }
}
