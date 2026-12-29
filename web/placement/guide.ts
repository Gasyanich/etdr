import './glyphs.css'
import { catalog, type Kind } from './rules'
import type { Element } from '../battle/waves'

export const elements = {
  water: 'Вода', ice: 'Лёд', fire: 'Огонь', lightning: 'Молния', wind: 'Ветер', earth: 'Земля',
} as const satisfies Record<Element, string>

export type School = typeof elements[Element]

// Одни и те же знаки обозначают башни, сочетания и сопротивления врагов.
const paths: Record<School, string> = {
  Вода: 'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13ZM8 15q0 3 3 4',
  Лёд: 'M12 1v22M2.5 6.5l19 11M2.5 17.5l19-11M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m12 14-1-4 4-1M3 14l4 1-1 4M18 5l-1 4 4 1',
  Огонь: 'M12 2c1 4-1 6-3 8q0-2-2-3c1 3-3 4-3 8a8 8 0 0 0 16 0c0-6-4-10-8-13ZM9 22c-2-4 3-5 3-9 4 4 4 6 3 9',
  Молния: 'M15 1 4 14h7L9 23l11-14h-7Z',
  Ветер: 'M3 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M5 16h5a3 3 0 1 1-3 3',
  Земля: 'M5 18C0 7 15 7 21 2c0 11-2 21-16 16ZM2 22 15 10m-5 5v-4',
}

export function glyph(name: School) {
  return `<svg class="glyph" data-element="${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}

const { Geyser, Spring, Catapult, Brazier, Obelisk, Oil, Storm, Tornado } = catalog
const tips = {
  Вода: [Geyser, Catapult, 'Гейзер мочит врагов. Глыбы сильнее бьют по мокрым целям.'],
  Лёд: [Spring, Catapult, 'Попадание глыбы по врагу в воде замораживает всю лужу.'],
  Огонь: [Brazier, Obelisk, 'Обелиск сильнее бьёт согретых врагов. Жар растапливает лёд.'],
  Молния: [Spring, Storm, 'Разряд в воде оглушает. Заряженный пар задевает и летунов.'],
  Ветер: [Spring, Tornado, 'Водяной вихрь мочит и летунов. Заряженная вода даёт грозовой вихрь.'],
  Земля: [Oil, Brazier, 'Жаровня поджигает нефть. Горящая дорога опасна для наземных целей.'],
} as const

export function combination(element: School, kind?: Kind) {
  if (kind === 'Thorn') return {
    pair: catalog.Thorn.name + ' + ' + Obelisk.name,
    hint: 'Удержите врагов корнями под обстрелом. Летуны проходят над корнями.',
  }
  const [a, b, hint] = tips[kind === 'Spring' ? 'Лёд' : element]
  return { pair: a.name + ' + ' + b.name, hint }
}
