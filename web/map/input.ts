import type { Point } from './camera'

type Actions = {
  move: (from: Point, to: Point, factor: number) => void
  hover: (point?: Point) => boolean
  tap: (point: Point, mouse: boolean) => void
  dismiss: () => boolean
}

function gesture(points: Map<number, Point>) {
  const [a, b] = [...points.values()]
  if (!a || points.size > 2) return
  if (!b) return { center: a, span: 1 }
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    span: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)),
  }
}

export function bindInput(canvas: HTMLCanvasElement, actions: Actions, signal: AbortSignal) {
  const points = new Map<number, Point>()
  let start: Point | undefined
  let pressedAt = 0
  let blocked = false
  let eligible = false

  function local(event: MouseEvent): Point {
    const rect = canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function cancel() {
    start = undefined
    for (const id of points.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
    points.clear()
    actions.hover()
  }

  // Второй палец на панели не должен подтверждать касание на карте.
  window.addEventListener('pointerdown', event => {
    if (event.target !== canvas && points.size) blocked = true
  }, { signal })
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return
    const point = local(event)
    if (points.size === 0) {
      blocked = !event.isPrimary
      pressedAt = event.timeStamp
      // Награда во время нажатия не должна превращать запрет в покупку.
      eligible = event.pointerType !== 'mouse' || actions.hover(point)
      start = point
    } else {
      start = undefined
      if (points.size >= 2) blocked = true
    }
    canvas.setPointerCapture(event.pointerId)
    points.set(event.pointerId, point)
  }, { signal })

  canvas.addEventListener('pointermove', event => {
    if (!points.size && event.pointerType === 'mouse' && !event.buttons) {
      actions.hover(local(event))
      return
    }
    if (blocked || !points.has(event.pointerId)) return
    const before = gesture(points)
    const point = local(event)
    points.set(event.pointerId, point)
    if (start && Math.hypot(point.x - start.x, point.y - start.y) <= 8) return
    const after = gesture(points)
    if (before && after) actions.move(start ?? before.center, after.center, after.span / before.span)
    start = undefined
    if (event.pointerType === 'mouse') {
      actions.hover(document.elementFromPoint(event.clientX, event.clientY) === canvas ? point : undefined)
    }
  }, { signal })

  canvas.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') actions.hover()
  }, { signal })

  canvas.addEventListener('pointerup', event => {
    if (!points.delete(event.pointerId)) return
    const point = local(event)
    const mouse = event.pointerType === 'mouse'
    const overMap = document.elementFromPoint(event.clientX, event.clientY) === canvas
    if (!blocked && eligible && start && overMap && event.timeStamp - pressedAt < 500 &&
        Math.hypot(point.x - start.x, point.y - start.y) <= 8) actions.tap(point, mouse)
    if (mouse) actions.hover(overMap ? point : undefined)
    start = undefined
  }, { signal })

  canvas.addEventListener('wheel', event => {
    event.preventDefault()
    const point = local(event)
    const delta = event.deltaMode === 0 ? event.deltaY : event.deltaY * 16
    actions.move(point, point, Math.exp(-delta * 0.002))
    actions.hover(point)
    start = undefined
  }, { signal, passive: false })
  canvas.addEventListener('contextmenu', event => {
    if (event.button !== 2 || !actions.dismiss()) return
    event.preventDefault()
    cancel()
  }, { signal })
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]') && actions.dismiss()) cancel()
  }, { signal })
  canvas.addEventListener('pointercancel', cancel, { signal })
  canvas.addEventListener('lostpointercapture', event => {
    if (points.has(event.pointerId)) cancel()
  }, { signal })
  window.addEventListener('blur', cancel, { signal })
  return cancel
}
