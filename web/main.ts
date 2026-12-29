import './style.css'
import './battle/clouds.css'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { Scene } from '@babylonjs/core/scene'
import { MapCamera, pitch } from './map/camera'
import { cellSize, fromWorld, toWorld, type Cell, type Ground } from './map/crystalDepths'
import { bindInput } from './map/input'
import { createTerrain } from './map/terrain'
import { loadTowers } from './placement/models'
import { mountPanel, type Selection } from './placement/panel'
import { Match } from './battle/match'
import { createActors } from './battle/actors'
import { createEffects } from './battle/effects'
import { mountAudio } from './battle/audio'
import { mountHud } from './battle/hud'

const status = document.querySelector('p')!
const events = new AbortController()
const { signal } = events

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#map')!
  const zoomIn = document.querySelector<HTMLButtonElement>('#in')!
  const zoomOut = document.querySelector<HTMLButtonElement>('#out')!
  const zoom = document.querySelector('#zoom')!
  const tools = document.querySelector('.tools')!
  const bossBar = document.querySelector<HTMLElement>('#boss')!
  const footer = document.querySelector('footer')!
  const steam = document.querySelector<HTMLElement>('#steam')!
  const clouds = new Map<Cell, HTMLElement>()
  const dialog = document.querySelector<HTMLDialogElement>('#viewer')!
  const game = new Match()
  const effects = createEffects(document.querySelector<HTMLCanvasElement>('#effects')!)
  const engine = new Engine(canvas, true)
  signal.addEventListener('abort', () => engine.dispose())
  const scene = new Scene(engine)
  // У карты свой обработчик указателей, встроенный picking здесь не нужен.
  scene.detachControl()
  scene.useRightHandedSystem = true
  const models = await loadTowers(scene, canvas)
  if (signal.aborted) return
  scene.clearColor = new Color4(0.025, 0.032, 0.044, 1)
  const camera = new FreeCamera('map', Vector3.Zero(), scene)
  scene.activeCamera = camera
  const terrain = await createTerrain(scene, signal)
  const actors = createActors(scene)
  await scene.whenReadyAsync()
  if (signal.aborted) return

  const audio = mountAudio(game, dialog, signal)
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let ambientTimer = 0
  let ambientTime = 0
  let lastFrame: number | undefined
  let view: MapCamera
  let anchor: Ground | undefined
  let selection: Selection
  let roadVersion = -1
  let frame = 0
  let previous: number | undefined
  const visible = () => !dialog.open && !document.hidden
  const playing = () => game.running && visible()
  const ambient = () => visible() && !game.paused && !game.finished && !reduceMotion.matches

  function draw(now: number) {
    if (playing()) {
      const { coins, tick } = game
      if (previous !== undefined) game.advance((now - previous) / 1000)
      previous = now
      if (coins !== game.coins) panel.refresh()
      if (tick !== game.tick) renderHud()
    }
    if (game.roadVersion !== roadVersion) updateGround()
    if (anchor) {
      const top = bossBar.hidden ? tools : bossBar
      view.keepVisible(anchor, top.getBoundingClientRect().bottom + 4, footer.getBoundingClientRect().top - 4)
    }
    const { focus, distance } = view
    camera.position.set(focus.x, distance * Math.sin(pitch), focus.z + distance * Math.cos(pitch))
    camera.setTarget(new Vector3(focus.x, 0, focus.z))
    camera.fov = view.fov
    terrain.material.setVector3('eye', camera.position)
    actors(game.enemies, game.fraction, game.visualTick)
    if (ambient()) {
      if (lastFrame !== undefined) ambientTime += Math.max(0, now - lastFrame) / 1000
      lastFrame = now
    } else lastFrame = undefined
    terrain.animate(ambientTime)
    audio.update()
    scene.render()
    effects(view, game)
    for (const [cell, cloud] of clouds) {
      const { x, y, scale } = view.project(toWorld(cell))
      cloud.hidden = scale <= 0 || y > view.height + 2 * cellSize * scale
      cloud.style.left = x + 'px'
      cloud.style.top = y + 'px'
      cloud.style.width = scale * cellSize * 1.6 + 'px'
    }
    const zoomLabel = Number(view.zoom.toFixed(1)) + '×'
    if (zoom.textContent !== zoomLabel) zoom.textContent = zoomLabel
    const overview = view.zoom === 1 && view.focus.x === 0 && view.focus.z === 0
    if (zoomOut.disabled !== overview) zoomOut.disabled = overview
    if (zoomIn.disabled !== (view.zoom === view.maxZoom)) zoomIn.disabled = view.zoom === view.maxZoom
    frame = 0
    if (playing()) invalidate()
    // Ограничиваем частоту кадров, пока на карте движется только окружение.
    else if (ambient()) ambientTimer = window.setTimeout(invalidate, 1000 / 30)
  }
  function invalidate() {
    clearTimeout(ambientTimer)
    if (view && !frame && !signal.aborted) frame = requestAnimationFrame(draw)
  }
  function updateGround() {
    roadVersion = game.roadVersion
    terrain.update(game.road, game.towers, selection.cell, selection.tower, selection.invalid)
    for (const [cell, cloud] of clouds) {
      if (!game.road.some(field => field.cell === cell && field.steam)) {
        cloud.remove()
        clouds.delete(cell)
      }
    }
    for (const { cell, steam: active, storm } of game.road) {
      if (!active) continue
      let cloud = clouds.get(cell)
      if (!cloud) {
        cloud = document.createElement('i')
        cloud.style.animationDelay = -clouds.size * 0.47 + 's'
        clouds.set(cell, cloud)
        steam.append(cloud)
      }
      cloud.classList.toggle('storm', storm)
    }
  }
  const panel = mountPanel(game, models.icons, state => {
    selection = state
    anchor = state.tower && !state.following ? toWorld(state.tower.cell) : undefined
    updateGround()
    models.update(game.towers, state.ghost)
    invalidate()
    if (!scene.isReady()) scene.executeWhenReady(invalidate)
  }, signal)
  function syncClock() {
    audio.sync()
    lastFrame = undefined
    previous = playing() ? performance.now() : undefined
    steam.style.setProperty('--steam-motion', game.paused ? 'paused' : 'running')
    invalidate()
  }
  const renderHud = mountHud(game, reset => {
    if (reset) {
      cancelGesture()
      view.reset()
      panel.reset()
    } else panel.refresh()
    renderHud()
    syncClock()
  }, signal)
  const cancelGesture = bindInput(canvas, {
    move(from, to, factor) {
      view.move(from, to, factor)
      invalidate()
    },
    hover(point) { return panel.hover(point && fromWorld(view.ground(point))) },
    tap(point, mouse) { panel.select(fromWorld(view.ground(point)), mouse) },
    dismiss: panel.dismiss,
  }, signal)
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    cancelGesture()
    engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio, 2))
    engine.resize()
    const header = document.querySelector('.hud')!.getBoundingClientRect()
    const inset = Math.max(header.left, canvas.clientWidth - tools.getBoundingClientRect().right)
    view = new MapCamera(canvas.clientWidth, canvas.clientHeight, inset)
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  scene.onAfterRenderObservable.addOnce(() => { status.hidden = true })
  engine.onContextRestoredObservable.add(invalidate)
  reduceMotion.addEventListener('change', syncClock, { signal })
  window.addEventListener('pageshow', syncClock, { signal })
  document.addEventListener('visibilitychange', syncClock, { signal })

  function changeZoom(factor: number) {
    view.move(view.center, view.center, factor)
    invalidate()
  }
  zoomIn.addEventListener('click', () => changeZoom(1.5), { signal })
  zoomOut.addEventListener('click', () => changeZoom(1 / 1.5), { signal })
  document.querySelector('#reset')!.addEventListener('click', () => {
    view.reset()
    invalidate()
  }, { signal })
  const gallery = document.querySelector<HTMLAnchorElement>('#gallery')!
  gallery.addEventListener('click', event => {
    event.preventDefault()
    cancelGesture()
    const viewer = document.createElement('iframe')
    viewer.title = 'Просмотр башен'
    viewer.src = gallery.href
    viewer.addEventListener('load', () => {
      viewer.contentDocument?.querySelector('a')?.addEventListener('click', event => {
        event.preventDefault()
        dialog.close()
      })
    })
    dialog.replaceChildren(viewer)
    dialog.showModal()
    syncClock()
  }, { signal })
  dialog.addEventListener('close', () => {
    dialog.replaceChildren()
    syncClock()
  }, { signal })
  signal.addEventListener('abort', () => {
    observer.disconnect()
    steam.replaceChildren()
    dialog.replaceChildren()
    dialog.close()
    clearTimeout(ambientTimer)
    cancelAnimationFrame(frame)
  })
}

window.addEventListener('pagehide', event => {
  if (!event.persisted) events.abort()
}, { signal })
import.meta.hot?.dispose(() => events.abort())

start().catch(error => {
  if (signal.aborted) return
  events.abort()
  console.error(error)
  status.textContent = 'Не удалось открыть карту. Проверьте WebGL и обновите страницу.'
})
