import { tile, type Cell } from '../map/crystalDepths'
import { catalog, kinds, nextLevel, stats, type Kind, type Tower } from './rules'
import { combination, elements, glyph, type School } from './guide'
import type { Match } from '../battle/match'

const names: Record<string, string> = {
  S: 'Шахта', B: 'Ворота', '#': 'Дорога', '=': 'Мост', '.': 'Площадка', '~': 'Разлом', '^': 'Скалы',
}

export type Selection = { cell?: Cell; tower?: Tower; ghost?: Tower; invalid: boolean; following: boolean }

// Нативный click после касания не гарантирует, что палец был один и не двигался.
function bindConfirm(button: HTMLButtonElement, confirm: () => void, signal: AbortSignal) {
  let start: PointerEvent | undefined
  let valid = false
  function reset() { start = undefined; valid = false }
  function track(event: PointerEvent) {
    if (start && (event.pointerId !== start.pointerId ||
        Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 8)) reset()
  }
  window.addEventListener('pointerdown', event => {
    reset()
    if (event.isPrimary && event.button === 0 && !button.disabled &&
        event.target instanceof Node && button.contains(event.target)) start = event
  }, { signal })
  window.addEventListener('pointermove', track, { signal })
  window.addEventListener('pointerup', event => {
    track(event)
    valid = !!start && event.timeStamp - start.timeStamp < 500 &&
      button.contains(document.elementFromPoint(event.clientX, event.clientY))
    start = undefined
  }, { signal })
  window.addEventListener('pointercancel', reset, { signal })
  window.addEventListener('blur', reset, { signal })
  button.addEventListener('click', event => {
    if (valid || event.detail === 0) confirm()
    reset()
  }, { signal })
  return reset
}

