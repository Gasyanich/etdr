--!strict
-- Сценарии из docs/playtest/walkthrough.md. Только выбор, команды и полученные снимки.
local Contracts = require("../src/shared/Contracts")
local Controls = require("../src/shared/Controls")
local Match = require("../src/shared/Match")

local server = Match.new(1)
local ui = Controls.new(Match.snapshot(server))
local frames = 0

local function press(action: string)
	local cmd = assert(Controls.command(ui, action), action)
	local ack = Match.command(server, cmd, not Match.allowRequest(server))
	assert(ack.result == "OK", ack.result)
	local snapshot = Match.snapshot(server)
	if action == "Restart" then
		assert(snapshot.matchId == ui.snapshot.matchId + 1)
		ui = Controls.new(snapshot)
		frames = 0
		assert(snapshot.phase == "Preparation" and snapshot.wave == 0 and snapshot.tick == 0)
		assert(snapshot.gateHp == 100 and snapshot.coins == 300 and snapshot.speed == 1 and not snapshot.paused)
		assert(#snapshot.enemies + #snapshot.towers + #snapshot.effects + #snapshot.events + #snapshot.flights == 0)
		assert(ui.requestId == 0 and not ui.cell and not ui.kind and not ui.pending)
		for _, cell in snapshot.road do
			assert(cell.surface == "Dry" and not cell.steam and not cell.heated)
		end
	else
		assert(Controls.receive(ui, snapshot, ack) and not ui.pending)
	end
end

local function waitFor(ready: (Contracts.Snapshot) -> boolean): Contracts.Snapshot
	for _ = 1, 120 * 60 do
		frames += 1
		if Match.advance(server, 1 / 60) then
			local s = Match.snapshot(server)
			assert(Controls.receive(ui, s, nil))
			if ready(s) then
				return s
			end
			assert(not Controls.ended(s), s.phase)
		end
	end
	error("Timed out")
end

local function build(kind: Contracts.TowerKind, x: number, y: number, balance: number)
	assert(not ui.kind and not Controls.tower(ui))
	Controls.choose(ui, kind)
	Controls.select(ui, { x = x, y = y })
	press("Build")
	assert(ui.snapshot.coins == balance)
end

local function pause()
	press("Pause")
	assert(ui.snapshot.paused and not Match.advance(server, 30))
end

local function resume(before: Contracts.Snapshot)
	Controls.clear(ui)
	press("Pause")
	local s = ui.snapshot
	assert(not s.paused and s.tick == before.tick and s.breakTicks == before.breakTicks)
	assert(s.phase == before.phase and s.gateHp == before.gateHp and s.speed == before.speed)
end

local function defend(speed: number, siege: boolean)
	build("Geyser", 5, 6, 200)
	build("Catapult", 7, 6, 80)
	build("Crystal", 7, 5, 0)
	if speed == 2 then
		press("Speed")
	end
	press("Start")
	assert(ui.snapshot.speed == speed)
	for wave, tick in { 241, 636, 880, 1198 } do
		local interval = waitFor(function(s) return s.phase == "Break" end)
		assert(interval.wave == wave and interval.tick == tick and interval.breakTicks == 100)
		assert(interval.gateHp == 100)
		pause()
		if wave == 1 then
			assert(interval.coins == 108)
			build("Spring", 5, 5, 8)
			assert(ui.snapshot.road[8].surface == "Ice")
		elseif wave == 2 then
			assert(interval.coins == 148)
			Controls.select(ui, { x = 5, y = 6 })
			press("Upgrade")
			assert(ui.snapshot.coins == 88)
			press("Upgrade")
			assert(ui.snapshot.coins == 8)
		elseif wave == 3 then
			assert(interval.coins == 128)
			if not siege then
				build("Obelisk", 18, 9, 28)
			end
		elseif siege then
			assert(interval.coins == 284)
		else
			assert(interval.coins == 184)
			build("Brazier", 18, 7, 104)
			Controls.select(ui, { x = 7, y = 6 })
			press("Upgrade")
			assert(ui.snapshot.coins == 24)
		end
		resume(interval)
		local nextWave = waitFor(function(s) return s.phase == "Wave" end)
		assert(nextWave.wave == wave + 1 and nextWave.tick == tick + 100)
	end

	if siege then
		local hit = waitFor(function(s) return s.gateHp < 100 end)
		assert(hit.gateHp == 85 and hit.coins == 316 and hit.events[1].kind == "GateHit")
		local boss = hit.enemies[1]
		assert(#hit.enemies == 1 and boss.kind == "Troll" and boss.distance == 33 and boss.hp == 14)
		pause()
		Controls.select(ui, { x = 7, y = 6 })
		assert(not Controls.command(ui, "Sell") and ui.sale == 90)
		press("Sell")
		assert(ui.snapshot.coins == 406)
		build("Catapult", 23, 9, 286)
		build("Geyser", 23, 11, 186)
		Controls.select(ui, { x = 23, y = 9 })
		press("Upgrade")
		assert(ui.snapshot.coins == 106 and ui.snapshot.enemies[1].hp == boss.hp)
		resume(hit)
	end

	local win = waitFor(Controls.ended)
	assert(win.phase == "Victory" and win.wave == 5 and #win.enemies == 0)
	assert(win.events[1].kind == "Kill" and win.events[1].enemyKind == "Troll")
	assert(win.events[2].kind == "WaveEnd")
	if siege then
		assert(win.gateHp == 85 and win.coins == 216)
	else
		assert(win.gateHp == 100 and win.coins == 166 and win.tick == 1970)
		assert(frames * speed == 5910)
	end
	press("Restart")
end

for _, speed in { 1, 2 } do
	if speed == 2 then
		press("Speed")
	end
	press("Start")
	local first = waitFor(function(s) return s.phase == "Break" end)
	assert(first.wave == 1 and first.gateHp == 40 and first.coins == 360)
	local loss = waitFor(Controls.ended)
	assert(loss.phase == "Defeat" and loss.wave == 2 and loss.tick == 1216)
	assert(loss.gateHp == 0 and loss.coins == 360)
	press("Restart")
	defend(speed, false)
	defend(speed, true)
end
print("playtest OK")
