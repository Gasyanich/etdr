--!strict
local Controls = require("../src/shared/Controls")
local Gestures = require("../src/shared/Gestures")
local Match = require("../src/shared/Match")
local Map = require("../src/shared/CrystalDepths")
local Palette = require("../src/shared/Palette")

local gesture = Gestures.new()
local begin, move, finish = Gestures.begin, Gestures.move, Gestures.finish
for _, target in { "", "Build", "Sell", "Elements", "Group2", "Next", "Catapult" } do
	begin(gesture, 1, 120, 200, target, 0)
	assert(not move(gesture, 1, 124, 201))
	assert(finish(gesture, 1, 128, 200, target, 0.49) == target)
	begin(gesture, 1, 120, 200, target, 0)
	assert(not finish(gesture, 1, 120, 200, target, 0.5))
	begin(gesture, 1, 120, 200, target, 0)
	assert(not finish(gesture, 1, 129, 200, target, 0.1))
	begin(gesture, 1, 120, 200, target, 0)
	move(gesture, 1, 170, 200)
	assert(not finish(gesture, 1, 120, 200, target, 0.1))
end
begin(gesture, "Mouse", 120, 200, "", 0)
local ax, ay, bx, by, factor = move(gesture, "Mouse", 300, 240)
assert(ax == 120 and ay == 200 and bx == 300 and by == 240 and factor == 1)
assert(not finish(gesture, "Mouse", 300, 240, "Build", 0.2))
begin(gesture, 1, 120, 200, "", 0)
assert(not finish(gesture, 1, 120, 202, "Build", 0.1))
for _, pair in { { "", "" }, { "", "Build" }, { "Sell", "" }, { "Build", "Build" }, { "Next", "" } } do
	for first = 1, 2 do
		begin(gesture, 1, 120, 200, pair[1], 0)
		begin(gesture, 2, 200, 200, pair[2], 0.02)
		local x, _, nx, _, zoom = move(gesture, 2, 280, 200)
		if pair[1] == "" and pair[2] == "" then
			assert(x == 160 and nx == 200 and zoom == 2)
		else
			assert(not x)
		end
		assert(not finish(gesture, first, 40 + first * 80, 200, pair[first], 0.1))
		assert(not finish(gesture, 3 - first, 40 + (3 - first) * 80, 200, pair[3 - first], 0.2))
	end
end

-- Сейчас все башни видны сразу. Проверяем также длинные списки без новых игровых типов.
local palette = Palette.new()
local function checkPage(first: number, last: number, page: number, pages: number)
	local a, b, current, total = Palette.bounds(palette)
	assert(a == first and b == last and current == page and total == pages)
