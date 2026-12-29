--!strict
-- Координаты клетки начинаются с 1, координата движения вдоль пути — с 0.
export type Cell = { read x: number, read y: number }
export type Map = {
	read width: number,
	read height: number,
	read cellSize: number,
	read rows: { string },
	read path: { Cell },
}

export type TowerKind = "Spring" | "Geyser" | "Catapult" | "Obelisk" | "Brazier"
export type EnemyKind = "Goblin" | "Rider" | "Ogre" | "Troll"
export type Resource = "Coins"
export type Phase = "Preparation" | "Wave" | "Break" | "Victory" | "Defeat"
export type Tower = { id: number, kind: TowerKind, x: number, y: number, level: number, invested: number }

export type Command = {
	matchId: number,
	requestId: number,
	action: "Start" | "Pause" | "Speed" | "Build" | "Upgrade" | "Sell" | "Restart",
	kind: TowerKind?,
	x: number?,
	y: number?,
	towerId: number?,
	level: number?,
	refund: number?,
	paused: boolean?,
	speed: number?,
}

export type Event = {
	matchId: number,
	id: number,
	kind: "Kill" | "Breach" | "WaveEnd" | "GateHit",
	wave: number,
	enemyId: number?,
	enemyKind: EnemyKind?,
}

export type EnemyView = {
	id: number,
	kind: EnemyKind,
	distance: number,
	hp: number,
	maxHp: number,
	status: ("Wet" | "Warm" | "Burning")?,
}
export type RoadView = { surface: "Dry" | "Water" | "Ice", steam: boolean, heated: boolean, iceOrigin: number? }

export type Attack = "Geyser" | "Obelisk" | "Catapult" | "Shard"
export type Effect = {
	tick: number,
	kind: "Shot" | "Hit",
	attack: Attack,
	towerId: number,
	level: number,
	enemyId: number,
	distance: number,
	landsAt: number?,
	damage: number?,
}
export type Ack = { matchId: number, requestId: number, result: string }

export type Snapshot = {
	matchId: number,
	lastRequestId: number,
	tick: number,
	phase: Phase,
	paused: boolean,
	speed: number,
	wave: number,
	breakTicks: number,
	gateHp: number,
	coins: number,
	towers: { Tower },
	enemies: { EnemyView },
	road: { RoadView },
	flights: { Effect },
	effects: { Effect },
	events: { Event },
}

return table.freeze({ currency = "Coins" :: Resource })
