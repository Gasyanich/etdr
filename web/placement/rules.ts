import type { Cell } from '../map/crystalDepths'
import { ticksPerSecond as hz } from '../battle/waves'

type Modifiers = {
  bonus?: number; damage?: number; interval?: number; flight?: number
  wet?: number; targets?: number; splash?: number; splashRadius?: number
}

function level(price: number, radius: number, hint: string, mods: Modifiers = {}) {
  const ticks = (seconds = 0) => Math.round(seconds * hz)
  return {
    price, radius, hint, bonus: ticks(mods.bonus), interval: ticks(mods.interval),
    flight: ticks(mods.flight), damage: mods.damage ?? 0, wet: mods.wet ?? 1,
    targets: mods.targets ?? 1, splash: mods.splash ?? 0, splashRadius: mods.splashRadius ?? 0,
  }
}

const boulder = { interval: 1.5, flight: 0.3, damage: 8, wet: 5 }
const shards = { splash: 4, splashRadius: 1.5 }
export const catalog = {
  Spring: { name: 'Источник', element: 'Вода', field: true, levels: [
    level(100, 2, 'Разливает воду на дороге'),
    level(40, 3, 'Радиус разлива до 3 клеток'),
    level(60, 4, 'Радиус 4, влажность дольше на 1 с', { bonus: 1 }),
  ] },
  Geyser: { name: 'Гейзер', element: 'Вода', field: false, levels: [
    level(100, 3, 'Бьёт водой и мочит врагов', { damage: 2, interval: 1.5, wet: 1.25 }),
    level(60, 3, 'Удар каждую секунду', { damage: 2, interval: 1, wet: 1.25 }),
    level(80, 4, 'Радиус 4, урон 3 и 4 по мокрым', { damage: 3, interval: 1, wet: 1.25 }),
  ] },
  Catapult: { name: 'Катапульта', element: 'Лёд', field: false, levels: [
    level(120, 4, 'Удар по врагу замораживает лужу', boulder),
    level(80, 4, 'Осколки бьют соседей на 4', { ...boulder, ...shards }),
    level(100, 4, 'Урон 10 и 60 по мокрым', { ...boulder, ...shards, damage: 10, wet: 6 }),
  ] },
  Obelisk: { name: 'Обелиск', element: 'Огонь', field: false, levels: [
    level(100, 3, 'Поджигает врагов огненным шаром', { damage: 3, interval: 1.2, flight: 0.2 }),
    level(60, 3, 'Выстрел каждые 0,9 с', { damage: 3, interval: 0.9, flight: 0.2 }),
    level(100, 4, 'Радиус 4, две цели за залп', { damage: 3, interval: 0.9, flight: 0.2, targets: 2 }),
  ] },
  Brazier: { name: 'Жаровня', element: 'Огонь', field: true, levels: [
    level(80, 2, 'Греет дорогу и испаряет воду'),
    level(40, 3, 'Радиус нагрева до 3 клеток'),
    level(60, 4, 'Радиус 4, тепло дольше на 1 с', { bonus: 1 }),
  ] },
  Storm: { name: 'Громовик', element: 'Молния', field: false, levels: [
    level(120, 4, 'Заряжает воду и пар, ×2 по мокрым', { damage: 10, interval: 1.2, wet: 2 }),
    level(80, 4, 'Разряд по двум целям', { damage: 10, interval: 1.2, wet: 2, targets: 2 }),
    level(100, 4, 'Урон 14 каждую секунду', { damage: 14, interval: 1, wet: 2, targets: 2 }),
  ] },
  Tornado: { name: 'Вихрь', element: 'Ветер', field: false, levels: [
    level(120, 4, 'Замедляет и поглощает стихию', { damage: 6, interval: 6, splashRadius: 2 }),
    level(80, 4, 'Радиус вихря 2,5 и урон 8', { damage: 8, interval: 6, splashRadius: 2.5 }),
    level(100, 4, 'Урон 10, новый вихрь раз в 5 с', { damage: 10, interval: 5, splashRadius: 2.5 }),
  ] },
  Oil: { name: 'Смоляная яма', element: 'Земля', field: true, levels: [
    level(80, 2, 'Нефть замедляет и горит от огня', { damage: 8 }),
    level(40, 3, 'Радиус разлива до 3 клеток', { damage: 8 }),
    level(60, 4, 'Радиус 4, горящая нефть бьёт на 12', { damage: 12 }),
  ] },
  Thorn: { name: 'Терновник', element: 'Земля', field: false, levels: [
    level(100, 3, 'Корни бьют и держат всех на земле', { damage: 10, interval: 2, bonus: 0.35 }),
    level(60, 3, 'Урон 14, захват на 0,5 с', { damage: 14, interval: 2, bonus: 0.5 }),
    level(100, 4, 'Радиус 4, урон 18 раз в 1,5 с', { damage: 18, interval: 1.5, bonus: 0.5 }),
  ] },
} as const

export type Kind = keyof typeof catalog
export const kinds = Object.keys(catalog) as Kind[]
export type Level = 1 | 2 | 3
export type Tower = { readonly kind: Kind; readonly cell: Cell; level: Level }
export const stats = ({ kind, level }: Tower) => catalog[kind].levels[level - 1]!
export const nextLevel = ({ kind, level }: Tower) => level === 3 ? undefined : catalog[kind].levels[level]

export function inRadius(center: Cell, point: Cell, radius: number) {
  return (center.x - point.x) ** 2 + (center.y - point.y) ** 2 <= radius ** 2 + 1e-10
}

export function covers(tower: Tower, point: Cell) {
  const { radius } = stats(tower)
  const { kind, cell } = tower
  if (!catalog[kind].field) return inRadius(cell, point, radius)
  // Поле касается края квадрата, атака проверяет саму точку на пути.
  const dx = Math.max(0, Math.abs(cell.x - point.x) - 0.5)
  const dy = Math.max(0, Math.abs(cell.y - point.y) - 0.5)
  return dx * dx + dy * dy <= radius * radius
}
