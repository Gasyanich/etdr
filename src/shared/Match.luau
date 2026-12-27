--!strict
local Combat = require("./Combat")
local Contracts = require("./Contracts")
local Economy = require("./Economy")
local Road = require("./Road")
local Waves = require("./Waves")

export type State = {
	waves: Waves.State,
	economy: Economy.State,
	combat: Combat.State,
	events: { Contracts.Event },
	lastRequestId: number,
	tokens: number,
	snapshotRemainder: number,
	lastSnapshotTick: number,
}
local Match = {}
local REQUESTS_PER_SECOND = 10
local SNAPSHOTS_PER_SECOND = 10

function Match.new(matchId: number): State
	return {
		waves = Waves.new(matchId),
		economy = Economy.new(matchId),
		combat = Combat.new(),
		events = {},
		lastRequestId = 0,
		tokens = REQUESTS_PER_SECOND,
		snapshotRemainder = 0,
		lastSnapshotTick = 0,
	}
end

-- Единый лимит команд и Ready на игрока. Повтор матча его не сбрасывает.
function Match.allowRequest(state: State): boolean
	if state.tokens < 1 then
		return false
	end
	state.tokens -= 1
	return true
end

local function apply(state: State, command: Contracts.Command): string
	local waves, action = state.waves, command.action
	if action == "Build" or action == "Upgrade" or action == "Sell" then
		local result = Economy.command(state.economy, waves, command)
		if result == "OK" then
			if action == "Sell" then
				Combat.remove(state.combat, assert(command.towerId))
			end
			Road.refresh(state.combat.road, state.economy.towers, waves.tick)
		end
		return result
	end
	for key in command :: { [string]: unknown } do
		if key ~= "matchId" and key ~= "requestId" and key ~= "action"
			and not (key == "paused" and action == "Pause") and not (key == "speed" and action == "Speed") then
			return "Invalid"
		end
	end
	if action == "Restart" then
		if waves.phase ~= "Victory" and waves.phase ~= "Defeat" then
			return "Closed"
		end
		state.waves = Waves.restart(waves)
		state.economy = Economy.new(state.waves.matchId)
		state.combat = Combat.new()
		state.events = {}
		state.lastRequestId = 0
		state.snapshotRemainder = 0
		state.lastSnapshotTick = 0
		return "OK"
	end
	if action == "Start" then
		return if Waves.start(waves) then "OK" else "Closed"
	elseif action == "Pause" and type(command.paused) == "boolean" then
		return if Waves.setPaused(waves, command.paused) then "OK" else "Closed"
	elseif action == "Speed" and (command.speed == 1 or command.speed == 2) then
		return if Waves.setSpeed(waves, assert(command.speed)) then "OK" else "Closed"
	end
	return "Invalid"
end

local function validId(id: unknown): boolean
	return type(id) == "number" and id > 0 and id < 2^53 and id % 1 == 0
end

function Match.command(state: State, raw: unknown, limited: boolean?): Contracts.Ack
	local ack: Contracts.Ack = { matchId = 0, requestId = 0, result = "Invalid" }
	if type(raw) ~= "table" or getmetatable(raw) ~= nil then
		return ack
	end
	local command = raw :: Contracts.Command
	if not validId(command.matchId) or not validId(command.requestId) then
		return ack
	end
	ack.matchId = command.matchId
	ack.requestId = command.requestId
	if command.matchId ~= state.waves.matchId then
		ack.result = "WrongMatch"
	elseif command.requestId <= state.lastRequestId then
		ack.result = "Repeated"
	elseif command.requestId <= state.lastRequestId + 1024 then
		-- Ограниченный пропуск номеров не позволяет случайному огромному
		-- requestId заблокировать все последующие команды до выхода из игры.
		state.lastRequestId = command.requestId
		ack.result = if limited then "RateLimited" else apply(state, command)
	end
	return ack
end

-- Возвращает true, когда пора отправить один новый снимок.
function Match.advance(state: State, seconds: number): boolean
	state.tokens = math.min(REQUESTS_PER_SECOND, state.tokens + seconds * REQUESTS_PER_SECOND)
	local phase = state.waves.phase
	if state.waves.paused or (phase ~= "Wave" and phase ~= "Break") then
		return false
	end
	local events = Waves.advance(state.waves, seconds, function(waves)
		Combat.step(state.combat, waves, state.economy.towers)
	end)
	for _, event in events do
		Economy.reward(state.economy, event)
		table.insert(state.events, event)
	end
	if #events > 0 then
		Combat.prune(state.combat, state.waves)
	end
	-- Частота в реальных секундах, независимо от ускорения боя. При
	-- пропуске нескольких интервалов оставляем только дробную часть.
	local total = state.snapshotRemainder + seconds * SNAPSHOTS_PER_SECOND
	local intervals = math.floor(total + 1e-9)
	state.snapshotRemainder = math.max(0, total - intervals)
	return phase ~= state.waves.phase or (intervals > 0 and state.waves.tick ~= state.lastSnapshotTick)
end

-- Сервер передаёт накопленные события ровно в одном снимке. Поля активных
-- снарядов копируем отдельно, чтобы пауза и повторный Ready сохраняли полёт.
function Match.snapshot(state: State): Contracts.Snapshot
	local waves, combat = state.waves, state.combat
	local snapshot: Contracts.Snapshot = {
		matchId = waves.matchId, lastRequestId = state.lastRequestId, tick = waves.tick,
		phase = waves.phase, paused = waves.paused, speed = waves.speed,
		wave = waves.wave, breakTicks = waves.breakTicks, gateHp = waves.gateHp,
		coins = state.economy.coins, towers = {}, enemies = {}, road = Road.snapshot(combat.road),
		flights = {}, effects = combat.effects, events = state.events,
	}
	for i, tower in state.economy.towers do
		snapshot.towers[i] = table.clone(tower)
		local flights = combat.flying[tower.id]
		if flights then
			for _, shot in flights do
				table.insert(snapshot.flights, table.clone(shot))
			end
		end
	end
	for i, enemy in waves.enemies do
		snapshot.enemies[i] = {
			id = enemy.id, kind = enemy.kind, hp = enemy.hp, maxHp = enemy.maxHp,
			distance = enemy.distance, status = enemy.status,
		}
	end
	combat.effects = {}
	state.events = {}
	state.lastSnapshotTick = waves.tick
	return snapshot
end

return table.freeze(Match)
