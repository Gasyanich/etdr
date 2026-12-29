--!strict
local Contracts = require("../src/shared/Contracts")
local Clock = require("../src/shared/Clock")
local Economy = require("../src/shared/Economy")
local Catalog = require("../src/shared/TowerConfig")
local Range = require("../src/shared/Range")
local Waves = require("../src/shared/Waves")
local Map = require("../src/shared/CrystalDepths")

local function build(id: number, kind: Contracts.TowerKind, x: number, y: number): Contracts.Command
	return { matchId = 1, requestId = id, action = "Build", kind = kind, x = x, y = y }
end

local function upgrade(id: number, towerId: number, level: number): Contracts.Command
	return { matchId = 1, requestId = id, action = "Upgrade", towerId = towerId, level = level }
end

local function sell(id: number, towerId: number, refund: number): Contracts.Command
	return { matchId = 1, requestId = id, action = "Sell", towerId = towerId, refund = refund }
end

-- Сервер и предпросмотр согласны по всем клеткам. В том числе мост, вход и ворота.
local prep = Waves.new(1)
for y, row in Map.rows do
	for x = 1, #row do
		local state = Economy.new(1)
		local expected = if string.sub(row, x, x) == "." then "OK" else "Blocked"
		assert(Economy.placement(state.towers, x, y) == expected)
		assert(Economy.command(state, prep, build(1, "Spring", x, y)) == expected)
		if expected == "OK" then
			assert(Economy.command(state, prep, build(2, "Brazier", x, y)) == "Occupied")
			assert(state.coins == 200 and #state.towers == 1)
		else
			assert(state.coins == 300 and #state.towers == 0)
		end
	end
end

-- Поле касается края квадрата, выстрел требует попадания точки в круг.
assert(Range.touchesCell(7, 5, 1.5, 7, 7) and not Range.contains(7, 5, 1.5, 7, 7))
assert(Range.contains(7, 5, 2, 7, 7) and not Range.contains(7, 5, 2, 7, 7.01))
assert(not Range.touchesCell(7, 5, 2, 9, 7))

-- Огр касается края круга только на повороте. Сто шагов по 0,05 клетки
-- накапливают погрешность, из-за которой выстрел раньше пропускался.
local turn = Waves.new(1)
assert(Waves.start(turn))
for _ = 1, 120 * Clock.HZ do
	if turn.wave == 4 then
		break
	end
	Waves.advance(turn, 1 / Clock.HZ, function(s)
		for _, enemy in s.enemies do
			enemy.hp = 0
		end
	end)
end
local ogre = turn.enemies[1]
assert(ogre.kind == "Ogre" and ogre.distance == 0)
Waves.advance(turn, 5)
local corner = Map.atDistance(ogre.distance)
assert(math.abs(corner.x - 6) < 1e-10 and math.abs(corner.y - 8) < 1e-10)
assert(Range.contains(9, 8, 3, corner.x, corner.y))
assert(not Range.contains(9, 8, 3, 6 - 1e-8, 8))

-- Все 15 цен, эффектов и границ уровня. Одна башня меняется независимо от остальных.
assert(#Catalog.order == 5)
local seen: { [Contracts.TowerKind]: boolean } = {}
for _, kind in Catalog.order do
	local levels = Catalog.levels[kind]
	assert(not seen[kind] and #levels == 3 and Catalog.names[kind] ~= "")
	seen[kind] = true
	local state = Economy.new(1)
	state.coins = 1000
	assert(Economy.command(state, prep, build(1, kind, 7, 5)) == "OK")
	assert(Economy.command(state, prep, build(2, kind, 7, 6)) == "OK")
	local invested = 0
	for i, level in levels do
		if i > 1 then
			assert(Economy.command(state, prep, upgrade(i + 1, 1, i - 1)) == "OK")
		end
		assert(level.price > 0 and level.price % 1 == 0 and level.description ~= "" and level.radius > 0)
		invested += level.price
		local a, b = state.towers[1], state.towers[2]
		assert(a.kind == kind and a.level == i and a.invested == invested)
		assert(b.kind == kind and b.level == 1 and b.invested == levels[1].price)
		assert(state.coins == 1000 - invested - b.invested)
		if kind == "Spring" or kind == "Brazier" then
			assert(Range.touchesCell(7, 5, level.radius, 8 + i, 4))
			assert(not Range.touchesCell(7, 5, level.radius, 9 + i, 4))
			assert((level.bonusTicks > 0) == (i == 3))
		else
			assert(level.damage > 0 and level.intervalTicks > 0)
			assert((level.flightTicks > 0) == (kind ~= "Geyser"))
			if kind == "Catapult" then
				assert(level.wetMultiplier > 1 and (level.splashDamage > 0 and level.splashRadius > 0) == (i > 1))
				assert(levels[3].wetMultiplier > levels[2].wetMultiplier and levels[3].damage > levels[2].damage)
			else
				assert(levels[2].intervalTicks < levels[1].intervalTicks and levels[3].radius > levels[2].radius)
				assert(if kind == "Obelisk" then levels[3].targets == 2 else levels[3].damage > levels[2].damage)
			end
		end
	end
	local balance = state.coins
	assert(Economy.command(state, prep, upgrade(5, 1, 3)) == "MaxLevel")
	assert(state.coins == balance and state.towers[1].level == 3)
end

-- Пауза не меняет фазу и ставку. Устаревший возврат требует нового подтверждения.
for _, phase in { "Preparation", "Wave", "Break" } do
	for _, paused in { false, true } do
		local state, match = Economy.new(1), Waves.new(1)
		if phase ~= "Preparation" then
			assert(Waves.start(match))
			if phase == "Break" then
				Waves.advance(match, 11, function(s)
					for _, enemy in s.enemies do
						enemy.hp = 0
					end
				end)
			end
		end
		assert(match.phase == phase and Waves.setPaused(match, paused))
		assert(Economy.command(state, match, build(1, "Spring", 7, 5)) == "OK")
		assert(Economy.command(state, match, upgrade(2, 1, 1)) == "OK")
		assert(Economy.command(state, match, upgrade(2, 1, 2)) == "Repeated")
		assert(Economy.command(state, match, upgrade(3, 1, 1)) == "Changed")
		assert(Economy.command(state, match, upgrade(4, 1, 2)) == "OK")
		local refund = if phase == "Preparation" then 200 else 150
		assert(Economy.refund(state.towers[1], match.phase) == refund)
		assert(Economy.command(state, match, sell(5, 1, 350 - refund)) == "Changed")
		assert(state.coins == 100 and state.towers[1].invested == 200)
		assert(Economy.command(state, match, sell(6, 1, refund)) == "OK")
		assert(Economy.command(state, match, sell(6, 1, refund)) == "Repeated")
		assert(Economy.command(state, match, sell(7, 1, refund)) == "Missing")
		assert(state.coins == 100 + refund and #state.towers == 0 and match.paused == paused)
		assert(Economy.command(state, match, build(8, "Brazier", 7, 5)) == "OK")
		assert(state.towers[1].id == 2 and Economy.command(state, match, upgrade(9, 1, 1)) == "Missing")
	end
end

-- Не хватает одной монеты. Повтор старого запроса после пополнения также отклонён.
local poor = Economy.new(1)
poor.coins = 99
assert(Economy.command(poor, prep, build(1, "Spring", 7, 5)) == "Insufficient")
assert(poor.coins == 99 and #poor.towers == 0)
poor.coins += 1
assert(Economy.command(poor, prep, build(1, "Spring", 7, 5)) == "Repeated")
assert(Economy.command(poor, prep, build(2, "Spring", 7, 5)) == "OK" and poor.coins == 0)
poor.coins = 39
assert(Economy.command(poor, prep, upgrade(3, 1, 1)) == "Insufficient")
assert(poor.coins == 39 and poor.towers[1].invested == 100 and poor.towers[1].level == 1)
poor.coins += 1
assert(Economy.command(poor, prep, upgrade(3, 1, 1)) == "Repeated")
assert(Economy.command(poor, prep, upgrade(4, 1, 1)) == "OK" and poor.coins == 0)
assert(Economy.refund({ id = 1, kind = "Spring", level = 1, x = 7, y = 5, invested = 101 }, "Wave") == 75)

-- Общий кошелёк на три башни. Меню открыли до старта, продажу подтвердили в бою.
local combo, started = Economy.new(1), Waves.new(1)
assert(Economy.command(combo, started, build(1, "Spring", 7, 5)) == "OK")
assert(Economy.command(combo, started, build(2, "Brazier", 7, 6)) == "OK")
assert(Economy.command(combo, started, build(3, "Catapult", 7, 7)) == "OK" and combo.coins == 0)
local quoted = Economy.refund(combo.towers[1], started.phase)
assert(Waves.start(started))
assert(Economy.command(combo, started, sell(4, 1, quoted)) == "Changed" and combo.coins == 0)
assert(Economy.command(combo, started, sell(4, 1, 75)) == "Repeated")
assert(Economy.command(combo, started, sell(5, 1, 75)) == "OK" and combo.coins == 75)
assert(Economy.command(combo, started, build(1, "Spring", 7, 5)) == "Repeated")

-- Недоверенные поля, нечисловые координаты, NaN, бесконечность, границы.
local invalid = Economy.new(1)
assert(Economy.command(invalid, prep, nil) == "Invalid")
assert(Economy.command(invalid, prep, "Build") == "Invalid")
for _, id in { -1, 0, 0.1, 2^53, 0/0, math.huge } do
	assert(Economy.command(invalid, prep, build(id, "Spring", 7, 5)) == "Invalid")
end
local bad: { any } = {
	{ action = "Build", x = 7, y = 5, kind = "Crystal" },
	{ action = "Build", x = 7, y = 5, kind = "Spring", price = 0 },
	{ action = "Build", x = 7, y = 5, kind = "Other" },
	{ action = "Build", x = "7", y = 5, kind = "Spring" },
	{ action = "Build", x = 7, y = {}, kind = "Spring" },
	{ action = "Build", x = 7, y = 5, kind = {} },
	{ action = "Kill", enemyId = 1 },
	{ action = "Sell", towerId = 0/0 },
	{ action = {} }, {},
}
for _, x in { 0, -1, Map.width + 1, 7.5, 0/0, math.huge } do
	table.insert(bad, build(1, "Spring", x, 5))
	table.insert(bad, build(1, "Spring", 7, x))
end
table.insert(bad, build(1, "Spring", 7, Map.height + 1))
for i, command in bad do
	command.requestId, command.matchId = i, 1
	assert(Economy.command(invalid, prep, command) ~= "OK")
	assert(Economy.command(invalid, prep, build(i, "Spring", 7, 5)) == "Repeated")
end
assert(invalid.coins == 300 and #invalid.towers == 0)

-- Невозможные события не расходуют номер настоящей награды.
local reward = Economy.new(1)
local checkEvent: Contracts.Event = { matchId = 1, id = 1, wave = 1, kind = "Kill", enemyId = 1, enemyKind = "Troll" }
assert(Economy.reward(reward, checkEvent) == 0)
checkEvent.enemyKind = "Goblin"
checkEvent.wave = 2
assert(Economy.reward(reward, checkEvent) == 0)
checkEvent.wave = 1
assert(Economy.reward(reward, checkEvent) == 8)
checkEvent.enemyId = 2
assert(Economy.reward(reward, checkEvent) == 0 and reward.coins == 308)

-- Настоящие волны с управляемым уроном, повтор событий и новая попытка.
for _, win in { false, true } do
	local match, state = Waves.new(1), Economy.new(1)
	assert(Waves.start(match))
	local events = Waves.advance(match, 1000, function(s)
		if win then
			for _, enemy in s.enemies do
				enemy.hp = 0
			end
		end
	end)
	for _, event in events do
		assert(event.matchId == 1)
		local amount = Economy.reward(state, event)
		assert((amount > 0) == (event.kind == "Kill" or event.kind == "WaveEnd"))
		assert(Economy.reward(state, event) == 0)
		local duplicate = table.clone(event)
		duplicate.id += 100
		assert(Economy.reward(state, duplicate) == 0)
	end
	assert(state.coins == (if win then 966 else 360))
	assert(Economy.command(state, match, build(1, "Spring", 7, 5)) == "Closed")
	local nextMatch = Waves.restart(match)
	local fresh = Economy.new(nextMatch.matchId)
	for _, event in events do
		assert(Economy.reward(fresh, event) == 0)
	end
	assert(fresh.coins == 300 and #fresh.towers == 0)
	local command = build(1, "Spring", 7, 5)
	assert(Economy.command(fresh, nextMatch, command) == "WrongMatch")
	command.matchId = nextMatch.matchId
	assert(Economy.command(fresh, match, command) == "WrongMatch")
	assert(Economy.command(fresh, nextMatch, command) == "OK")
end
print("economy OK")
