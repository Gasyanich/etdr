import './towers.css'
import water from '../assets/Depths/Water.glb?url'
import ice from '../assets/Depths/Ice.glb?url'
import fire from '../assets/Depths/Fire.glb?url'
import { createPreview } from './scene'

const towers = [
  { element: 'water', name: 'Источник', url: water },
  { element: 'ice', name: 'Ледяная катапульта', url: ice },
  { element: 'fire', name: 'Жаровня', url: fire },
]

async function start() {
  const canvas = document.querySelector('canvas')!
  const title = document.querySelector('h1')!
  const preview = await createPreview(canvas, towers.map(tower => tower.url))
  const buttons = towers.map(({ element }) =>
    document.querySelector<HTMLButtonElement>(`[data-element="${element}"]`)!)
  const events = new AbortController()
  const { signal } = events

  function select(index: number) {
    const button = buttons[index]!
    const accent = getComputedStyle(button).getPropertyValue('--color').trim()
    preview.show(index, accent)
    document.body.style.setProperty('--accent', accent)
    title.textContent = towers[index]!.name
    buttons.forEach((item, i) => item.setAttribute('aria-pressed', String(i === index)))
  }
  buttons.forEach((button, index) => {
    button.disabled = false
    button.addEventListener('click', () => select(index), { signal })
  })
  select(0)

  let lastX = 0
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    canvas.setPointerCapture(event.pointerId)
    lastX = event.clientX
  }, { signal })
  canvas.addEventListener('pointermove', event => {
    if (!event.isPrimary || !canvas.hasPointerCapture(event.pointerId)) return
    preview.rotate((lastX - event.clientX) * 0.012)
    lastX = event.clientX
  }, { signal })

  function dispose() {
    events.abort()
    preview.dispose()
  }
  window.addEventListener('pagehide', event => {
    if (!event.persisted) dispose()
  }, { signal })
  import.meta.hot?.dispose(dispose)
}

start().catch(error => {
  console.error(error)
  document.querySelector('h1')!.textContent = 'Не удалось открыть сцену. Проверьте WebGL и обновите страницу.'
})
