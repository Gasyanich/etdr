--!strict
local Playback = require("../src/shared/Playback")
local Match = require("../src/shared/Match")
local Contracts = require("../src/shared/Contracts")

local function match(speed: number)
	local state = Match.new(1)
	for id, command in {
		{ action = "Speed", speed = speed },
		{ action = "Build", kind = "Catapult", x = 1, y = 7 },
		{ action = "Build", kind = "Catapult", x = 1, y = 9 },
		{ action = "Start" },
	} do
		local raw: any = command
		raw.matchId, raw.requestId = 1, id
		assert(Match.command(state, raw).result == "OK")
	end
	return state
end

-- Сервер шлёт вдвое больше шагов за один интервал на ×2.
for _, speed in {1, 2} do
	local state = match(speed)
	local time = Playback.new()
	Playback.receive(time, Match.snapshot(state))
	assert(Match.advance(state, 0.1))
	local snapshot = Match.snapshot(state)
	Playback.receive(time, snapshot)
	assert(Playback.step(time, 0.05) == 0.5 and time.tick == speed)
	assert(Playback.step(time, 0.05) == 1 and time.tick == snapshot.tick)
	assert(Playback.step(time, 1) == 1 and time.tick == snapshot.tick)

	assert(#snapshot.flights == 2)
	local a, b = snapshot.flights[1], snapshot.flights[2]
	assert(Playback.key(a) ~= Playback.key(b))
	assert(Playback.progress(a, 0) == 0 and Playback.progress(a, 4) == 0.5 and Playback.progress(a, 7) == 1)
	assert(Match.command(state, {matchId = 1, requestId = 5, action = "Pause", paused = true}).result == "OK")
	local before = time.flightTick
	Playback.receive(time, Match.snapshot(state))
	Playback.step(time, 10)
	assert(time.tick == snapshot.tick and time.flightTick == before and time.speed == 0)
end

-- Обелиск выстрелил на шаге 1. После показа 80 мс повторный снимок на
-- шаге 2, а затем пауза не должны вернуть шар с 65% пути на 25%.
local slow = Match.new(1)
assert(Match.command(slow, {matchId=1, requestId=1, action="Build", kind="Obelisk", x=1, y=7}).result == "OK")
assert(Match.command(slow, {matchId=1, requestId=2, action="Start"}).result == "OK")
assert(Match.advance(slow, 0.1))
local packet = Match.snapshot(slow)
local time = Playback.new()
Playback.receive(time, packet)
Playback.step(time, 0.08)
local shot = packet.flights[1]
local shown = Playback.progress(shot, time.flightTick)
assert(packet.tick == 2 and math.abs(shown - 0.65) < 1e-6)
Playback.receive(time, Match.snapshot(slow))
assert(Playback.progress(shot, time.flightTick) == shown)
assert(Match.command(slow, {matchId=1, requestId=3, action="Pause", paused=true}).result == "OK")
Playback.receive(time, Match.snapshot(slow))
Playback.step(time, 1)
assert(Playback.progress(shot, time.flightTick) == shown)
-- При запоздалом следующем пакете старый снаряд сохраняет свою долю пути,
-- а отдельный новый выстрел начинает с нуля.
local another = table.clone(shot)
another.towerId, another.tick, another.landsAt = 2, 3, 7
assert(Playback.progress(shot, 3, shown) == shown and Playback.progress(another, 3, 0) == 0)
assert(Playback.progress(shot, 4, shown) == 0.75)

-- Выстрел на последнем шаге пакета. Следующий снимок на ×2 уже содержит
-- попадание, поэтому огненный шар должен пересечь полпути между ними.
local fast = Match.new(1)
assert(Match.command(fast, {matchId=1, requestId=1, action="Speed", speed=2}).result == "OK")
assert(Match.command(fast, {matchId=1, requestId=2, action="Start"}).result == "OK")
Match.advance(fast, 0.075)
assert(Match.command(fast, {matchId=1, requestId=3, action="Build", kind="Obelisk", x=1, y=7}).result == "OK")
assert(Match.advance(fast, 0.025))
local first = Match.snapshot(fast)
local clock = Playback.new()
Playback.receive(clock, first)
assert(first.tick == first.flights[1].tick)
Playback.step(clock, 0.05)
assert(Playback.progress(first.flights[1], clock.flightTick) == 0.5)
assert(Match.advance(fast, 0.1))
local nextFrame = Match.snapshot(fast)
assert(#nextFrame.flights == 0 and nextFrame.effects[1].kind == "Hit")

-- За длинный кадр оба снаряда уже попали, врага нет. Оба следа сохраняются.
local state = match(2)
state.waves.enemies[1].hp = 16 -- Два попадания по раненой цели.
assert(Match.advance(state, 0.2))
local snap = Match.snapshot(state)
assert(#snap.enemies == 0 and #snap.flights == 0)
local shots, hits = 0, 0
Playback.effects(snap.effects, function(e, short)
	if e.kind == "Shot" then
		shots += 1
		assert(not short)
	else
		hits += 1
		assert(short and e.distance > 0)
	end
end)
assert(shots == 2 and hits == 2)
Playback.effects(Match.snapshot(state).effects, function() error("duplicate") end)

-- Попадания Гейзера чередуются с выстрелами по разным врагам.
-- Нужны два всплеска и ровно один импульс для каждой пары (башня, шаг).
local effects: {Contracts.Effect} = {}
for _, tick in {5, 35} do
	for tower = 1, 2 do
		for enemy = 1, 2 do
			effects[#effects + 1] = {tick=tick, kind="Shot", attack="Geyser", towerId=tower, level=1,
				enemyId=enemy, distance=1, landsAt=tick}
			effects[#effects + 1] = {tick=tick, kind="Hit", attack="Geyser", towerId=tower, level=1,
				enemyId=enemy, distance=1, damage=10}
		end
	end
end
shots, hits = 0, 0
Playback.effects(effects, function(e, short)
	assert(not short)
	if e.kind == "Shot" then shots += 1 else hits += 1 end
end)
assert(shots == 4 and hits == 8)

-- Одиночный выстрел без удара не порождает ни следа до цели, ни попадания.
local calls = 0
Playback.effects({snap.effects[1]}, function(e, short)
	assert(e.kind == "Shot" and not short)
	calls += 1
end)
assert(calls == 1)

-- Четыре гоблина в плотной группе, у каждого статус над полоской.
-- Рядом уже занят прямоугольник отметки уровня башни.
local used: {Playback.Rect} = {{x = 70, bottom = 81, width = 15, height = 5}}
for i = 0, 3 do
	local x, y = Playback.place(used, 70 + i * 7, 81, 13, 16, 600)
	assert(x >= 6.5 and x <= 593.5 and y >= 16)
	for j = 1, #used - 1 do
		local box = used[j]
		assert(math.abs(x - box.x) >= (13 + box.width) / 2 or y <= box.bottom - box.height or y - 16 >= box.bottom)
	end
end

-- У границ экрана при отдалении не обрезать метки пяти мокрых врагов.
for _, x0 in {5, 100, 595} do
	for _, dx in {0, 7} do
		for _, y0 in {16, 120} do
			local slots: {Playback.Rect} = {}
			for i = 0, 4 do
				local x = x0 + (if x0 == 595 then -dx else dx) * i
				local y = y0 + (if dx ~= 0 then 0 elseif y0 == 16 then 5 else -5) * i
				local cx, cy = Playback.place(slots, x, y, 13, 16, 600, 120)
				assert(cx >= 6.5 and cx <= 593.5 and cy >= 16 and cy <= 120)
				for j = 1, #slots - 1 do
					local b = slots[j]
					assert(math.abs(cx - b.x) >= 13 or math.abs(cy - b.bottom) >= 16)
				end
			end
		end
	end
end
for _, scale in {1, 1.25, 1.5, 2, 3.125, 10} do
	local w = Playback.gemSize(scale, 8, 3)
	assert(w > 0 and w * 3 < scale * 8)
end
print("playback OK")
