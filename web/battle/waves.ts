export const ticksPerSecond = 20
export const breakTicks = 5 * ticksPerSecond
export const bossInterval = 2 * ticksPerSecond
export const waveReward = 60

export type Element = 'water' | 'ice' | 'fire' | 'lightning' | 'wind' | 'earth'
type EnemyStats = {
  name: string
  hp: number
  speed: number
  gateDamage: number
  reward: number
  flying: boolean
  resist: Partial<Record<Element, number>>
}

export const enemies = {
  Goblin: { name: 'Гоблин', hp: 40, speed: 1.5, gateDamage: 10, reward: 8, flying: false, resist: {} },
  Rider: { name: 'Волчий всадник', hp: 72, speed: 3, gateDamage: 10, reward: 10, flying: false, resist: { fire: 0.4 } },
  Ogre: { name: 'Огр', hp: 320, speed: 1, gateDamage: 25, reward: 24, flying: false, resist: { earth: 0.4, water: 0.25 } },
  Wraith: { name: 'Призрак', hp: 120, speed: 2, gateDamage: 10, reward: 12, flying: true, resist: { ice: 0.5 } },
  Troll: { name: 'Тролль Каменного брода', hp: 2938, speed: 0.9, gateDamage: 15, reward: 50, flying: false, resist: { ice: 0.5, lightning: 0.25 } },
} satisfies Record<string, EnemyStats>
export type EnemyKind = keyof typeof enemies

function group(kind: EnemyKind, count: number, start: number, interval: number) {
  return Array.from({ length: count }, (_, i) => ({
    kind, tick: Math.round((start + i * interval) * ticksPerSecond),
  }))
}

function wave(health: number, ...groups: ReturnType<typeof group>[]) {
  return { health, schedule: groups.flat().sort((a, b) => a.tick - b.tick) }
}

const level = [
  wave(1, group('Goblin', 6, 0, 2)),
  wave(1, ...[0, 6, 15, 24, 33, 42, 51, 60].map(t => group('Goblin', 5, t, 0.6))),
  wave(1, ...[0, 11, 22, 32, 41, 50, 59, 68].map(t => group('Rider', 5, t, 1))),
  wave(1.5, group('Ogre', 11, 0, 8), ...[1, 16.5, 29, 42, 55, 66, 77].map(t => group('Goblin', 4, t, 0.6))),
  wave(2, group('Wraith', 23, 0, 4), ...[3.5, 22.5, 38.5, 57, 78.5].map(t => group('Rider', 3, t, 1))),
  wave(2.5, group('Ogre', 17, 0, 6), ...[1, 14, 28.5, 40.5, 50, 62, 77.5, 89.5].map(t => group('Rider', 4, t, 1))),
  wave(3, group('Wraith', 35, 0, 3), ...[6.5, 26, 46, 66.5, 86].map(t => group('Goblin', 7, t, 0.55))),
  wave(3.5, group('Ogre', 19, 0, 6), group('Rider', 27, 3, 4), group('Goblin', 27, 1, 4)),
  wave(3.75, group('Ogre', 19, 0, 6), group('Wraith', 22, 2.5, 5), group('Rider', 28, 3, 4)),
  wave(4, group('Ogre', 15, 0, 5), group('Wraith', 15, 2, 5), group('Troll', 1, 76, 0)),
]

export const waves = level.map(w => w.schedule)

export function enemyStats(kind: EnemyKind, waveNumber: number): EnemyStats {
  const base = enemies[kind]
  if (kind === 'Troll') return base
  return { ...base, hp: Math.round(base.hp * level[waveNumber - 1]!.health) }
}
