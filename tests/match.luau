--!strict
local Match = require("../src/shared/Match")
local Contracts = require("../src/shared/Contracts")

type Fields = { [string]: any }
local function send(state: Match.State, fields: Fields, expected: string?)
	local matchId, requestId = state.waves.matchId, state.lastRequestId + 1
	fields.matchId = matchId
	fields.requestId = requestId
	local ack = Match.command(state, fields)
	assert(ack.result == (expected or "OK"), ack.result)
	assert(ack.matchId == matchId and ack.requestId == requestId)
end

-- За первые 10 реальных секунд нет смены фазы даже на ×2. Не теряем
-- остаток при переходе границы отправки внутри кадра.
local function cadence(speed: number, pattern: { number }, repeats: number)
	local clock = Match.new(1)
	assert(not Match.advance(clock, 60.075))
	send(clock, { action = "Speed", speed = speed })
	send(clock, { action = "Start" })
	local sent, lastTick = 0, 0
	for _ = 1, repeats do
		for _, seconds in pattern do
			if Match.advance(clock, seconds) then
				local snap = Match.snapshot(clock)
				assert(snap.tick > lastTick)
				lastTick = snap.tick
				sent += 1
			end
		end
	end
	assert(sent == 100 and lastTick == 200 * speed)
	assert(not Match.advance(clock, 0.075))
	send(clock, { action = "Pause", paused = true })
	assert(not Match.advance(clock, 60.05))
	send(clock, { action = "Pause", paused = false })
	Match.snapshot(clock)
	assert(not Match.advance(clock, 0.024) and Match.advance(clock, 0.001))
	Match.snapshot(clock)
	assert(Match.advance(clock, 0.375))
	Match.snapshot(clock)
	assert(not Match.advance(clock, 0.024) and Match.advance(clock, 0.001))
end
for _, speed in { 1, 2 } do
	cadence(speed, { 1/60 }, 600)
	cadence(speed, { 0.007, 0.011, 0.043, 0.014, 0.008, 0.026, 0.029, 0.050, 0.012 }, 50)
end

-- Сервер принимает только намерения. Отказы, повторы и подмена награды
-- не могут изменить бой, расстановку или баланс.
local state = Match.new(1)
for _, value in { false, 1, "Start", {}, { matchId = {}, requestId = {} } } do
	local ack = Match.command(state, value)
	assert(ack.result == "Invalid" and ack.matchId == 0 and ack.requestId == 0)
end
for _, id in { -1, 0, 0.5, 0/0, math.huge, 2^53 - 1, 2^53 } do
	assert(Match.command(state, { matchId = 1, requestId = id, action = "Start" }).result == "Invalid")
	assert(state.lastRequestId == 0)
end
send(state, { action = "Pause", paused = 1 }, "Invalid")
send(state, { action = "Pause", paused = true, speed = 2 }, "Invalid")
send(state, { action = "Speed", speed = 3 }, "Invalid")
send(state, { action = "Kill", enemyId = 1 }, "Invalid")
send(state, { action = "Start", coins = 1 }, "Invalid")
send(state, { action = "Restart" }, "Closed")
assert(state.waves.phase == "Preparation" and state.economy.coins == 300)
for _ = 1, 10 do
	assert(Match.allowRequest(state))
end
assert(not Match.allowRequest(state))
local limited = { matchId = 1, requestId = state.lastRequestId + 1, action = "Start" }
assert(Match.command(state, limited, true).result == "RateLimited")
Match.advance(state, 0.1)
assert(Match.allowRequest(state) and not Match.allowRequest(state))
assert(Match.command(state, limited).result == "Repeated" and state.waves.phase == "Preparation")
local build = { action = "Build", kind = "Catapult", x = 1, y = 7 }
send(state, build)
assert(Match.command(state, build).result == "Repeated" and state.economy.coins == 180)
send(state, { action = "Start" })
send(state, { action = "Start" }, "Closed")

