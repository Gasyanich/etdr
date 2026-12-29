import water from '../../assets/Valley/Water.wav'
import ice from '../../assets/Valley/Ice.wav'
import fire from '../../assets/Valley/Fire.wav'
import arc from '../../assets/Sanctum/Arc.wav'
import gust from '../../assets/Sanctum/Gust.wav'
import thorn from '../../assets/Sanctum/Thorn.wav'
import troll from '../../assets/Sanctum/Troll.wav'
import type { Match } from './match'

// В прототипе у каждой стихии один канал, даже при попадании по всей группе.
export function createSounds(context: AudioContext, output: AudioNode, signal?: AbortSignal) {
  const samples = new Map<string, Promise<AudioBuffer>>()
  async function decode(url: string) {
    const response = await fetch(url, { signal })
    if (!response.ok) throw new Error(String(response.status))
    return context.decodeAudioData(await response.arrayBuffer())
  }
  function channel(url: string, volume: number, pitch = 1, interval = 0.14) {
    let sample: AudioBuffer | undefined
    let last = -Infinity
    let active: { source: AudioBufferSourceNode; gain: GainNode } | undefined

    if (!samples.has(url)) samples.set(url, decode(url))
    samples.get(url)!.then(buffer => { sample = buffer }).catch(error => {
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
      if (!sample || now - last < interval) return
      stop()
      last = now
      const source = context.createBufferSource()
      source.buffer = sample
      source.playbackRate.value = pitch * (0.94 + Math.random() * 0.12)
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
    Geyser: channel(water, 0.34, 0.83),
    Catapult: channel(ice, 0.3, 0.87),
    Obelisk: channel(fire, 0.27, 0.82),
    Storm: channel(arc, 0.39),
    Tornado: channel(gust, 0.47, 1, 1.15),
    Thorn: channel(thorn, 0.31),
    Oil: channel(fire, 0.13, 0.68, 0.55),
    GateHit: channel(thorn, 0.64, 0.56),
    death: channel(gust, 0.24, 1.7, 0.45),
    boss: channel(troll, 0.73),
  }
  const reset = () => Object.values(sounds).forEach(sound => sound.stop())
  signal?.addEventListener('abort', reset, { once: true })

  let tick = 0
  let bossPresent = false
  return (game: Match) => {
    if (game.tick === tick || signal?.aborted) return
    if (game.tick < tick) {
      reset()
      bossPresent = false
    }
    const previous = game.tick < tick ? 0 : tick
    tick = game.tick
    if (game.paused || context.state !== 'running') return
    const now = context.currentTime
    if (game.boss && !bossPresent) sounds.boss.hit(now)
    bossPresent = !!game.boss
    // Журнал хранит попадания целую секунду для анимации. Озвучиваем только новые.
    for (const impact of game.impacts) {
      if (impact.tick <= previous) continue
      if (impact.reward) sounds.death.hit(now)
      const attack = impact.attack === 'Cloud' ? 'Storm' : impact.attack === 'Breach' ? 'GateHit' : impact.attack
      if (attack !== 'Burn' && attack !== 'Shard') sounds[attack].hit(now)
    }
  }
}
