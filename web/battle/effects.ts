import { discharge, weather } from './weather'
import type { MapCamera } from '../map/camera'
import { atDistance, toWorld } from '../map/crystalDepths'
import type { Enemy, Flight, Impact } from './combat'
import { catalog } from '../placement/rules'
import type { Match } from './match'
import { ticksPerSecond as hz } from './waves'

const headHeight = { Goblin: 6.7, Rider: 7.3, Ogre: 8.5, Troll: 11, Wraith: 11.6 }
const colors = {
  Thorn: '#c4f36b', Oil: '#ff9b35', Tornado: '#82efc3', Storm: '#d8a1ff', Cloud: '#e8bfff',
  GateHit: '#ff6274', Shard: '#c4f9ff', Geyser: '#51afff', Catapult: '#9cfaff', Obelisk: '#ff8238', Burn: '#ffc050', Breach: '#ff6274' }
const symbols = {
  Wet: { path: new Path2D('M0 -8 Q11 5 0 7 Q-11 5 0 -8'), color: '#4cc5ff' },
  Warm: { path: new Path2D('M0 -8 2 -4 6 -6 4 -2 8 0 4 2 6 6 2 4 0 8 -2 4 -6 6 -4 2 -8 0 -4 -2 -6 -6 -2 -4 Z'), color: '#ffce51' },
  Burning: { path: new Path2D('M-1 -8 Q1 -4 -3 0 L-5 -3 Q-9 5 0 7 Q10 5 3 -5 L3 -1 Z'), color: '#ff612e' },
}
const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