-- Пауза в полёте. Команды на паузе не повторяют эффекты. Продажа
-- удаляет снаряд и освобождает клетку, повтор не даёт денег.
Match.advance(state, 0.05)
local initial = Match.snapshot(state)
assert(#initial.effects == 1 and #initial.flights == 1 and initial.flights[1].landsAt == 7)
send(state, { action = "Pause", paused = true })
send(state, { action = "Upgrade", towerId = 1, level = 1 })
send(state, { action = "Build", kind = "Spring", x = 2, y = 7 })
Match.advance(state, 30)
local paused = Match.snapshot(state)
assert(paused.tick == 1 and #paused.flights == 1 and paused.flights[1].level == 1)
assert(#paused.effects == 0 and paused.road[1].surface == "Water" and paused.towers[1].level == 2)
assert(initial.towers[1].level == 1 and initial.road[1].surface == "Dry")
send(state, { action = "Sell", towerId = 2, refund = 75 })
local sell = { action = "Sell", towerId = 1, refund = 150 }
send(state, sell)
assert(Match.command(state, sell).result == "Repeated" and state.economy.coins == 225)
send(state, { action = "Pause", paused = false })
Match.advance(state, 0.3)
local sold = Match.snapshot(state)
assert(#sold.flights == 0 and #sold.effects == 0 and sold.enemies[1].hp == 40)
assert(sold.road[1].surface == "Dry" and sold.enemies[1].status == nil)
assert(sold.tick == 7 and sold.enemies[1].distance > initial.enemies[1].distance)
Match.advance(state, 200)
assert(state.waves.phase == "Defeat")
send(state, { action = "Build", x = 1, y = 7, kind = "Spring" }, "Closed")
send(state, { action = "Restart" })
assert(Match.command(state, sell).result == "WrongMatch")
local fresh = Match.snapshot(state)
assert(fresh.matchId == 2 and fresh.lastRequestId == 0 and fresh.phase == "Preparation")
assert(fresh.coins == 300 and fresh.tick == 0 and #fresh.enemies == 0 and #fresh.towers == 0)
assert(#fresh.effects == 0 and #fresh.flights == 0 and #fresh.events == 0)

-- Две глыбы в один момент дают одну награду за погибшего раненого гоблина.
local duel = Match.new(1)
send(duel, { action = "Build", kind = "Catapult", x = 1, y = 7 })
send(duel, { action = "Build", kind = "Catapult", x = 1, y = 9 })
send(duel, { action = "Start" })
duel.waves.enemies[1].hp = 16
Match.advance(duel, 0.35)
local result = Match.snapshot(duel)
assert(#result.events == 1 and result.events[1].kind == "Kill" and result.coins == 68)
assert(#result.effects == 4 and #result.flights == 0 and #Match.snapshot(duel).events == 0)

-- Строительство в полёте. Источник под целью успевает усилить глыбу.
local race = Match.new(1)
send(race, { action = "Build", kind = "Catapult", x = 1, y = 7 })
send(race, { action = "Start" })
Match.advance(race, 0.05)
send(race, { action = "Build", kind = "Spring", x = 1, y = 9 })
assert(race.combat.road[1].surface == "Water")
Match.advance(race, 0.3)
assert(race.economy.coins == 88 and race.combat.road[1].surface == "Ice")

-- Воспроизводимая игра только командами. Решения по снимку при переходе
-- в перерыв. Без прямой записи урона, времени, баланса или фаз.
local function play(speed: number): (Contracts.Snapshot, number)
	local game = Match.new(1)
	send(game, { action = "Build", kind = "Geyser", x = 5, y = 6 })
	send(game, { action = "Build", kind = "Catapult", x = 7, y = 6 })
	send(game, { action = "Upgrade", towerId = 2, level = 1 })
	send(game, { action = "Speed", speed = speed })
	send(game, { action = "Start" })
	local events, effects, kills, waves = 0, 0, 0, 0
	local boss = false
	local previous = 0
	for _ = 1, 5000 do
		Match.advance(game, 0.1)
		local snap = Match.snapshot(game)
		for _, effect in snap.effects do
			assert(effect.tick > previous and effect.tick <= snap.tick)
			effects += 1
		end
		previous = snap.tick
		for _, event in snap.events do
			events += 1
			assert(event.id == events and event.matchId == 1)
			if event.kind == "Kill" then
				kills += 1
				boss = boss or event.enemyKind == "Troll"
			else
				assert(event.kind == "WaveEnd")
				waves += 1
				if event.wave == 1 then
					assert(snap.coins == 108)
					send(game, { action = "Build", kind = "Spring", x = 5, y = 5 })
				elseif event.wave == 2 then
					assert(snap.coins == 148)
					send(game, { action = "Build", kind = "Catapult", x = 8, y = 6 })
				elseif event.wave == 3 then
					assert(snap.coins == 148)
					send(game, { action = "Build", kind = "Catapult", x = 7, y = 7 })
				elseif event.wave == 4 then
					assert(snap.coins == 184)
					send(game, { action = "Build", kind = "Obelisk", x = 30, y = 15 })
					send(game, { action = "Build", kind = "Brazier", x = 28, y = 16 })
				end
			end
		end
		if snap.phase == "Victory" then
			assert(kills == 35 and waves == 5 and boss and snap.gateHp == 100 and snap.coins == 146)
			assert(#snap.flights == 0 and #snap.enemies == 0)
			send(game, { action = "Restart" })
			local restart = Match.snapshot(game)
			assert(restart.matchId == 2 and #restart.effects == 0 and restart.speed == 1)
			return snap, effects
		end
	end
	error("No victory")
end

local normal, count = play(1)
local fast, accelerated = play(2)
assert(normal.tick == fast.tick and count > 0 and count == accelerated)
print("match OK", normal.tick, normal.gateHp, normal.coins, count)
