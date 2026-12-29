import type { Match } from './match'
import { ticksPerSecond, waves } from './waves'

export function mountHud(game: Match, change: (reset: boolean) => void, signal: AbortSignal) {
  const box = document.querySelector<HTMLElement>('#battle')!
  const hp = document.querySelector<HTMLElement>('#hp')!
  const progress = document.querySelector<HTMLElement>('#progress')!
  const start = document.querySelector<HTMLButtonElement>('#start')!
  const pause = document.querySelector<HTMLButtonElement>('#pause')!
  const speed = document.querySelector<HTMLButtonElement>('#speed')!
  const summary = document.querySelector<HTMLDialogElement>('#summary')!
  const restart = document.querySelector<HTMLButtonElement>('#restart')!
  const title = document.querySelector<HTMLElement>('#wave')!
  const bossBar = document.querySelector<HTMLElement>('#boss')!
  const bossName = document.querySelector<HTMLElement>('#boss-name')!
  const bossHp = document.querySelector<HTMLElement>('#boss-hp')!
  const meter = bossBar.querySelector('i')!
  let marks: HTMLElement[] = []
  let previous = ''
  box.hidden = false
  start.addEventListener('click', () => {
    if (game.start()) change(false)
  }, { signal })
  pause.addEventListener('click', () => {
    game.paused = !game.paused
    change(false)
  }, { signal })
  speed.addEventListener('click', () => {
    game.speed = game.speed === 1 ? 2 : 1
    change(false)
  }, { signal })
  restart.addEventListener('click', () => {
    if (!game.restart()) return
    summary.close()
    change(true)
  }, { signal })
  summary.addEventListener('cancel', event => event.preventDefault(), { signal })
  signal.addEventListener('abort', () => summary.close())

  function render() {
    const boss = game.boss
    const toHit = boss?.nextHit && Math.ceil((boss.nextHit - game.tick) * 10 / ticksPerSecond) / 10
    const seconds = Math.ceil(game.remaining / ticksPerSecond)
    const key = [game.phase, game.wave, game.paused, game.speed, game.gateHp, game.kills,
      game.enemies.length, seconds, boss?.hp, toHit].join('/')
    if (previous === key) return
    previous = key
    start.hidden = game.phase !== 'preparation'
    pause.hidden = game.phase === 'preparation' || game.finished
    title.textContent = game.phase === 'break' ? 'До ' + (game.wave + 1) + '-й · ' + seconds + ' с' :
      'Волна ' + game.wave + '/' + waves.length
    title.classList.toggle('countdown', game.phase === 'break')
    bossBar.hidden = !boss || game.finished
    if (boss) {
      bossBar.classList.toggle('siege', !!boss.nextHit)
      bossName.textContent = toHit ? 'Удар через ' + toHit.toFixed(1).replace('.', ',') + ' с' : 'Тролль Каменного брода'
      bossHp.textContent = boss.hp + ' / ' + boss.stats.hp
      meter.style.width = 100 * boss.hp / boss.stats.hp + '%'
    }
    if (marks.length !== game.schedule.length) {
      marks = game.schedule.map(() => document.createElement('i'))
      progress.replaceChildren(...marks)
    }
    pause.classList.toggle('play', game.paused)
    pause.textContent = game.paused ? 'Дальше' : 'Пауза'
    speed.textContent = '×' + game.speed
    speed.classList.toggle('fast', game.speed === 2)
    hp.textContent = String(game.gateHp)
    hp.parentElement!.classList.toggle('damaged', game.gateHp < 100)
    progress.setAttribute('aria-label', 'Уничтожено ' + game.waveKills + ', прорывов ' + game.waveBreaches)
    const done = game.waveKills + game.waveBreaches
    marks.forEach((mark, i) => {
      mark.className = i < game.waveKills ? 'killed' : i < done ? 'breach' : i < done + game.enemies.length ? 'alive' : ''
    })
    if (game.finished && !summary.open) {
      summary.classList.toggle('lost', game.phase === 'defeat')
      document.querySelector('#outcome')!.textContent = game.phase === 'victory' ? 'Победа!' : 'Ворота разрушены'
      document.querySelector('#recap')!.textContent = 'Волна ' + game.wave + ' из ' + waves.length +
        ' · Ударов тролля ' + game.gateHits
      document.querySelector('#kills')!.textContent = String(game.kills)
      document.querySelector('#breaches')!.textContent = String(game.breaches)
      document.querySelector('#remaining')!.textContent = String(game.gateHp)
      document.querySelector('#reward')!.textContent = '+' + game.reward
      summary.showModal()
    }
  }
  render()
  return render
}
