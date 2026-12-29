--!strict
local Combat = require("../src/shared/Combat")
local Contracts = require("../src/shared/Contracts")
local Road = require("../src/shared/Road")
local Match = require("../src/shared/Match")
local Waves = require("../src/shared/Waves")

-- Три уровня каждого поля на реальном маршруте. Проверяем покрытие после
-- покупки и немедленное снятие поля при продаже до старта.
for _, kind in { "Spring", "Brazier" } do
	local state = Match.new(1)
	local function command(fields: { [string]: any })
		fields.matchId = 1
		fields.requestId = state.lastRequestId + 1
		assert(Match.command(state, fields).result == "OK")
	end
	command({ action = "Build", kind = kind, x = 7, y = 5 })
	local id = state.economy.lastTowerId
	for level = 1, 3 do
		if level > 1 then
			command({ action = "Upgrade", towerId = id, level = level - 1 })
		end
		local road = state.combat.road
		local outer, beyond = road[12 + level], road[13 + level]
		local bonus = if level == 3 then 20 else 0
		if kind == "Spring" then
			assert(outer.surface == "Water" and outer.waterBonus == bonus and beyond.surface == "Dry")
		elseif kind == "Brazier" then
			assert(outer.heated and outer.heatBonus == bonus and not beyond.heated)
		end
	end
	command({ action = "Sell", towerId = id, refund = state.economy.towers[id].invested })
	local snap = Match.snapshot(state)
	assert(not snap.road[15].heated and snap.road[15].surface == "Dry")
end

local function enemy(id: number, distance: number): Waves.Enemy
	return { id = id, distance = distance, kind = "Ogre", hp = 160, maxHp = 160, speedScale = 1 }
end

local function tower(id: number, kind: Contracts.TowerKind, level: number): Contracts.Tower
	return { id = id, kind = kind, x = 1, y = 7, level = level, invested = 0 }
end

-- Прямая атака по точкам на первой прямой, без движения. Проверяем границы
-- залпа, таймер полёта, перезарядку, урон и осколки всех уровней.
local function volley(kind: Contracts.TowerKind, level: number, interval: number)
	local state, waves = Combat.new(), Waves.new(1)
	local towers = { tower(1, kind, level) }
	local a, b, c = enemy(1, 1.5), enemy(2, 2.5), enemy(3, 3.5)
	waves.enemies = { a, b, c }
	for tick = 1, interval + 1 do
		waves.tick = tick
		Combat.step(state, waves, towers)
		if tick == 1 and kind == "Geyser" then
			assert(a.hp == (if level == 3 then 157 else 158) and b.hp == a.hp)
			assert(c.hp == (if level == 3 then 157 else 160) and b.status == "Wet")
		elseif kind == "Catapult" and tick <= 6 then
			assert(c.hp == 160)
		elseif kind == "Catapult" and tick == 7 then
			assert(c.hp == (if level == 3 then 150 else 152))
			assert(b.hp == (if level == 1 then 160 else 156) and a.hp == 160)
		elseif kind == "Obelisk" and tick <= 4 then
			assert(b.hp == 160 and c.hp == 160)
		elseif kind == "Obelisk" and tick == 5 then
			assert(a.hp == 160 and b.hp == 157 and b.status == "Burning")
			assert(c.hp == (if level == 3 then 157 else 160))
		end
		assert(state.lastShot[1] == (if tick <= interval then 1 else interval + 1))
	end
end

for level = 1, 3 do
	volley("Geyser", level, if level == 1 then 30 else 20)
	volley("Catapult", level, 30)
	volley("Obelisk", level, if level == 1 then 24 else 18)
end

-- Статус в момент попадания, а уровень при выстреле. Совпадающие
-- воздействия зависят от порядка башен, включая мгновенную атаку.
local function simultaneous(waterId: number, killFirst: boolean): number
	local state, waves = Combat.new(), Waves.new(1)
	local ice = tower(if waterId == 1 then 2 else 1, "Catapult", 1)
	local water = tower(waterId, "Geyser", 1)
	local target, neighbor = enemy(1, 2), enemy(2, 2)
	waves.enemies = { neighbor, target }
	waves.tick = 1
	Combat.step(state, waves, { ice })
	assert(state.effects[1].enemyId == target.id)
	ice.level = 3
	target.distance = 2.2
	if killFirst then
		target.hp = 2
	end
	waves.tick = 7
	local towers = if waterId == 1 then { water, ice } elseif waterId == 2 then { ice, water } else { ice }
	Combat.step(state, waves, towers)
	assert(state.road[3].surface == "Dry" and not state.road[3].steam)
	assert(neighbor.hp == (if waterId == 0 then 160 else 158))
	assert(#state.effects == (if killFirst then 5 elseif waterId == 0 then 2 else 6))
	return target.hp
end

assert(simultaneous(1, false) == 118)
assert(simultaneous(2, false) == 150)
assert(simultaneous(0, false) == 152)
assert(simultaneous(1, true) == 0)

-- Снятие полёта при гибели или прорыве до попадания. Осколки
-- не задевают соседа. Живую цель снаряд догоняет и за границей круга.
for _, mode in { "gone", "dead", "outside" } do
	local state, waves = Combat.new(), Waves.new(1)
	local towers = { tower(1, "Catapult", 3) }
	local target, neighbor = enemy(1, 3.5), enemy(2, 3)
	waves.enemies = { target, neighbor }
	waves.tick = 1
	Combat.step(state, waves, towers)
	if mode == "gone" then
		table.remove(waves.enemies, 1)
	elseif mode == "dead" then
		target.hp = 0
	else
		target.distance = 4.2
	end
	Combat.prune(state, waves)
	assert((state.flying[1] ~= nil) == (mode == "outside"))
	waves.tick = 7
	Combat.step(state, waves, towers)
	if mode == "outside" then
		assert(target.hp == 150 and neighbor.hp == 156)
	else
		assert(#state.effects == 1 and neighbor.hp == 160)
	end
end
-- Катапульта стреляет до разлива. При попадании важна новая позиция,
-- даже если удар смертельный. Сосед вне дальности успевает замедлиться.
for _, onWater in { true, false } do
	local state, waves = Combat.new(), Waves.new(1)
	local catapult, spring = tower(1, "Catapult", 1), tower(2, "Spring", 1)
	spring.x = 5
	local target, neighbor = enemy(1, 0), enemy(2, 5)
	target.hp = 40
	waves.enemies = { target, neighbor }
	waves.tick = 1
	Combat.step(state, waves, { catapult })
	Road.refresh(state.road, { spring, catapult }, 6)
	assert(state.road[3].surface == "Water")
	target.distance = if onWater then 1.5 else 1.49
	waves.tick = 7
	Combat.step(state, waves, { catapult, spring })
	assert(neighbor.status == "Wet")
	if onWater then
		assert(target.hp == 0 and neighbor.speedScale == 0.6)
		assert(state.road[6].surface == "Ice" and Road.snapshot(state.road)[6].iceOrigin == 3)
		Road.refresh(state.road, { spring }, 8)
		assert(state.road[6].surface == "Ice")
	else
		assert(target.hp == 32 and neighbor.speedScale == 1 and state.road[6].surface == "Water")
	end
end
print("combat OK")
