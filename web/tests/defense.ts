import type { Kind, Level } from '../placement/rules'

// Покупки перед каждой волной. Повторные координаты означают улучшение на месте.
export type Order = readonly [kind: Kind, x: number, y: number, level?: Level]
export type Plan = readonly (readonly Order[])[]

export const classic: Plan = [
  [['Geyser', 5, 6], ['Catapult', 7, 6, 2]],
  [['Spring', 5, 5]],
  [['Catapult', 8, 6], ['Catapult', 7, 7]],
  [['Geyser', 5, 6, 3], ['Catapult', 7, 5]],
  [['Geyser', 5, 10, 3], ['Catapult', 6, 10], ['Catapult', 7, 10]],
  [['Geyser', 14, 5, 3], ['Catapult', 15, 6], ['Catapult', 16, 6]],
  [['Catapult', 16, 7], ['Catapult', 14, 6]],
  [['Geyser', 14, 10, 3], ['Catapult', 13, 10], ['Catapult', 15, 10]],
  [['Geyser', 7, 15, 3], ['Catapult', 8, 15], ['Catapult', 6, 15],
    ['Geyser', 12, 14, 3], ['Catapult', 13, 14], ['Catapult', 11, 14]],
  [['Brazier', 28, 16], ['Obelisk', 30, 15]],
]

// Конец каждой волны в шагах симуляции и остаток монет. Время включает перерывы.
export const checkpoints = [
  [241, 108], [1702, 388], [3304, 608], [5270, 896], [7231, 902],
  [9535, 1210], [11846, 1730], [14471, 2252], [17262, 2352], [20617, 2822],
] as const

export const combined: Plan = [
  classic[0]!, classic[1]!,
  [['Storm', 8, 6, 2], ['Catapult', 7, 7]],
  [['Geyser', 5, 6, 3], ['Storm', 8, 6, 3], ['Thorn', 7, 5]],
  [['Geyser', 5, 10, 3], ['Storm', 6, 10, 3], ['Tornado', 7, 10]],
  [['Oil', 14, 5, 3], ['Brazier', 15, 6, 3], ['Thorn', 16, 6]],
  [['Spring', 14, 10, 3], ['Brazier', 15, 10, 3], ['Storm', 13, 10, 3]],
  [['Geyser', 7, 15, 3], ['Storm', 8, 15, 3], ['Tornado', 6, 15]],
  [['Geyser', 12, 14, 3], ['Catapult', 13, 14], ['Catapult', 11, 14], ['Storm', 10, 15, 3]],
  [['Obelisk', 16, 5, 3]],
]

export const combinedCheckpoints = [
  [241, 108], [1702, 388], [3304, 528], [5175, 736], [7098, 562],
  [9423, 890], [11764, 970], [14774, 1312], [17767, 1592], [20802, 1982],
] as const
