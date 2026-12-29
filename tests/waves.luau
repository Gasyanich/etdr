--!strict
local Clock = require("../src/shared/Clock")
local CrystalDepths = require("../src/shared/CrystalDepths")
local Config = require("../src/shared/WaveConfig")
local Waves = require("../src/shared/Waves")
local dt = 1 / Clock.HZ
local finish = #CrystalDepths.path - 1

local function killMinions(state: Waves.State)
	for _, enemy in state.enemies do
		if enemy.kind ~= "Troll" then
			enemy.hp -= enemy.maxHp
		end
	end
end

local function unexpected(_: Waves.State): ()
	error("Combat must be stopped")
end

-- Подготовка, повтор старта, пауза посреди шага и замедление на одном участке.
local state = Waves.new(1)
assert(#Waves.advance(state, 3600, unexpected) == 0 and state.tick == 0 and #state.enemies == 0)
assert(Waves.setPaused(state, true) and not Waves.start(state))
assert(Waves.setPaused(state, false) and Waves.start(state) and not Waves.start(state))
assert(#state.enemies == 1 and state.wave == 1 and state.enemies[1].distance == 0)
for _, speed in { 0, 1.5, 3, 4, 5, math.huge, 0/0 } do
	assert(not Waves.setSpeed(state, speed) and state.speed == 1)
end
assert(Waves.setSpeed(state, 2))
Waves.advance(state, dt / 4, unexpected)
assert(Waves.setPaused(state, true))
assert(#Waves.advance(state, 3600, unexpected) == 0 and state.enemies[1].distance == 0)
assert(Waves.setPaused(state, false) and state.speed == 2)
Waves.advance(state, dt / 4, function(s)
	s.enemies[1].speedScale = 0.5
end)
local stride = Config.enemies.Goblin.speed * dt
assert(state.tick == 1 and math.abs(state.enemies[1].distance - stride / 2) < 1e-9)
Waves.advance(state, dt / 2)
assert(math.abs(state.enemies[1].distance - 1.5 * stride) < 1e-9)

-- Без обороны по одному прорыву на врага. При обнулении ворот шаги прекращаются.
local loss = Waves.new(2)
assert(Waves.start(loss))
local goblinTicks = math.ceil(finish * Clock.HZ / Config.enemies.Goblin.speed)
assert(#Waves.advance(loss, (goblinTicks - 1) * dt) == 0)
local breach = Waves.advance(loss, dt)
assert(#breach == 1 and breach[1].kind == "Breach" and breach[1].enemyId == 1)
assert(loss.gateHp == Config.gateHp - Config.enemies.Goblin.gateDamage)
local lost = Waves.advance(loss, 1000)
local breached = 1
for i, event in lost do
	assert(event.id == i + 1)
	if event.kind == "Breach" then
		breached += 1
		assert(event.enemyId == breached and event.enemyKind == "Goblin")
	else
		assert(event.kind == "WaveEnd" and event.wave == 1 and breached == 6)
	end
end
assert(loss.phase == "Defeat" and loss.gateHp == 0 and loss.wave == 2)
assert(breached == math.ceil(Config.gateHp / Config.enemies.Goblin.gateDamage))
assert(lost[#lost].kind == "Breach" and #Waves.advance(loss, 10, unexpected) == 0)
assert(not Waves.start(loss) and not Waves.setPaused(loss, true) and not Waves.setSpeed(loss, 2))

-- Нельзя завершить волну, пока не вышел последний враг. Убийство и награда за волну раздельны.
local nextWave = Waves.restart(loss)
assert(Waves.start(nextWave))
local lastSpawn = Config.waves[1][6].tick
local early = Waves.advance(nextWave, lastSpawn * dt, killMinions)
assert(#early == 5 and early[1].id == 1 and nextWave.phase == "Wave" and #nextWave.enemies == 1)
local endEvents = Waves.advance(nextWave, dt, killMinions)
assert(#endEvents == 2 and endEvents[1].kind == "Kill" and endEvents[1].enemyId == 6)
assert(endEvents[2].kind == "WaveEnd" and endEvents[2].enemyId == nil and endEvents[2].wave == 1)
assert(nextWave.breakTicks == Config.breakTicks and not Waves.start(nextWave))
Waves.advance(nextWave, (Config.breakTicks - 1) * dt, killMinions)
assert(nextWave.breakTicks == 1 and nextWave.wave == 1)
assert(Waves.setPaused(nextWave, true))
assert(#Waves.advance(nextWave, 5, unexpected) == 0 and nextWave.breakTicks == 1)
assert(Waves.setPaused(nextWave, false))
assert(#Waves.advance(nextWave, dt, killMinions) == 0)
assert(nextWave.wave == 2 and #nextWave.enemies == 1 and nextWave.enemies[1].id == 7)
assert(nextWave.enemies[1].distance == 0 and not Waves.start(nextWave))

-- Дойти до босса за одинаковое игровое время на разных скоростях.
local function siege(speed: number): Waves.State
	local s = Waves.new(4)
	assert(Waves.setSpeed(s, speed) and Waves.start(s))
	local counts: { [number]: { [string]: number } } = {}
	local eventId = 0
	local combatTicks = 0
	local function combat(current: Waves.State)
		combatTicks += 1
		assert(current.tick == combatTicks)
		killMinions(current)
	end
	for _ = 1, 200 * Clock.HZ do
		for _, event in Waves.advance(s, dt / speed, combat) do
			eventId += 1
			assert(event.id == eventId)
			local byKind: { [string]: number } = counts[event.wave] or {}
			local key = event.enemyKind or event.kind
			byKind[key] = (byKind[key] or 0) + 1
			counts[event.wave] = byKind
			assert(event.kind == "Kill" or event.kind == "WaveEnd")
		end
		if s.wave == 5 and #s.enemies == 1 and s.enemies[1].kind == "Troll" then
			break
		end
	end
	assert(counts[1].Goblin == 6 and counts[2].Goblin == 10 and counts[3].Rider == 6)
	assert(counts[4].Ogre == 2 and counts[4].Goblin == 6 and counts[5].Goblin == 4)
	for wave = 1, 4 do
		assert(counts[wave].WaveEnd == 1)
	end
	assert(not counts[5].WaveEnd and eventId == 38)
	local boss = s.enemies[1]
	assert(boss.id == 35 and boss.kind == "Troll" and boss.distance == 0)
	local ticks = math.ceil(finish * Clock.HZ / Config.enemies.Troll.speed)
	assert(#Waves.advance(s, ticks * dt / speed, combat) == 0)
	assert(boss.distance == finish and s.gateHp == Config.gateHp and s.tick == combatTicks)
	assert(s.phase == "Wave" and s.wave == 5 and #s.enemies == 1)
	return s
end

local normal, fast = siege(1), siege(2)
assert(normal.tick == fast.tick and normal.lastEventId == fast.lastEventId)
local function firstHit(s: Waves.State)
	assert(#Waves.advance(s, (Config.bossInterval - 1) * dt / s.speed) == 0)
	local tick = s.tick
	assert(Waves.setPaused(s, true))
	assert(#Waves.advance(s, 100, unexpected) == 0 and s.tick == tick and s.gateHp == Config.gateHp)
	assert(Waves.setPaused(s, false))
	local hits = Waves.advance(s, dt / s.speed)
	assert(#hits == 1 and hits[1].kind == "GateHit" and hits[1].enemyId == 35)
	assert(s.gateHp == Config.gateHp - Config.enemies.Troll.gateDamage and s.phase == "Wave")
end
firstHit(normal)
firstHit(fast)
assert(normal.tick == fast.tick and normal.gateHp == fast.gateHp)
local hits = Waves.advance(normal, 1000)
assert(#hits == math.ceil(Config.gateHp / Config.enemies.Troll.gateDamage) - 1)
for _, hit in hits do
	assert(hit.kind == "GateHit" and hit.enemyKind == "Troll")
end
assert(normal.phase == "Defeat" and normal.gateHp == 0)

-- Башня добивает босса на шаге следующей атаки. Один большой кадр не пропускает победу.
local due = fast.tick + Config.bossInterval
local savedHp = fast.gateHp
local win = Waves.advance(fast, 100, function(s)
	local enemy = s.enemies[1]
	assert(enemy.kind == "Troll" and enemy.distance == finish)
	if s.tick == due then
		enemy.hp = 0
	end
end)
assert(fast.tick == due and fast.gateHp == savedHp and fast.phase == "Victory")
assert(#win == 2 and win[1].kind == "Kill" and win[1].enemyId == 35 and win[2].kind == "WaveEnd")
assert(win[2].wave == 5 and win[2].id == 41 and #fast.enemies == 0)
assert(#Waves.advance(fast, 3600, unexpected) == 0)

-- Совпадают все события полного матча, даже если на разных скоростях кадры разбиты по-разному.
local function play(speed: number): string
	local s = Waves.new(5)
	assert(Waves.setSpeed(s, speed) and Waves.start(s))
	local trace: { string } = {}
	local function fire(current: Waves.State)
		for _, enemy in current.enemies do
			if enemy.distance >= 5 and enemy.id ~= 1 and current.tick % 5 == 0 then
				enemy.hp -= 10
			end
		end
	end
	for _ = 1, 240 * 30 / speed do
		for _, event in Waves.advance(s, 1 / 30, fire) do
			table.insert(trace, string.format("%d/%d/%s/%d", event.id, event.wave, event.kind, event.enemyId or 0))
		end
	end
	assert(s.phase == "Victory" and s.gateHp == Config.gateHp - Config.enemies.Goblin.gateDamage)
	return table.concat(trace, ",") .. "@" .. s.tick
end
assert(play(1) == play(2))

-- Повтор с результатом и посреди волны не переносит противников, время, паузу и очередь.
for _, old in { fast, normal, nextWave } do
	Waves.advance(old, dt / 2)
	Waves.setPaused(old, true)
	local fresh = Waves.restart(old)
	assert(fresh.matchId == old.matchId + 1 and fresh.phase == "Preparation" and fresh.wave == 0)
	assert(fresh.clock.remainder == 0 and fresh.tick == 0 and fresh.speed == 1 and not fresh.paused)
	assert(fresh.lastEventId == 0 and #fresh.enemies == 0 and fresh.gateHp == Config.gateHp)
	assert(#Waves.advance(fresh, 99, unexpected) == 0 and Waves.start(fresh))
	local newEvent = Waves.advance(fresh, dt, killMinions)
	assert(#newEvent == 1 and newEvent[1].id == 1 and newEvent[1].enemyId == 1)
end
print("waves OK")
