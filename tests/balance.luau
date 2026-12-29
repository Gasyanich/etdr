--!strict
local Combat = require("../src/shared/Combat")
local Contracts = require("../src/shared/Contracts")
local Match = require("../src/shared/Match")
local Catalog = require("../src/shared/TowerConfig")
local Config = require("../src/shared/WaveConfig")
local Waves = require("../src/shared/Waves")
type Kind = Contracts.TowerKind

-- Одинаковая дорожка и время в зоне обстрела, нет потерь урона
-- из-за гибели слабых целей или перехода на следующего врага.
local function damage(first: Kind): (number, number)
	local combat, waves = Combat.new(), Waves.new(1)
	local towers: { Contracts.Tower } = {}
	local cost = 0
	for id, cell in { {5, 6}, {7, 6}, {8, 6}, {7, 7} } do
		local kind: Kind = if id == 1 then first else "Catapult"
		local price = Catalog.levels[kind][1].price
		cost += price
		table.insert(towers, {id = id, kind = kind, level = 1, invested = price, x = cell[1], y = cell[2]})
	end
	assert(Waves.start(waves))
	waves.wave = #Config.waves
	waves.nextSpawn = #Config.waves[waves.wave] + 1
	local boss = waves.enemies[1]
	boss.kind = "Troll"
	boss.maxHp = Config.enemies.Troll.hp
	boss.hp = boss.maxHp
	Waves.advance(waves, 30, function(s)
		Combat.step(combat, s, towers)
	end)
	assert(boss.hp > 0 and not boss.nextHit)
	return boss.maxHp - boss.hp, cost
end

local dry, dryCost = damage("Catapult")
local wet, wetCost = damage("Geyser")
assert(wetCost <= dryCost and wet > dry)
print("damage / cost", dry, dryCost, wet, wetCost)

-- Покупаем доступные башни до старта и во всех перерывах, соблюдая
-- реальный бюджет. Проверяем одну стихию и две позиции Гейзера.
local function defend(kind: Kind, geyserX: number?): (number, number)
	local state = Match.new(1)
	local function send(fields: { [string]: any })
		fields.matchId, fields.requestId = 1, state.lastRequestId + 1
		assert(Match.command(state, fields).result == "OK")
	end
	local cells = { {5, 6}, {7, 6}, {8, 6}, {7, 7}, {7, 5}, {18, 7}, {18, 9}, {39, 13} }
	local function buy()
		if geyserX then
			if state.waves.wave == 0 then
				send({action = "Build", kind = "Geyser", x = geyserX, y = 6})
				send({action = "Build", kind = kind, x = 7, y = 6})
			elseif state.waves.wave == 1 then
				send({action = "Upgrade", towerId = 1, level = 1})
				send({action = "Upgrade", towerId = 1, level = 2})
			end
			return
		end
		while state.economy.coins >= Catalog.levels[kind][1].price do
			local cell = cells[#state.economy.towers + 1]
			send({action = "Build", kind = kind, x = cell[1], y = cell[2]})
		end
	end
	buy()
	send({action = "Start"})
	local firstBreach = 0
	for _ = 1, 5000 do
		local phase = state.waves.phase
		Match.advance(state, 0.1)
		if firstBreach == 0 and state.waves.gateHp < Config.gateHp then
			firstBreach = state.waves.wave
		end
		if state.waves.phase == "Defeat" then
			return firstBreach, state.waves.wave
		end
		if phase == "Wave" and state.waves.phase == "Break" then
			buy()
		end
	end
	error("Expected defeat")
end

for _, kind in { "Catapult" :: Kind, "Geyser" :: Kind, "Obelisk" :: Kind } do
	local breach, loss = defend(kind, nil)
	assert(breach == 1 and loss < 5)
end
local first, defeat = defend("Catapult", 5)
local apart = defend("Catapult", 38)
assert(apart == 1 and first == 3 and defeat == 4)
print("balance OK")
