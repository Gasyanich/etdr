--!strict
local Contracts = require("./Contracts")
local Economy = require("./Economy")
local Catalog = require("./TowerConfig")
local Palette = require("./Palette")
local Map = require("./CrystalDepths")
local Clock = require("./Clock")

type Snapshot = Contracts.Snapshot
type Tower = Contracts.Tower
type Kind = Contracts.TowerKind
export type State = {
	snapshot: Snapshot,
	palette: Palette.State,
	requestId: number,
	pending: Contracts.Command?,
	kind: Kind?,
	cell: Contracts.Cell?,
	sale: number?,
	error: string?,
}

local Controls = {}

function Controls.new(snapshot: Snapshot): State
	return { snapshot = snapshot, palette = Palette.new(), requestId = snapshot.lastRequestId }
end

function Controls.ended(s: Snapshot): boolean
	return s.phase == "Victory" or s.phase == "Defeat"
end

function Controls.clear(state: State)
	state.kind, state.cell, state.sale, state.error = nil, nil, nil, nil
	state.palette.menuPage = nil
end

function Controls.tower(state: State): Tower?
	local cell = state.cell
	if cell and not state.kind then
		for _, tower in state.snapshot.towers do
			if tower.x == cell.x and tower.y == cell.y then
				return tower
			end
		end
	end
	return nil
end

function Controls.choose(state: State, kind: Kind)
	if not state.pending and not Controls.ended(state.snapshot) then
		Controls.clear(state)
		state.kind = kind
	end
end

function Controls.select(state: State, cell: Contracts.Cell?)
	if state.pending or Controls.ended(state.snapshot) then
		return
	end
	state.error, state.sale = nil, nil
	state.palette.menuPage = nil
	state.cell = cell
	if not state.kind and not Controls.tower(state) then
		state.cell = nil
	end
end

function Controls.reason(state: State): string?
	local cell, kind = state.cell, state.kind
	if not kind or not cell then
		return "Выберите клетку"
	end
	local result = Economy.placement(state.snapshot.towers, cell.x, cell.y)
	if result == "Occupied" then
		return "Место занято"
	elseif result == "Blocked" then
		local tile = Map.tile(cell.x, cell.y)
		return if tile and string.find("S#=B", tile, 1, true) then "На дороге строить нельзя" else "Здесь препятствие"
	elseif state.snapshot.coins < Catalog.levels[kind][1].price then
		return "Не хватает монет"
	end
	return nil
end

-- Проверяется и в начале, и в конце жеста. Награда за время касания
-- не превращает нажатие недоступной кнопки в покупку.
function Controls.buttonTarget(state: State, action: string): string
	local s = state.snapshot
	if state.pending or (Controls.ended(s) ~= (action == "Restart")) then
		return "-"
	end
	if action == "Build" and Controls.reason(state) then
		return "-"
	elseif action == "Upgrade" then
		local tower = Controls.tower(state)
		local level = tower and Catalog.levels[tower.kind][tower.level + 1]
		if state.sale or not level or level.price > s.coins then
			return "-"
		end
	elseif action == "Start" and (s.phase ~= "Preparation" or s.paused) then
		return "-"
	end
	return action
end

function Controls.waveInfo(s: Snapshot, errorText: string?): string
	if s.phase == "Break" then
		return ("До %d-й · %d с"):format(s.wave + 1, math.ceil(s.breakTicks / Clock.HZ))
	elseif errorText then
		return errorText
	elseif s.paused then
		return "Пауза"
	elseif s.phase == "Preparation" then
		return "Подготовка"
	end
	return if Controls.ended(s) then "Итог" else "В бою"
end

function Controls.command(state: State, action: string): Contracts.Command?
	local s = state.snapshot
	if Controls.buttonTarget(state, action) == "-" then
		return nil
	end
	state.error = nil
	if not state.kind and not state.cell and Palette.navigate(state.palette, action) then
		return nil
	end
	local cmd: Contracts.Command = { matchId = s.matchId, requestId = state.requestId + 1, action = "Start" }
	local tower = Controls.tower(state)
	if action == "Build" then
		local cell = state.cell
		if not cell then
			return nil
		end
		cmd.action, cmd.kind, cmd.x, cmd.y = "Build", state.kind, cell.x, cell.y
	elseif action == "Upgrade" and tower then
		cmd.action, cmd.towerId, cmd.level = "Upgrade", tower.id, tower.level
	elseif action == "Sell" and tower then
		local refund = Economy.refund(tower, s.phase)
		if state.sale ~= refund then
			state.sale = refund
			return nil
		end
		cmd.action, cmd.towerId, cmd.refund = "Sell", tower.id, refund
	elseif action == "Speed" then
		cmd.action, cmd.speed = "Speed", 3 - s.speed
	elseif action == "Pause" then
		cmd.action, cmd.paused = "Pause", not s.paused
	elseif action == "Restart" then
		cmd.action = "Restart"
	elseif action ~= "Start" then
		return nil
	end
	state.pending, state.requestId = cmd, cmd.requestId
	return cmd
end

-- Новый матч создаётся через new. Устаревший снимок не откатывает выбор и номера запросов.
function Controls.receive(state: State, snapshot: Snapshot?, ack: Contracts.Ack?): boolean
	local s = state.snapshot
	if snapshot and (snapshot.matchId ~= s.matchId or snapshot.tick < s.tick or snapshot.lastRequestId < s.lastRequestId) then
		return false
	end
	if snapshot then
		if snapshot.phase ~= s.phase then
			state.error = nil
		end
		state.snapshot = snapshot
		state.requestId = math.max(state.requestId, snapshot.lastRequestId)
		local tower = Controls.tower(state)
		if Controls.ended(snapshot) or (state.cell and not state.kind and not tower) then
			Controls.clear(state)
		elseif tower and state.sale and state.sale ~= Economy.refund(tower, snapshot.phase) then
			state.sale = nil
			state.error = "Changed"
		end
	end
	local cmd = state.pending
	if cmd and ack and ack.matchId == cmd.matchId and ack.requestId == cmd.requestId then
		state.pending = nil
		if ack.result ~= "OK" then
			state.error, state.sale = ack.result, nil
		elseif cmd.action == "Build" or cmd.action == "Sell" then
			Controls.clear(state)
		end
	end
	return snapshot ~= nil
end

return table.freeze(Controls)
