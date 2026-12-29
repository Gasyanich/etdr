--!strict
local Contracts = require("./Contracts")
local CrystalDepths = require("./CrystalDepths")
local Config = require("./EconomyConfig")
local Catalog = require("./TowerConfig")
local WaveConfig = require("./WaveConfig")

type Tower = Contracts.Tower
type Match = { read matchId: number, read phase: Contracts.Phase }

export type State = {
	matchId: number,
	coins: number,
	towers: { Tower },
	lastTowerId: number,
	lastRequestId: number,
	paidEvents: { [number]: boolean },
	paidKills: { [number]: boolean },
	paidWaves: { [number]: boolean },
}

export type Result = "OK" | "Invalid" | "WrongMatch" | "Repeated" | "Closed"
	| "Blocked" | "Occupied" | "Insufficient" | "Missing" | "Changed" | "MaxLevel"

local Economy = {}

local function validId(value: unknown): boolean
	return type(value) == "number" and value >= 1 and value < 2^53 and value % 1 == 0
end

function Economy.new(matchId: number): State
	assert(validId(matchId), "Invalid match id")
	return {
		matchId = matchId,
		coins = Config.startCoins,
		towers = {},
		lastTowerId = 0,
		lastRequestId = 0,
		paidEvents = {},
		paidKills = {},
		paidWaves = {},
	}
end

function Economy.refund(tower: Tower, phase: Contracts.Phase): number
	local rate = if phase == "Preparation" then Config.preparationRefund else Config.battleRefund
	return math.floor(tower.invested * rate)
end

function Economy.placement(towers: { Tower }, x: number, y: number): Result
	if not CrystalDepths.canBuild(x, y) then
		return "Blocked"
	end
	for _, tower in towers do
		if tower.x == x and tower.y == y then
			return "Occupied"
		end
	end
	return "OK"
end

local function build(state: State, command: Contracts.Command): Result
	local kind, x, y = command.kind, command.x, command.y
	if type(kind) ~= "string" or not Catalog.levels[kind] or type(x) ~= "number" or type(y) ~= "number" then
		return "Invalid"
	end
	local result = Economy.placement(state.towers, x, y)
	if result ~= "OK" then
		return result
	end
	local price = Catalog.levels[kind][1].price
	if state.coins < price then
		return "Insufficient"
	end
	state.lastTowerId += 1
	table.insert(state.towers, {
		id = state.lastTowerId,
		kind = kind,
		x = x,
		y = y,
		level = 1,
		invested = price,
	})
	state.coins -= price
	return "OK"
end

local function upgrade(state: State, tower: Tower, level: number?): Result
	if level ~= tower.level then
		return "Changed"
	end
	local nextLevel = Catalog.levels[tower.kind][tower.level + 1]
	if not nextLevel then
		return "MaxLevel"
	end
	if state.coins < nextLevel.price then
		return "Insufficient"
	end
	tower.level += 1
	tower.invested += nextLevel.price
	state.coins -= nextLevel.price
	return "OK"
end

-- Сервер передаёт фазу из Waves. Клиенту разрешены только поля намерения.
local fields: { [string]: { [string]: boolean } } = {
	Build = { kind = true, x = true, y = true },
	Upgrade = { towerId = true, level = true },
	Sell = { towerId = true, refund = true },
}

function Economy.command(state: State, match: Match, raw: unknown): Result
	if type(raw) ~= "table" or getmetatable(raw) ~= nil then
		return "Invalid"
	end
	local cmd = raw :: Contracts.Command
	if cmd.matchId ~= state.matchId or match.matchId ~= state.matchId then
		return "WrongMatch"
	end
	if not validId(cmd.requestId) then
		return "Invalid"
	end
	if cmd.requestId <= state.lastRequestId then
		return "Repeated"
	end
	-- Отказ тоже расходует номер. Поздний повтор не может стать успешной покупкой.
	state.lastRequestId = cmd.requestId
	local phase = match.phase
	if phase ~= "Preparation" and phase ~= "Wave" and phase ~= "Break" then
		return "Closed"
	end
	if type(cmd.action) ~= "string" then
		return "Invalid"
	end
	local allowed = fields[cmd.action]
	if not allowed then
		return "Invalid"
	end
	for key in raw do
		if type(key) ~= "string"
			or (key ~= "matchId" and key ~= "requestId" and key ~= "action" and not allowed[key]) then
			return "Invalid"
		end
	end
	if cmd.action == "Build" then
		return build(state, cmd)
	end
	if not validId(cmd.towerId) then
		return "Invalid"
	end
	for index, tower in state.towers do
		if tower.id ~= cmd.towerId then
			continue
		end
		if cmd.action == "Upgrade" then
			return upgrade(state, tower, cmd.level)
		end
		local refund = Economy.refund(tower, phase)
		if cmd.refund ~= refund then
			return "Changed"
		end
		table.remove(state.towers, index)
		state.coins += refund
		return "OK"
	end
	return "Missing"
end

-- Только события сервера из Waves.advance. Даже при повторной доставке под
-- другим номером одна смерть и одно завершение волны оплачиваются по разу.
function Economy.reward(state: State, event: Contracts.Event): number
	if type(event) ~= "table" or event.matchId ~= state.matchId or not validId(event.id)
		or state.paidEvents[event.id] or not validId(event.wave) or not WaveConfig.waves[event.wave] then
		return 0
	end
	local amount: number
	if event.kind == "WaveEnd" and not state.paidWaves[event.wave]
		and event.enemyId == nil and event.enemyKind == nil then
		state.paidWaves[event.wave] = true
		amount = Config.waveReward
	elseif event.kind == "Kill" then
		local id, kind = event.enemyId, event.enemyKind
		if not id or not validId(id) or state.paidKills[id] or not kind or not Config.killRewards[kind] then
			return 0
		end
		-- Waves нумерует противников в порядке выхода, сквозным счётчиком матча.
		local index = id
		for wave = 1, event.wave - 1 do
			index -= #WaveConfig.waves[wave]
		end
		local spawn = WaveConfig.waves[event.wave][index]
		if not spawn or spawn.kind ~= kind then
			return 0
		end
		state.paidKills[id] = true
		amount = Config.killRewards[kind]
	else
		return 0
	end
	state.paidEvents[event.id] = true
	state.coins += amount
	return amount
end

return table.freeze(Economy)
