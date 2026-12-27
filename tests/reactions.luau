--!strict
local Clock = require("../src/shared/Clock")
local Contracts = require("../src/shared/Contracts")
local Road = require("../src/shared/Road")
local Status = require("../src/shared/Status")
local TowerConfig = require("../src/shared/TowerConfig")
local Waves = require("../src/shared/Waves")
local levels = TowerConfig.levels
local second = Clock.HZ

local path: { Contracts.Cell } = {}
for x = 1, 17 do
	table.insert(path, { x = x, y = 1 })
end

local function tower(kind: Contracts.TowerKind, x: number, level: number?): Contracts.Tower
	return { id = x, x = x, y = 2, kind = kind, level = level or 1, invested = 0 }
end

local function target(): Waves.Enemy
	return { id = 1, kind = "Goblin", hp = 1000, maxHp = 1000, distance = 0, speedScale = 1 }
end

local a = tower("Spring", 3)
local b = tower("Spring", 9)
local bridge = tower("Spring", 6)
local crystal = tower("Crystal", 1)
local brazier = tower("Brazier", 8)
local road = Road.new(path)
local dry = road[17]
assert(Road.atDistance(road, 0) == road[1] and Road.atDistance(road, 0.5) == road[2])
assert(Road.atDistance(road, 16) == dry)

-- Разрыв, заморозка в обоих направлениях, перестройка до начала боя.
Road.refresh(road, { a, b }, 0)
assert(road[1].surface == "Water" and road[5].surface == "Water" and road[6].surface == "Dry")
Road.refresh(road, { crystal, b, a }, 0)
assert(road[5].surface == "Ice" and road[7].surface == "Water")
Road.refresh(road, { crystal, b, a, bridge }, 0)
for i = 1, 11 do
	assert(road[i].surface == "Ice")
end
local before = Road.snapshot(road)
Road.refresh(road, { crystal, b, a }, 0)
assert(road[6].surface == "Dry" and road[7].surface == "Water" and before[7].surface == "Ice")
Road.refresh(road, { crystal }, 0)
assert(road[1].surface == "Dry")
Road.refresh(road, { a, bridge, b, crystal }, 0)
assert(road[11].surface == "Ice")
Road.refresh(road, { a, bridge, b }, 0)
assert(road[11].surface == "Water")

-- На дальнем участке замерзает под мокрым. Глыба не снимает статус, осколок без бонуса.
local enemy = target()
Status.contact(enemy, road[11], 1)
assert(enemy.status == "Wet" and enemy.speedScale == 1)
Road.refresh(road, { a, bridge, b, crystal }, 1)
for tick = 2, 1 + 3 * second do
	Road.advance(road, tick)
	Status.contact(enemy, road[11], tick)
	assert(enemy.speedScale == 0.6 and enemy.status == "Wet")
end
assert(Status.hit(enemy, "Catapult", levels.Catapult[1], 61) == 30)
assert(Status.hit(enemy, "Catapult", levels.Catapult[3], 61) == 52)
assert(Status.hit(enemy, "Shard", levels.Catapult[3], 61) == 8)
Status.contact(enemy, road[11], 62)
assert(not enemy.status and enemy.speedScale == 0.6)
assert(Status.hit(enemy, "Catapult", levels.Catapult[3], 62) == 26)
Status.contact(enemy, dry, 63)
assert(enemy.speedScale == 1)

-- Перекрытия третьего уровня усиливают только внутри радиуса и один раз.
Road.refresh(road, { a, bridge, b, tower("Crystal", 1, 3), tower("Crystal", 2, 3) }, 63)
enemy = target()
Status.contact(enemy, road[6], 64)
assert(enemy.speedScale == 0.48 and not enemy.status)
Status.contact(enemy, road[7], 65)
assert(enemy.speedScale == 0.6)
Road.refresh(road, { tower("Spring", 1, 3), tower("Spring", 2, 3), b }, 65)
Status.contact(enemy, road[5], 66)
assert(enemy.status == "Wet" and enemy.statusUntil == 67 + 4 * second)
Status.hit(enemy, "Geyser", levels.Geyser[1], 66)
assert(enemy.statusUntil == 67 + 4 * second)
Status.contact(enemy, road[7], 67)
assert(enemy.statusUntil == 68 + 3 * second)
Status.contact(enemy, dry, 68)
assert(enemy.status == "Wet")
Status.contact(enemy, dry, 68 + 3 * second)
assert(not enemy.status)

