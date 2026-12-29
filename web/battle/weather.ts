import type { MapCamera, Point } from '../map/camera'
import { cellSize, toWorld } from '../map/crystalDepths'
import type { Match } from './match'
import { ticksPerSecond } from './waves'

const tint = { wind: '#a4ffdf', fire: '#ff8238', water: '#48c2ff', lightning: '#d58bff' }

export function discharge(ctx: CanvasRenderingContext2D, a: Point, b: Point, phase: number, width: number) {
  const dx = b.x - a.x, dy = b.y - a.y
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  for (let i = 1; i < 9; i++) {
    const shift = Math.sin(i * 35.1 + Math.floor(phase * 0.6)) * 0.11
    ctx.lineTo(a.x + dx * i / 9 - dy * shift, a.y + dy * i / 9 + dx * shift)
  }
  ctx.lineTo(b.x, b.y)
  ctx.strokeStyle = '#a757ff'
  ctx.lineWidth = width * 2.8
  ctx.stroke()
  ctx.strokeStyle = '#fffaff'
  ctx.lineWidth = width
  ctx.stroke()
}

// Спираль проецируется по высоте. Основание отмечает настоящий радиус поражения.
export function weather(ctx: CanvasRenderingContext2D, view: MapCamera, game: Match) {
  const tick = game.visualTick
  ctx.save()
  ctx.lineJoin = 'round'
  for (const tile of game.road) {
    if (!tile.fire && !tile.storm) continue
    const location = toWorld(tile.cell)
    const p = view.project(location, 0.6)
    if (p.scale <= 0) continue
    const phase = tick + 9 * tile.cell.x + 5 * tile.cell.y
    if (tile.storm && phase % 16 < 7) {
      discharge(ctx, view.project(location, 9), p, phase, Math.max(1, p.scale * 0.3))
    }
    if (tile.fire) {
      for (let i = 0; i < 4; i++) {
        const rise = (phase / 12 + i * 0.32) % 1
        const x = p.x + p.scale * (1.7 * i - 2.55 + 0.54 * Math.sin(phase * 0.27 + i))
        const height = p.scale * (1 + 4.7 * Math.sin(Math.PI * rise))
        ctx.fillStyle = i % 2 ? '#ff721a96' : '#ffda51ab'
        ctx.beginPath()
        ctx.moveTo(x - p.scale, p.y)
        ctx.quadraticCurveTo(x + p.scale * 0.53, p.y - height * 0.35, x + p.scale * Math.cos(phase * 0.28 + i), p.y - height)
        ctx.lineTo(x + p.scale, p.y)
        ctx.fill()
      }
    }
  }
  for (const { kind, center, until, radius } of game.vortices) {
    const point = toWorld(center)
    const base = view.project(point, 0.6)
    if (base.scale <= 0) continue
    const fade = Math.min(1, (until - tick) / (ticksPerSecond * 0.45))
    const size = cellSize * radius
    ctx.strokeStyle = tint[kind]
    ctx.globalAlpha = 0.53 * fade
    ctx.lineWidth = 1.6
    ctx.beginPath()
    for (let j = 0; j <= 48; j++) {
      const angle = j * Math.PI / 24
      const pos = view.project({ x: point.x + Math.cos(angle) * size, z: point.z + Math.sin(angle) * size }, 0.6)
      ctx.lineTo(pos.x, pos.y)
    }
    ctx.stroke()
    for (let arm = 0; arm < 3; arm++) {
      const twist = tick * 0.41 + arm * 2.094 + (kind === 'lightning' ? 1 : 0)
      ctx.beginPath()
      for (let j = 0; j <= 48; j++) {
        const t = j / 48, angle = twist - 11 * t
        const r = (0.095 + 0.56 * t * t) * size
        const pos = view.project({ x: point.x + r * Math.cos(angle), z: point.z + r * Math.sin(angle) }, 1 + t * 15)
        ctx.lineTo(pos.x, pos.y)
      }
      ctx.globalAlpha = fade * (arm === 0 ? 0.83 : 0.47)
      ctx.lineWidth = Math.max(1.4, base.scale * (arm === 0 ? 0.66 : 0.38))
      ctx.stroke()
    }
    if (kind === 'lightning') discharge(ctx, view.project(point, 16), base, tick, 1.7)
  }
  ctx.restore()
}
