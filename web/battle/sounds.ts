import water from '../../assets/Valley/Water.wav'
import ice from '../../assets/Valley/Ice.wav'
import fire from '../../assets/Valley/Fire.wav'
import type { Match } from './match'

// В прототипе у каждой стихии один канал, даже при попадании по всей группе.
export function createSounds(context: AudioContext, output: AudioNode, signal?: AbortSignal) {
  function channel(url: string, volume: number) {
    let sample: AudioBuffer | undefined
    let last = -Infinity
    let active: { source: AudioBufferSourceNode; gain: GainNode } | undefined

    async function load() {
      const response = await fetch(url, { signal })
      if (!response.ok) throw new Error(String(response.status))
      sample = await context.decodeAudioData(await response.arrayBuffer())
    }
    load().catch(error => {
      if (!signal?.aborted) console.warn('Не удалось загрузить звук удара', url, error)
    })

    function stop() {
      last = -Infinity
      if (!active) return
      // Короткое затухание убирает щелчок при перезапуске незаконченного звука.
      const now = context.currentTime
      active.gain.gain.setTargetAtTime(0, now, 0.003)
      active.source.stop(now + 0.015)
      active = undefined
    }

    function hit(now: number) {
      if (!sample || now - last < 0.14) return
      stop()
      last = now
      const source = context.createBufferSource()
      source.buffer = sample
      source.playbackRate.value = 0.94 + Math.random() * 0.12
      const gain = context.createGain()
      gain.gain.value = volume
      source.connect(gain).connect(output)
      active = { source, gain }
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
        if (active?.source === source) active = undefined
      }
      source.start()
    }
    return { hit, stop }
  }

  const sounds = {
    Geyser: channel(water, 0.48),
    Catapult: channel(ice, 0.38),
    Obelisk: channel(fire, 0.32),
  }
  const reset = () => Object.values(sounds).forEach(sound => sound.stop())
  signal?.addEventListener('abort', reset, { once: true })

  let tick = 0
  return (game: Match) => {
    if (game.tick === tick || signal?.aborted) return
    if (game.tick < tick) reset()
    const previous = game.tick < tick ? 0 : tick
    tick = game.tick
    if (game.paused || context.state !== 'running') return
    const now = context.currentTime
    // Журнал хранит попадания целую секунду для анимации. Озвучиваем только новые.
    for (const impact of game.impacts) {
      const { attack } = impact
      if (impact.tick > previous && (attack === 'Geyser' || attack === 'Catapult' || attack === 'Obelisk')) {
        sounds[attack].hit(now)
      }
    }
  }
}
