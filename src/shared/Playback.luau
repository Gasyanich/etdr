--!strict
-- Позиции между двумя подтверждёнными снимками, без предсказания боя.
local Clock = require("./Clock")
local Contracts = require("./Contracts")
type Effect = Contracts.Effect
local Playback = {}

export type Time = {
	from: number, target: number, tick: number, speed: number, flightTick: number,
}

function Playback.new(): Time
	return { from = 0, target = 0, tick = 0, speed = 0, flightTick = 0 }
end

function Playback.receive(time: Time, snapshot: Contracts.Snapshot)
	time.speed = if snapshot.paused then 0 else snapshot.speed
	if snapshot.paused or snapshot.phase ~= "Wave" then
		time.tick = snapshot.tick
	end
	-- После задержки догоняем за один интервал рассылки.
	time.from = math.max(time.tick, snapshot.tick - Clock.HZ * snapshot.speed / 10)
	-- Подтверждение команды в том же шаге не начинает интервал заново.
	if snapshot.tick ~= time.target or #snapshot.flights == 0 then
		time.flightTick = snapshot.tick
	end
	time.tick, time.target = time.from, snapshot.tick
end

function Playback.step(time: Time, seconds: number): number
	time.tick = math.min(time.target, time.tick + seconds * time.speed * Clock.HZ)
	-- На ×2 огненный шар может жить ровно один интервал рассылки.
	-- Начать полёт сразу при получении, попадание дождётся события Hit.
	time.flightTick += seconds * time.speed * Clock.HZ
	if time.target == time.from then
		return 1
	end
	return (time.tick - time.from) / (time.target - time.from)
end

function Playback.progress(shot: Effect, tick: number, shown: number?): number
	-- Более свежий пакет тоже может отстать от уже показанного полёта.
	return math.clamp((tick - shot.tick) / (assert(shot.landsAt) - shot.tick), shown or 0, 1)
end

function Playback.key(shot: Effect): string
	return table.concat({shot.towerId, shot.tick, shot.enemyId}, "/")
end

function Playback.gemSize(scale: number, cellSize: number, level: number): number
	local desired = math.round(math.clamp(scale * 1.65 + 2, 5, 12))
	return math.min(desired, math.floor(scale * cellSize * 0.94 / level))
end

-- Статус и полоска занимают один прямоугольник. Расширяем поиск в стороны,
-- при столкновении проверяем свободное место как выше, так и ниже цели.
export type Rect = {x: number, bottom: number, width: number, height: number}
function Playback.place(used: {Rect}, x: number, bottom: number, width: number, height: number, span: number, limit: number?): (number, number)
	local left, right = width / 2, math.max(width / 2, span - width / 2)
	local edge = math.max(height, limit or math.huge)
	x = math.clamp(x, left, right)
	bottom = math.clamp(bottom, height, edge)
	local bestX, bestY, bestScore = x, bottom, math.huge
	local function try(cx: number, up: boolean)
		local y = bottom
		while y >= height and y <= edge do
			local start = y
			for _, box in used do
				local above, below = box.bottom - box.height - 1, box.bottom + height + 1
				if math.abs(cx - box.x) < (width + box.width) / 2 + 1
					and y > above and y < below then
					y = if up then above else below
				end
			end
			if start == y then
				local score = math.abs(cx - x) + math.abs(bottom - y)
				if score < bestScore then
					bestX, bestY, bestScore = cx, y, score
				end
				return
			end
		end
	end
	for column = 0, math.ceil(span / (width + 1)) do
		local offset = column * (width + 1)
		if offset >= bestScore then break end
		for _, sign in {-1, 1} do
			local cx = math.clamp(x + offset * sign, left, right)
			try(cx, true)
			if bestScore == 0 then break end
			try(cx, false)
			if column == 0 then break end
		end
	end
	table.insert(used, {x = bestX, bottom = bestY, width = width, height = height})
	return bestX, bestY
end

-- Для залпа Гейзера нужен один импульс и отдельный всплеск на каждой цели.
-- Если весь полёт уложился в пакет, рисуем след до фактической точки удара.
function Playback.effects(effects: {Effect}, show: (Effect, boolean) -> ())
	local shots: {[string]: boolean} = {}
	for _, effect in effects do
		local key = table.concat({effect.towerId, effect.landsAt or effect.tick,
			if effect.attack == "Geyser" then 0 else effect.enemyId}, "/")
		if effect.kind == "Hit" then
			show(effect, shots[key] == true and effect.attack ~= "Geyser" and effect.attack ~= "Shard")
		elseif not shots[key] then
			shots[key] = true
			show(effect, false)
		end
	end
end

return table.freeze(Playback)
