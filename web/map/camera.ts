import { cellSize, height, toWorld, width, type Ground } from './crystalDepths'

export type Point = Readonly<{ x: number; y: number }>
export const pitch = 40 * Math.PI / 180
const sin = Math.sin(pitch)
const cos = Math.cos(pitch)
const edge = toWorld({ x: width, y: height })
const clamp = (x: number, limit: number) => Math.max(-limit, Math.min(x, limit))

// Размеры и жесты в CSS-пикселях. Координаты камеры не зависят от плотности экрана.
export class MapCamera {
  focus: Ground = { x: 0, z: 0 }
  zoom = 1
  readonly focal: number
  readonly overview: number
  readonly maxZoom: number

  constructor(readonly width: number, readonly height: number, inset = 0) {
    this.focal = Math.max(0.98 * width, 1.4 * height)
    const side = Math.max(1, width / 2 - Math.max(width * 0.03, inset))
    // Учитываем перспективу у ближнего края, высоту порталов и место под кнопками.
    const fit = (x: number, y: number, z: number) =>
      z * cos + y * sin + this.focal * Math.max(
        x / side, Math.abs(z * sin - y * cos) / (height * 0.34))
    this.overview = Math.max(
      fit(edge.x + cellSize / 2, 0, edge.z - 2.5 * cellSize),
      fit(edge.x + 32, 27, 16),
      fit(edge.x + 32, 22, -32),
    )
    const nearest = Math.max(45, 28 * this.focal / height, 7 * cellSize * this.focal / width)
    this.maxZoom = Math.max(1, this.overview / nearest)
  }

  get distance() { return this.overview / this.zoom }
  get fov() { return 2 * Math.atan(this.height / (2 * this.focal)) }
  get center() { return { x: this.width / 2, y: this.height / 2 } }

  project(point: Ground, altitude = 0) {
    const dz = point.z - this.focus.z
    const scale = this.focal / (this.distance - dz * cos - altitude * sin)
    return {
      x: this.width / 2 + (point.x - this.focus.x) * scale,
      y: this.height / 2 + (dz * sin - altitude * cos) * scale,
      scale,
    }
  }

  keepVisible(point: Ground, top: number, bottom: number) {
    // У верхней панели оставляем место под силуэт, у нижней — под основание.
    const near = Math.max(0, this.ground({ x: 0, y: bottom }).z - this.focus.z - cellSize * 0.6)
    const far = Math.min(0, this.ground({ x: 0, y: top }).z - this.focus.z + cellSize * 2)
    const dz = Math.min(near, Math.max(far, point.z - this.focus.z))
    const halfWidth = Math.max(0, (this.width / 2 - 12) * (this.distance - dz * cos) / this.focal - cellSize)
    this.focus = {
      x: point.x - clamp(point.x - this.focus.x, halfWidth),
      z: point.z - dz,
    }
  }

  // Пересечение луча с плоскостью Y = 0 при фиксированном наклоне.
  ground(point: Point): Ground {
    const dy = point.y - this.height / 2
    const ratio = this.distance / (this.focal * sin + dy * cos)
    return {
      x: this.focus.x + (point.x - this.width / 2) * ratio * sin,
      z: this.focus.z + dy * ratio,
    }
  }

  move(from: Point, to: Point, factor = 1) {
    const anchor = this.ground(from)
    this.zoom = Math.max(1, Math.min(this.zoom * factor, this.maxZoom))
    if (factor < 1 && this.zoom === 1) {
      this.reset()
      return
    }
    const after = this.ground(to)
    this.focus = {
      x: clamp(this.focus.x + anchor.x - after.x, edge.x),
      z: clamp(this.focus.z + anchor.z - after.z, edge.z),
    }
  }

  reset() {
    this.zoom = 1
    this.focus = { x: 0, z: 0 }
  }
}