// Эффекты находятся в координатах карты. Проецируем их заново и при движении камеры на паузе.
export function createEffects(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  function dot(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  function marker(view: MapCamera, enemy: Enemy, fraction: number) {
    const position = toWorld(atDistance(enemy.renderDistance(fraction)))
    const { x, y, scale } = view.project(position, headHeight[enemy.kind])
    if (scale <= 0) return
    const width = enemy.kind === 'Troll' ? limit(9 * scale, 32, 90) : limit(5 * scale, 13, 48)
    ctx.save()
    ctx.translate(x, y - 4)
    ctx.fillStyle = '#090c27'
    ctx.fillRect(-width / 2 - 1, -3, width + 2, 6)
    ctx.fillStyle = enemy.hp <= enemy.stats.hp * 0.3 ? '#ff6251' : enemy.kind === 'Troll' ? '#da86ff' : '#85f36d'
    ctx.fillRect(-width / 2, -2, width * enemy.hp / enemy.stats.hp, 4)
    if (enemy.stunned) {
      ctx.fillStyle = '#fbe5ff'
      ctx.strokeStyle = '#6517ad'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(width / 2 + 5, -12)
      ctx.lineTo(width / 2 - 2, -2)
      ctx.lineTo(width / 2 + 3, -2)
      ctx.lineTo(width / 2, 6)
      ctx.lineTo(width / 2 + 10, -5)
      ctx.lineTo(width / 2 + 5, -5)
      ctx.closePath()
      ctx.stroke()
      ctx.fill()
    }
    if (enemy.rooted) {
      const base = view.project(position, 0.7)
      ctx.strokeStyle = colors.Thorn
      ctx.lineWidth = Math.max(1.5, scale * 0.5)
      ctx.beginPath()
      for (const side of [-1, 1]) {
        ctx.moveTo(0, base.y - y + 4)
        ctx.lineTo(side * scale * 3, base.y - y + 2 - scale)
        ctx.lineTo(side * scale * 2, base.y - y + 2 - 4 * scale)
      }
      ctx.stroke()
    }
    if (enemy.status) {
      const symbol = symbols[enemy.status]
      ctx.translate(0, -12)
      ctx.fillStyle = symbol.color
      ctx.strokeStyle = '#121430'
      ctx.lineWidth = 3
      ctx.lineJoin = 'round'
      ctx.stroke(symbol.path)
      ctx.fill(symbol.path)
      if (enemy.status === 'Burning') dot(0, 3, 2.5, '#fff48a')
    }
    ctx.restore()
  }

  function projectile(view: MapCamera, shot: Flight, game: Match) {
    const start = toWorld(shot.tower.cell)
    const end = toWorld(atDistance(shot.target.renderDistance(game.fraction)))
    const progress = (game.visualTick - shot.fired) / catalog[shot.attack].levels[shot.level - 1]!.flight
    const ice = shot.attack === 'Catapult'
    const color = colors[shot.attack]
    ctx.save()
    for (let i = 9; i >= 0; i--) {
      const t = progress - i * 0.035
      if (t < 0) continue
      const altitude = 9.5 + (headHeight[shot.target.kind] * (shot.target.stats.flying ? 0.65 : 0.45) - 9.5) * t + (ice ? 25 : 11) * t * (1 - t)
      const point = view.project({ x: start.x + (end.x - start.x) * t, z: start.z + (end.z - start.z) * t }, altitude)
      if (point.scale <= 0) continue
      const radius = limit(point.scale * 1.25, 4, 19)
      if (i) {
        ctx.globalAlpha = 0.85 - i * 0.08
        dot(point.x, point.y, radius * (1 - i * 0.09), color)
        continue
      }
      ctx.globalAlpha = 1
      ctx.translate(point.x, point.y)
      ctx.rotate(3.5 * progress)
      ctx.shadowBlur = 12
      ctx.shadowColor = color
      if (ice) {
        const r = radius
        ctx.fillStyle = '#4fbcff'
        ctx.fillRect(-r, -r, 2 * r, 2 * r)
        ctx.fillStyle = color
        ctx.fillRect(-r, -r, 1.65 * r, 1.65 * r)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(-0.74 * r, -0.74 * r, 0.9 * r, 0.32 * r)
      } else {
        dot(0, 0, radius, color)
        dot(0, 0, radius * 0.67, '#fff7ab')
      }
    }
    ctx.restore()
  }

  function impact(view: MapCamera, hit: Impact, age: number) {
    const position = toWorld(atDistance(hit.distance))
    const { x, y, scale } = view.project(position, hit.victim === 'Wraith' ? 7 : 3)
    if (scale <= 0) return
    const color = colors[hit.attack]
    const t = Math.min(1, age * 2)
    ctx.save()
    ctx.globalAlpha = 1 - t
    if (hit.attack === 'Storm' && hit.tower && age < 0.28) {
      discharge(ctx, view.project(toWorld(hit.tower.cell), 9), { x, y }, hit.tick + age * hz, limit(scale * 0.49, 1.4, 5))
    }
    if (hit.attack === 'Geyser' && hit.tower) {
      const source = view.project(toWorld(hit.tower.cell), 7)
      ctx.strokeStyle = '#62d8ff'
      ctx.lineWidth = limit(scale * 0.47, 2, 6)
      ctx.beginPath()
      ctx.moveTo(source.x, source.y)
      ctx.quadraticCurveTo((source.x + x) / 2, Math.min(source.y, y) - 5 * scale, x, y)
      ctx.stroke()
    }
    const size = limit(scale, 2, 12)
    if (hit.reward || hit.attack === 'GateHit' || hit.attack === 'Breach') {
      ctx.strokeStyle = hit.reward ? '#ffe4a0' : '#ff5337'
      ctx.lineWidth = size * (1.2 - t)
      ctx.beginPath()
      ctx.ellipse(x, y, size * (1 + 6 * t), size * (1 + 4 * t), 0, 0, 2 * Math.PI)
      ctx.stroke()
    }
    if (t < 1) {
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4
        const reach = size * (1 + t * (3 + i % 4))
        dot(x + Math.cos(a) * reach, y + Math.sin(a) * reach * 0.76 + size * (t * t - t) * 6,
          size * (i % 2 ? 0.34 : 0.51), i % 3 ? color : '#fff')
      }
    }
    ctx.restore()
  }

  function label(view: MapCamera, hit: Impact, age: number, damage: number) {
    const head = view.project(toWorld(atDistance(hit.distance)), headHeight[hit.victim])
    if (head.scale <= 0) return
    const size = limit(head.scale, 2, 12)
    ctx.save()
    ctx.globalAlpha = Math.min(1, (1 - age) * 3)
    ctx.font = '900 ' + limit(size * 2.4, 13, 23) + 'px system-ui'
    ctx.textAlign = 'center'
    ctx.strokeStyle = '#070926'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3.5
    ctx.fillStyle = hit.reward ? '#ffdf66' : colors[hit.attack]
    const text = hit.reward ? '+' + hit.reward : '−' + damage
    // Урон поднимается выше значка статуса даже при отдалённой камере.
    const top = head.y - 28 * age - (hit.reward ? 2 : 30)
    ctx.strokeText(text, head.x, top)
    ctx.fillText(text, head.x, top)
    ctx.restore()
  }

  return (view: MapCamera, game: Match) => {
    const ratio = Math.min(devicePixelRatio, 2)
    if (canvas.width !== Math.round(view.width * ratio) || canvas.height !== Math.round(view.height * ratio)) {
      canvas.width = Math.round(view.width * ratio)
      canvas.height = Math.round(view.height * ratio)
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, view.width, view.height)
    weather(ctx, view, game)
    // Двойной и тройной шевроны читаются и на общем плане.
    for (const tower of game.towers) {
      if (tower.level === 1) continue
      const { x, y, scale } = view.project(toWorld(tower.cell))
      if (scale <= 0) continue
      const unit = limit(scale * 0.72, 2.4, 5)
      ctx.save()
      ctx.translate(x, y + 1.5 * scale)
      ctx.lineJoin = 'round'
      ctx.beginPath()
      for (let i = 0; i < tower.level; i++) {
        const dx = (i - (tower.level - 1) / 2) * 2.15 * unit
        ctx.moveTo(dx - unit, unit * 0.75)
        ctx.lineTo(dx, -unit * 0.5)
        ctx.lineTo(dx + unit, unit * 0.75)
      }
      ctx.lineWidth = unit * 1.4
      ctx.strokeStyle = '#090d29'
      ctx.stroke()
      ctx.lineWidth = unit * 0.72
      ctx.strokeStyle = tower.level === 2 ? '#7afffb' : '#ffd561'
      ctx.stroke()
      ctx.restore()
    }
    if (game.phase !== 'wave') return
    for (const enemy of game.enemies) marker(view, enemy, game.fraction)
    for (const shot of game.flights) projectile(view, shot, game)
    // Вспышки рисуем для каждого удара, а число одно на цель за последнюю секунду.
    const labels = new Map<number, { hit: Impact; damage: number }>()
    for (const hit of game.impacts) {
      impact(view, hit, (game.visualTick - hit.tick) / hz)
      const previous = labels.get(hit.targetId)
      const gate = hit.attack === 'GateHit' || hit.attack === 'Breach'
      labels.set(hit.targetId, { hit, damage: hit.damage + (gate ? 0 : previous?.damage ?? 0) })
    }
    for (const { hit, damage } of labels.values()) label(view, hit, (game.visualTick - hit.tick) / hz, damage)
  }
}
