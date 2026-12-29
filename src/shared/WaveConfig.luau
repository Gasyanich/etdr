--!strict
local Clock = require("./Clock")
local Contracts = require("./Contracts")

type Kind = Contracts.EnemyKind
type Stats = { hp: number, speed: number, gateDamage: number }
local enemies: { [Kind]: Stats } = {
	Goblin = { hp = 40, speed = 1.5, gateDamage = 10 },
	Rider = { hp = 72, speed = 3, gateDamage = 10 },
	Ogre = { hp = 320, speed = 1, gateDamage = 25 },
	Troll = { hp = 1235, speed = 0.9, gateDamage = 15 },
}

-- Время выхода от начала волны. В конфиге секунды, в симуляции целые шаги.
type Spawn = { tick: number, kind: Kind }
local function group(wave: { Spawn }, kind: Kind, count: number, start: number, interval: number)
	for i = 0, count - 1 do
		local tick = math.round((start + i * interval) * Clock.HZ)
		assert(#wave == 0 or tick >= wave[#wave].tick, "Check spawn order")
		table.insert(wave, { tick = tick, kind = kind })
	end
end

local waves: { { Spawn } } = { {}, {}, {}, {}, {} }
group(waves[1], "Goblin", 6, 0, 2)
group(waves[2], "Goblin", 5, 0, 0.6)
group(waves[2], "Goblin", 5, 6, 0.6)
group(waves[3], "Rider", 6, 0, 1)
group(waves[4], "Ogre", 1, 0, 0)
group(waves[4], "Goblin", 3, 1, 1)
group(waves[4], "Ogre", 1, 5, 0)
group(waves[4], "Goblin", 3, 6, 1)
group(waves[5], "Goblin", 4, 0, 1)
group(waves[5], "Troll", 1, 5, 0)

return table.freeze({
	gateHp = 100,
	breakTicks = 5 * Clock.HZ,
	bossInterval = 2 * Clock.HZ,
	enemies = enemies,
	waves = waves,
})