-- Локальное таяние. Пересчёт и дубликат нагрева не пропускают жидкую фазу.
road = Road.new(path)
Road.refresh(road, { a, b, bridge, crystal }, 0)
Road.refresh(road, { a, b, bridge, crystal, brazier }, 0)
local fields = { a, b, bridge, crystal, brazier, tower("Brazier", 7) }
for tick = 0, second - 1 do
	Road.refresh(road, fields, tick)
	assert(road[6].surface == "Water" and road[6].heated and not road[6].steam)
	assert(road[4].surface == "Ice" and road[11].surface == "Ice")
end
enemy = target()
Status.contact(enemy, road[6], second - 1)
assert(enemy.status == "Wet" and enemy.speedScale == 1)
Road.advance(road, second)
Status.contact(enemy, road[6], second)
assert(road[6].steam and road[6].surface == "Dry" and enemy.status == "Warm")
assert(road[4].surface == "Ice" and road[11].surface == "Water")
for tick = second, 10 * second do
	Road.refresh(road, fields, tick)
	assert(road[6].surface == "Dry" and road[6].steam == (tick < 3 * second))
end
Road.refresh(road, { a, b, bridge, crystal }, 10 * second)
assert(road[6].surface == "Ice" and road[11].surface == "Ice")

-- Продажа до второго шага отменяет испарение. Повторный запуск без следов.
local heater = tower("Brazier", 4)
for _, retained in { { a, crystal }, { crystal, heater } } do
	road = Road.new(path)
	Road.refresh(road, { a, crystal }, 0)
	Road.refresh(road, { a, crystal, heater }, 0)
	assert(road[3].surface == "Water")
	Road.refresh(road, retained, 1)
	Road.advance(road, second)
	assert(not road[3].steam and road[3].surface == (if retained[1] == a then "Ice" else "Dry"))
end

-- Расширение каждого поля на втором уровне, включая заморозку всей лужи при касании края.
road = Road.new(path)
for _, kind in { "Spring" :: Contracts.TowerKind, "Brazier" :: Contracts.TowerKind, "Crystal" :: Contracts.TowerKind } do
	local expanding = tower(kind, 4)
	local towers = if kind == "Crystal" then { expanding, b } else { expanding }
	Road.refresh(road, towers, 0)
	assert(not road[7].heated and road[7].surface == (if kind == "Crystal" then "Water" else "Dry"))
	expanding.level = 2
	Road.refresh(road, towers, 0)
	if kind == "Crystal" then
		assert(road[7].surface == "Ice" and road[11].surface == "Ice")
	elseif kind == "Brazier" then
		assert(road[7].heated and not road[8].heated)
	else
		assert(road[7].surface == "Water" and road[8].surface == "Dry")
	end
end

-- Пар доживает и над сухой дорогой, и над новой поверхностью. Никаких статусов от облака.
road = Road.new(path)
Road.refresh(road, { b }, 0)
Road.refresh(road, { b, brazier }, 0)
assert(road[10].steam and not road[11].steam and road[11].surface == "Water")
Road.refresh(road, {}, 0)
enemy = target()
Status.contact(enemy, road[10], 1)
assert(road[10].steam and not enemy.status and enemy.hp == 1000 and enemy.speedScale == 1)
Road.refresh(road, { b }, 1)
assert(road[10].steam and road[10].surface == "Water")
Road.advance(road, 2 * second)
assert(not road[10].steam)
road = Road.new(path)
Road.refresh(road, { brazier, tower("Crystal", 10), b }, 0)
assert(road[10].surface == "Dry" and road[10].steam and road[11].surface == "Ice")