export function mountPanel(game: Match, icons: Map<Kind, string>,
    changed: (selection: Selection) => void, signal: AbortSignal) {
  const bar = document.querySelector<HTMLElement>('#catalog')!
  const cards = document.querySelector<HTMLElement>('#cards')!
  const filters = document.querySelector<HTMLElement>('#filters')!
  const filter = document.querySelector<HTMLButtonElement>('#filter')!
  const tip = document.querySelector<HTMLElement>('#tip')!
  const panel = document.querySelector<HTMLElement>('#panel')!
  const action = document.querySelector<HTMLButtonElement>('#action')!
  const quickBuild = document.querySelector<HTMLElement>('#quick-build')!
  const upgrade = document.querySelector<HTMLButtonElement>('#upgrade')!
  const numerals = ['', 'I', 'II', 'III']
  const info = document.querySelector('aside')!
  const label = document.querySelector('output')!
  let element: 'Все' | School = 'Все'
  let choice: Kind | undefined
  let following = false
  let cell: Cell | undefined
  let sale: { tower: Tower; price: number } | undefined

  function render(reset = true) {
    if (reset) {
      resetConfirm()
      resetUpgrade()
    }
    if (sale && sale.price !== game.refund(sale.tower)) sale = undefined
    const placed = cell && game.at(cell)
    const ghost: Tower | undefined = choice && cell ? { kind: choice, cell, level: 1 } : undefined
    const tower = ghost ?? placed
    const kind = choice ?? placed?.kind
    const reason = ghost && game.reason(ghost)
    document.querySelector('#coins')!.textContent = String(game.coins)
    for (const card of cards.querySelectorAll('button')) {
      const stats = catalog[card.dataset.kind as Kind]
      card.hidden = element !== 'Все' && element !== stats.element
      card.classList.toggle('poor', game.coins < stats.levels[0].price)
    }
    info.hidden = !!kind || !cell
    label.value = cell && !kind ? `${names[tile(cell)!]} · ${cell.x}, ${cell.y}` : ''
    bar.hidden = !!kind
    panel.hidden = !kind
    quickBuild.hidden = !following
    if (kind) {
      const { name, element, levels } = catalog[kind]
      const current = tower ? stats(tower) : levels[0]
      const next = !choice && placed ? nextLevel(placed) : undefined
      panel.classList.toggle('invalid', !!reason)
      const image = panel.querySelector('img')!
      if (image.dataset.icon !== kind) {
        panel.dataset.element = element
        panel.querySelector('#school')!.innerHTML = glyph(element) + element
        image.dataset.icon = kind
        image.src = icons.get(kind)!
      }
      panel.querySelector('#name')!.textContent = name
      panel.querySelector('#level')!.textContent = !choice && placed ? numerals[placed.level]! : ''
      panel.querySelector('#cell')!.textContent = cell ? `(${cell.x}, ${cell.y})` : ''
      panel.querySelector('#radius')!.textContent = `Радиус ${current.radius}`
      panel.querySelector('#hint')!.textContent = reason ? `⚠ ${reason}` :
        !cell ? current.hint + (following ? ' · Наведите на клетку' : ' · Коснитесь клетки') : sale ?
          (game.phase === 'preparation' ? 'Вернётся полная стоимость' : 'Вернётся 75% стоимости') :
          next && placed ? numerals[placed.level + 1] + ' · ' + next.hint : current.hint
      upgrade.hidden = !next
      upgrade.disabled = !next || !!sale || game.coins < next.price
      upgrade.querySelector('b')!.textContent = next ? String(next.price) : ''
      quickBuild.querySelector('b')!.textContent = String(current.price)
      action.hidden = following
      action.disabled = following || !cell || !!reason
      action.classList.toggle('sell', !choice)
      action.querySelector('span')!.textContent = choice ? 'Построить' : sale ? 'Да, продать' : 'Продать'
      action.querySelector('b')!.textContent = !choice && placed ? '+' + game.refund(placed) : String(current.price)
    }
    changed({ cell, ghost, tower, invalid: !!reason, following })
  }

  function clear() {
    following = false
    choice = cell = sale = undefined
    render()
  }

  function build() {
    if (choice && cell && game.build({ kind: choice, cell, level: 1 })) clear()
  }

  const resetConfirm = bindConfirm(action, () => {
    if (!cell) return
    if (choice) {
      if (!following) build()
    } else if (sale) {
      if (game.sell(sale.tower, sale.price)) clear()
    } else {
      const tower = game.at(cell)
      if (tower) sale = { tower, price: game.refund(tower) }
      render()
    }
  }, signal)
  const resetUpgrade = bindConfirm(upgrade, () => {
    const tower = cell && game.at(cell)
    if (tower && !choice && !sale && game.upgrade(tower, tower.level)) render()
  }, signal)
  for (const kind of kinds) {
    const { name, element, levels } = catalog[kind]
    const { price } = levels[0]
    const card = document.createElement('button')
    card.className = 'card'
    card.dataset.element = element
    card.dataset.kind = kind
    card.title = `${name} · ${element} — ${levels[0].hint}`
    card.setAttribute('aria-label', `${name}, ${element}, ${price} монет`)
    card.innerHTML = `${glyph(element)}<img alt="" draggable="false"><span><b>${name}</b>
      <small><i class="coin"></i>${price}</small></span>`
    card.querySelector('img')!.src = icons.get(kind)!
    card.addEventListener('click', event => {
      choice = kind
      following = event.pointerType === 'mouse' && !cell
      render()
    }, { signal })
    cards.append(card)
  }
  function showFilters(open: boolean) {
    filter.setAttribute('aria-expanded', String(open))
    cards.hidden = open
    filters.hidden = !open
    tip.hidden = open || element === 'Все'
    if (element !== 'Все') {
      const { pair, hint } = combination(element)
      tip.dataset.element = element
      tip.querySelector('b')!.textContent = pair
      tip.querySelector('span')!.textContent = hint
    }
    filter.querySelector('span')!.textContent = open ? 'Назад' : element === 'Все' ? 'Стихии' : element
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === element))
    }
  }
  for (const name of ['Все', ...Object.values(elements)] as const) {
    const button = document.createElement('button')
    const count = kinds.filter(kind => name === 'Все' || catalog[kind].element === name).length
    button.dataset.filter = name
    button.dataset.element = name
    button.innerHTML = `${name === 'Все' ? '' : glyph(name)}<span>${name} <small>${count}</small></span>`
    button.addEventListener('click', () => {
      element = name
      showFilters(false)
      render()
    }, { signal })
    filters.append(button)
  }
  filter.addEventListener('click', () => showFilters(!!filters.hidden), { signal })
  document.querySelector('#cancel')!.addEventListener('click', clear, { signal })
  document.querySelector('#clear')!.addEventListener('click', clear, { signal })
  document.querySelector('footer')!.hidden = false
  signal.addEventListener('abort', () => {
    cards.replaceChildren()
    filters.replaceChildren()
  })
  render()
  function sameCell(selected?: Cell) {
    return selected?.x === cell?.x && selected?.y === cell?.y
  }
  return {
    hover(selected?: Cell) {
      if (!choice || (!following && !selected)) return true
      if (!following || !sameCell(selected)) {
        following = true
        cell = selected
        render()
      }
      return !!cell && !game.reason({ kind: choice, cell, level: 1 })
    },
    dismiss() {
      if (!choice) return false
      clear()
      return true
    },
    select(selected: Cell | undefined, mouse: boolean) {
      if (choice && mouse) {
        if (following && sameCell(selected)) build()
        return
      }
      following = false
      sale = undefined
      cell = selected
      showFilters(false)
      render()
    },
    refresh() { render(false) },
    reset() {
      element = 'Все'
      showFilters(false)
      clear()
    },
  }
}
