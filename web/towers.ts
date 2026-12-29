import './towers.css'
import { createPreview } from './scene'
import { catalog, kinds } from './placement/rules'
import { combination, glyph } from './placement/guide'

async function start() {
  const canvas = document.querySelector('canvas')!
  const title = document.querySelector('h1')!
  const nav = document.querySelector('nav')!
  const buttons = kinds.map(kind => {
    const { name, element } = catalog[kind]
    const button = document.createElement('button')
    button.disabled = true
    button.dataset.kind = kind
    button.dataset.element = element
    button.innerHTML = glyph(element) + name
    button.setAttribute('aria-label', name + ' · ' + element)
    nav.append(button)
    return button
  })
  const preview = await createPreview(canvas, kinds)
  const events = new AbortController()
  const { signal } = events

  function select(index: number) {
    const button = buttons[index]!
    const accent = getComputedStyle(button).getPropertyValue('--tint').trim()
    preview.show(index, accent)
    document.body.style.setProperty('--accent', accent)
    const kind = kinds[index]!
    const { element, name, levels } = catalog[kind]
    const { pair, hint } = combination(element, kind)
    title.textContent = name
    document.querySelector('#element')!.innerHTML = glyph(element) + element + ' · Радиус ' + levels[0].radius
    document.querySelector('ol')!.innerHTML = levels.map(({ price, hint }, i) =>
      `<li><b>${'I'.repeat(i + 1)}</b><span>${hint}</span><small>${price}</small></li>`).join('')
    document.querySelector('#pair')!.textContent = pair
    document.querySelector('#reaction')!.textContent = hint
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