end
checkPage(1, 5, 1, 1)
assert(#palette.groups == 4)
assert(table.concat(palette.groups[2].kinds, ",") == "Spring,Geyser")
assert(table.concat(palette.groups[3].kinds, ",") == "Catapult")
assert(table.concat(palette.groups[4].kinds, ",") == "Obelisk,Brazier")
local expanded = table.clone(palette.groups[1].kinds)
palette.groups[1].kinds = expanded
for _ = 1, 4 do
	expanded[#expanded + 1] = "Geyser"
end
for _ = 1, 2 do
	palette.groups[#palette.groups + 1] = { element = "Extra", kinds = { "Spring" } }
end
checkPage(1, 4, 1, 3)
Palette.navigate(palette, "Previous")
checkPage(9, 9, 3, 3)
Palette.navigate(palette, "Elements")
checkPage(1, 4, 1, 2)
Palette.navigate(palette, "Next")
checkPage(5, 6, 2, 2)
Palette.navigate(palette, "Elements")
checkPage(9, 9, 3, 3)
Palette.navigate(palette, "Next")
checkPage(1, 4, 1, 3)
Palette.navigate(palette, "Next")
checkPage(5, 8, 2, 3)
Palette.navigate(palette, "Elements")
Palette.navigate(palette, "Next")
Palette.navigate(palette, "Group6")
checkPage(1, 1, 1, 1)
Palette.navigate(palette, "Elements")
checkPage(5, 6, 2, 2)

-- Серая кнопка при 96 монетах. Награда за гоблина приходит, пока палец на ней.
-- Обратная смена доступности также требует нового касания.
for _, action in { "Build", "Upgrade" } do
	local snapshot = Match.snapshot(Match.new(1))
	snapshot.phase, snapshot.wave, snapshot.coins = "Wave", 1, 96
	local current = Controls.new(snapshot)
	if action == "Build" then
		Controls.choose(current, "Spring")
	else
		snapshot.towers = { { id = 1, kind = "Catapult", level = 2, invested = 200, x = 5, y = 5 } }
	end
	Controls.select(current, { x = 5, y = 5 })
	for _, amount in { 104, 96, 104, 104 } do
		local before = Controls.buttonTarget(current, action)
		begin(gesture, 1, 250, 210, before, 0)
		local nextSnapshot = table.clone(current.snapshot)
		nextSnapshot.coins = amount
		nextSnapshot.tick += 2
		assert(Controls.receive(current, nextSnapshot, nil))
		local after = Controls.buttonTarget(current, action)
		local result = finish(gesture, 1, 250, 210, after, 0.2)
		if nextSnapshot.tick == 8 then
			assert(result == action and Controls.command(current, action))
		else
			assert(not result and current.requestId == 0)
		end
	end
end

local notice = Controls.new(Match.snapshot(Match.new(1)))
local function rateLimit()
	local command = assert(Controls.command(notice, "Speed"))
	Controls.receive(notice, nil, { result = "RateLimited", requestId = command.requestId, matchId = 1 })
	assert(notice.error == "RateLimited")
end
rateLimit()
local interval = table.clone(notice.snapshot)
interval.phase, interval.wave, interval.breakTicks = "Break", 1, 100
Controls.receive(notice, interval, nil)
assert(not notice.error)
rateLimit()
assert(Controls.waveInfo(notice.snapshot, "Слишком быстро") == "До 2-й · 5 с")
local wave = table.clone(interval)
wave.phase, wave.wave = "Wave", 2
Controls.receive(notice, wave, nil)
assert(not notice.error and Controls.waveInfo(notice.snapshot, nil) == "В бою")

local server = Match.new(1)
local initial = Match.snapshot(server)
local ui = Controls.new(initial)
local function send(action: string)
	local cmd = assert(Controls.command(ui, action))
	assert(not Controls.command(ui, action))
	local ack = Match.command(server, cmd)
	assert(ack.result == "OK", ack.result)
	local snapshot = Match.snapshot(server)
	assert(Controls.receive(ui, snapshot, ack))
	assert(not ui.pending and ui.requestId == snapshot.lastRequestId)
end

assert(not Controls.command(ui, "Elements") and ui.palette.menuPage == 1)
assert(not Controls.command(ui, "Group2") and not ui.palette.menuPage and ui.palette.group == 2)
assert(not ui.pending and ui.requestId == 0 and not ui.kind and not ui.cell)
Controls.choose(ui, "Spring")
assert(not Controls.command(ui, "Build"))
for y = 1, Map.height do
	for x = 1, Map.width do
		Controls.select(ui, { x = x, y = y })
		assert((Controls.reason(ui) == nil) == Map.canBuild(x, y))
	end
end
Controls.select(ui, { x = 5, y = 5 })
Controls.clear(ui)
assert(ui.palette.group == 2)
assert(not ui.cell and not ui.kind and ui.snapshot.coins == 300 and ui.snapshot.road[8].surface == "Dry")
Controls.choose(ui, "Spring")
Controls.select(ui, { x = 5, y = 5 })
send("Build")
assert(ui.snapshot.coins == 200 and ui.snapshot.road[8].surface == "Water")
assert(ui.palette.group == 2 and not Controls.command(ui, "Elements") and not Controls.command(ui, "Group3"))
Controls.choose(ui, "Catapult")
Controls.select(ui, { x = 5, y = 5 })
assert(Controls.reason(ui) == "Место занято" and not Controls.command(ui, "Build"))
Controls.clear(ui)
Controls.select(ui, { x = 5, y = 5 })
assert(not Controls.command(ui, "Sell") and ui.sale == 100)
send("Start")
assert(ui.sale == nil and ui.error == "Changed" and not Controls.command(ui, "Start"))
assert(ui.palette.group == 3)
assert(not Controls.command(ui, "Sell") and ui.sale == 75)
send("Pause")
send("Sell")
assert(ui.snapshot.coins == 275 and ui.snapshot.road[8].surface == "Dry" and ui.snapshot.paused)
Controls.choose(ui, "Catapult")
Controls.select(ui, { x = 5, y = 5 })
send("Build")
Controls.select(ui, { x = 5, y = 5 })
send("Upgrade")
assert(ui.snapshot.coins == 75 and ui.snapshot.towers[1].level == 2)
assert(ui.snapshot.paused and not Controls.command(ui, "Upgrade"))
Controls.choose(ui, "Brazier")
Controls.select(ui, { x = 18, y = 7 })
assert(Controls.reason(ui) == "Не хватает монет" and not Controls.command(ui, "Build"))
local rejected = assert(Controls.command(ui, "Speed"))
assert(not Controls.receive(ui, nil, Match.command(server, rejected, true)))
assert(not ui.pending and ui.error == "RateLimited")
assert(not Controls.receive(ui, initial, nil) and ui.requestId == rejected.requestId)
send("Speed")
assert(ui.snapshot.speed == 2 and ui.snapshot.paused)
send("Pause")
Match.advance(server, 180)
assert(Controls.receive(ui, Match.snapshot(server), nil))
assert(ui.snapshot.phase == "Defeat" and not ui.kind and not ui.cell)
assert(not Controls.command(ui, "Pause"))
local replay = assert(Controls.command(ui, "Restart"))
assert(Match.command(server, replay).result == "OK")
local fresh = Controls.new(Match.snapshot(server))
assert(fresh.requestId == 0 and not fresh.pending and fresh.snapshot.phase == "Preparation")
assert(fresh.palette.group == 1 and fresh.palette.page == 1 and not fresh.palette.menuPage)
assert(not Controls.receive(fresh, initial, nil))
print("controls OK")
