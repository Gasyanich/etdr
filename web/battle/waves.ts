export const ticksPerSecond = 20
export const breakTicks = 5 * ticksPerSecond
export const bossInterval = 2 * ticksPerSecond
export const waveReward = 60

export const enemies = {
  Goblin: { hp: 40, speed: 1.5, gateDamage: 10, reward: 8 },
  Rider: { hp: 72, speed: 3, gateDamage: 10, reward: 10 },
  Ogre: { hp: 320, speed: 1, gateDamage: 25, reward: 24 },
  Troll: { hp: 1235, speed: 0.9, gateDamage: 15, reward: 50 },
}
export type EnemyKind = keyof typeof enemies

function group(kind: EnemyKind, count: number, start: number, interval: number) {
  return Array.from({ length: count }, (_, i) => ({
    kind, tick: Math.round((start + i * interval) * ticksPerSecond),
  }))
}

export const waves = [
  group('Goblin', 6, 0, 2),
  [...group('Goblin', 5, 0, 0.6), ...group('Goblin', 5, 6, 0.6)],
  group('Rider', 6, 0, 1),
  [...group('Ogre', 1, 0, 0), ...group('Goblin', 3, 1, 1),
    ...group('Ogre', 1, 5, 0), ...group('Goblin', 3, 6, 1)],
  [...group('Goblin', 4, 0, 1), ...group('Troll', 1, 5, 0)],
] as const
