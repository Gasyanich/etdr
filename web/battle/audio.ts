import theme from '../../assets/Sanctum/Sanctum.mp3'
import { createSounds } from './sounds'
import type { Match } from './match'

const preference = 'etdr.muted'

function createMix(signal: AbortSignal) {
  const context = new AudioContext()
  // Потоковое воспроизведение вместо распаковки всей минутной записи в память.
  const music = new Audio(theme)
  music.loop = true
  const master = context.createGain()
  const level = context.createGain()
  level.gain.value = 0.48
  master.connect(context.destination)
  context.createMediaElementSource(music).connect(level).connect(master)
  const hits = createSounds(context, master, signal)
  signal.addEventListener('abort', () => {
    music.pause()
    music.removeAttribute('src')
    music.load()
    void context.close()
  }, { once: true })

  return {
    hits,
    get playing() { return !music.paused && context.state === 'running' },
    sync(audible: boolean, paused: boolean) {
      master.gain.value = audible ? 1 : 0
      level.gain.setTargetAtTime(paused ? 0.17 : 0.48, context.currentTime, 0.04)
      if (!audible) {
        music.pause()
        return
      }
      // После возврата из фона браузер может потребовать ещё одно касание.
      if (context.state !== 'running') void context.resume().catch(() => {})
      if (music.paused) void music.play().catch(error => {
        if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') console.warn('Музыка недоступна', error)
      })
    },
  }
}

export function mountAudio(game: Match, viewer: HTMLDialogElement, signal: AbortSignal) {
  const button = document.querySelector<HTMLButtonElement>('#audio')!
  let mix: ReturnType<typeof createMix> | undefined
  let muted = false
  try { muted = localStorage.getItem(preference) === '1' } catch { /* Хранилище закрыто. */ }

  function sync() {
    button.setAttribute('aria-pressed', String(!muted))
    button.title = muted ? 'Включить звук' : 'Выключить звук'
    mix?.sync(!muted && !document.hidden && !viewer.open, game.paused)
  }
  function unlock() {
    if (muted || button.disabled || document.hidden || viewer.open) return
    try {
      mix ??= createMix(signal)
      sync()
    } catch (error) {
      console.warn('Звук недоступен', error)
      muted = button.disabled = true
      sync()
    }
  }

  button.addEventListener('click', () => {
    muted = !muted
    try { localStorage.setItem(preference, muted ? '1' : '0') } catch { /* Только на эту сессию. */ }
    if (muted) sync()
    else unlock()
  }, { signal })
  function activate(event: Event) {
    if (!mix?.playing && event.target instanceof Node && !button.contains(event.target)) unlock()
  }
  window.addEventListener('pointerup', activate, { capture: true, signal })
  window.addEventListener('keydown', activate, { capture: true, signal })
  sync()
  return { sync, update: () => mix?.hits(game) }
}