-- Два входа, повторный поджог и периодический урон без сброса ближайшего удара.
road = Road.new(path)
Road.refresh(road, { brazier }, 0)
enemy = target()
Status.contact(enemy, road[7], 1)
assert(enemy.status == "Warm" and enemy.statusUntil == 61)
Road.refresh(road, { tower("Brazier", 8, 3), tower("Brazier", 7, 3) }, 1)
Status.contact(enemy, road[8], 2)
assert(enemy.status == "Warm" and enemy.statusUntil == 61)
Status.contact(enemy, dry, 3)
Status.contact(enemy, road[8], 4)
assert(enemy.status == "Burning")
for tick = 5, 85 do
	Status.contact(enemy, road[8], tick)
	if tick == 24 then
		assert(Status.hit(enemy, "Obelisk", levels.Obelisk[1], tick) == 14)
	end
	assert(Status.finish(enemy, tick) == (if tick % second == 4 then 4 else 0))
end
assert(not enemy.status and enemy.hp == 970)
Status.contact(enemy, dry, 86)
Status.contact(enemy, road[8], 87)
assert(enemy.status == "Warm" and enemy.statusUntil == 167)
Status.contact(enemy, road[8], 167)
assert(not enemy.status)

-- Поджог между ударами продлевает значок до шага 85, урон заканчивается на шаге 81.
enemy = target()
for tick = 1, 101 do
	Status.contact(enemy, dry, tick)
	if tick == 1 or tick == 25 then
		assert(Status.hit(enemy, "Obelisk", levels.Obelisk[1], tick) == 14)
	end
	local due = tick == 21 or tick == 41 or tick == 61 or tick == 81
	assert(Status.finish(enemy, tick) == (if due then 4 else 0))
	assert(enemy.status == (if tick < 85 then "Burning" else nil))
end
assert(enemy.hp == 956 and not enemy.statusUntil and not enemy.nextBurn)

-- Урон до смены статуса, обратный порядок и тушение на шаге горения.
local function hit(e: Waves.Enemy, kind: "Obelisk" | "Geyser", tick: number): number
	return Status.hit(e, kind, levels[kind][1], tick)
end
enemy = target()
Status.contact(enemy, road[8], 1)
assert(hit(enemy, "Geyser", 1) == 8 and enemy.status == "Wet")
assert(hit(enemy, "Obelisk", 1) == 14 and enemy.status == "Warm")
assert(Status.hit(enemy, "Catapult", levels.Catapult[1], 1) == 20)
assert(hit(enemy, "Obelisk", 1) == 18 and enemy.status == "Burning")
assert(hit(enemy, "Geyser", 21) == 10 and enemy.status == "Wet")
assert(Status.finish(enemy, 21) == 0 and not road[8].steam)
assert(Status.finish(enemy, 41) == 0 and enemy.nextBurn == nil)
enemy = target()
assert(hit(enemy, "Obelisk", 1) == 14 and enemy.status == "Burning")
Road.refresh(road, { b }, 1)
Status.contact(enemy, road[8], 21)
assert(Status.finish(enemy, 21) == 0 and enemy.status == "Wet" and not road[8].steam)
enemy.hp = 2
assert(hit(enemy, "Geyser", 21) == 2 and hit(enemy, "Obelisk", 21) == 0)

-- Реальные часы волн. Смена покрытия на паузе не тратит время статусов и таяния.
local waves = Waves.new(1)
local function combat(state: Waves.State)
	Road.advance(road, state.tick)
	for _, e in state.enemies do
		Status.contact(e, Road.atDistance(road, e.distance), state.tick)
		Status.finish(e, state.tick)
	end
end
road = Road.new(path)
Road.refresh(road, { a }, 0)
assert(Waves.start(waves))
Waves.advance(waves, 1 / second, combat)
enemy = waves.enemies[1]
assert(enemy.status == "Wet" and Waves.setPaused(waves, true))
Road.refresh(road, { a, crystal }, waves.tick)
Road.refresh(road, { a, crystal, tower("Brazier", 2) }, waves.tick)
Waves.advance(waves, 30, combat)
assert(waves.tick == 1 and enemy.status == "Wet" and enemy.statusUntil == 62)
assert(road[1].surface == "Water" and not road[1].steam)
assert(Waves.setPaused(waves, false) and Waves.setSpeed(waves, 2))
Waves.advance(waves, 0.5, combat)
assert(waves.tick == 21 and road[1].steam and enemy.status == "Warm")
print("reactions OK")
