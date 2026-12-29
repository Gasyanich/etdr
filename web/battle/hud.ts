import type { Match } from './match'
import { enemies, enemyStats, ticksPerSecond, waves, type Element, type EnemyKind } from './waves'
import { elements, glyph } from '../placement/guide'

function mountForecast(game: Match, change: (reset: boolean) => void, signal: AbortSignal) {
  const button = document.querySelector<HTMLButtonElement>('#forecast')!
  const dialog = document.querySelector<HTMLDialogElement>('#scout')!
  const previous = dialog.querySelector<HTMLButtonElement>('#earlier')!
  const next = dialog.querySelector<HTMLButtonElement>('#later')!
  let wave = 1
  let paused = false

  function show(number: number) {
    wave = number
    previous.disabled = number === 1
    next.disabled = number === waves.length
    dialog.querySelector('h2')!.textContent = `Волна ${number} из ${waves.length}`
    const counts = new Map<EnemyKind, number>()
    for (const { kind } of waves[number - 1]!) counts.set(kind, (counts.get(kind) ?? 0) + 1)
    const body = dialog.querySelector('tbody')!
    body.replaceChildren()
    let flight = false
    for (const [kind, count] of counts) {
      const { name, hp, flying, resist } = enemyStats(kind, number)
      flight ||= flying
      const row = body.insertRow()
      row.insertCell().textContent = name
      if (flying) row.cells[0]!.insertAdjacentHTML('beforeend', '<svg aria-label="Летает"><use href="#wing"/></svg>')
      row.insertCell().textContent = String(count)
      row.insertCell().textContent = String(hp)
      row.insertCell().innerHTML = Object.entries(resist).map(([element, ratio]) => {
        const label = elements[element as Element]
        return `<span>${glyph(label)} ${label} ${Math.round(ratio * 100)}%</span>`
      }).join('') || 'Нет'
    }
    dialog.querySelector<HTMLElement>('#flight')!.hidden = !flight
  }

  const upcoming = () => game.wave + Number(game.phase === 'break')
  button.addEventListener('click', () => {
    paused = game.paused
    game.paused = true
    show(upcoming())
    dialog.showModal()
    change(false)
  }, { signal })
  previous.addEventListener('click', () => show(wave - 1), { signal })
  next.addEventListener('click', () => show(wave + 1), { signal })
  dialog.querySelector('#dismiss')!.addEventListener('click', () => dialog.close(), { signal })
  dialog.addEventListener('close', () => {
    game.paused = paused
    change(false)
  }, { signal })
  signal.addEventListener('abort', () => dialog.close())
  let shown = 0
  return (label: string) => {
    if (shown !== upcoming()) {
      shown = upcoming()
      const flying = waves[shown - 1]!.some(({ kind }) => enemies[kind].flying)
      button.classList.toggle('flying', flying)
      button.querySelector('use')!.setAttribute('href', flying ? '#wing' : '#turn')
      button.title = (flying ? 'Есть летуны. ' : '') + 'Состав волн и сопротивления'
    }
    button.setAttribute('aria-label', label + '. ' + button.title)
  }
}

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
  const forecast = mountForecast(game, change, signal)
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
    forecast(title.textContent)
    bossBar.hidden = !boss || game.finished
    if (boss) {
      bossBar.classList.toggle('siege', !!boss.nextHit)
      bossName.textContent = toHit ? 'Удар через ' + toHit.toFixed(1).replace('.', ',') + ' с' : boss.stats.name
      bossHp.textContent = boss.hp + ' / ' + boss.stats.hp
      meter.style.width = 100 * boss.hp / boss.stats.hp + '%'
    }
    if (marks.length !== game.schedule.length) {
      marks = game.schedule.map(() => document.createElement('i'))
      progress.replaceChildren(...marks)
      progress.classList.toggle('dense', marks.length > 20)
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
