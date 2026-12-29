--!strict
local Clock = require("./Clock")
local Contracts = require("./Contracts")
local CrystalDepths = require("./CrystalDepths")
local Config = require("./WaveConfig")

type Event = Contracts.Event
export type Enemy = Contracts.EnemyView & {
	speedScale: number,
	nextHit: number?,
	statusUntil: number?,
	nextBurn: number?,
	wasHeated: boolean?,
	waterBonus: number?,
}
export type State = {
	matchId: number,
	clock: Clock.State,
	tick: number,
	phase: Contracts.Phase,
	paused: boolean,
	speed: number,
	wave: number,
	waveStart: number,
	nextSpawn: number,
	breakTicks: number,
	gateHp: number,
	enemies: { Enemy },
	lastEnemyId: number,
	lastEventId: number,
}
export type Combat = (state: State) -> ()

local Waves = {}
local finish = #CrystalDepths.path - 1

function Waves.new(matchId: number): State
	return {
		matchId = matchId,
		clock = Clock.new(),
		tick = 0,
		phase = "Preparation",
		paused = false,
		speed = 1,
		wave = 0,
		waveStart = 0,
		nextSpawn = 1,
		breakTicks = 0,
		gateHp = Config.gateHp,
		enemies = {},
		lastEnemyId = 0,
		lastEventId = 0,
	}
end

function Waves.restart(state: State): State
	return Waves.new(state.matchId + 1)
end

local function spawnDue(state: State)
	local schedule = Config.waves[state.wave]
	local elapsed = state.tick - state.waveStart
	while state.nextSpawn <= #schedule and schedule[state.nextSpawn].tick <= elapsed do
		local kind = schedule[state.nextSpawn].kind
		local hp = Config.enemies[kind].hp
		state.lastEnemyId += 1
		table.insert(state.enemies, {
			id = state.lastEnemyId,
			kind = kind,
			distance = 0,
			hp = hp,
			maxHp = hp,
			speedScale = 1,
		})
		state.nextSpawn += 1
	end
end

local function beginWave(state: State)
	state.phase = "Wave"
	state.wave += 1
	state.waveStart = state.tick
	state.nextSpawn = 1
	spawnDue(state)
end

function Waves.start(state: State): boolean
	if state.phase ~= "Preparation" or state.paused then
		return false
	end
	beginWave(state)
	return true
end

local function finished(state: State): boolean
	return state.phase == "Victory" or state.phase == "Defeat"
end

function Waves.setPaused(state: State, paused: boolean): boolean
	if finished(state) or type(paused) ~= "boolean" then
		return false
	end
	state.paused = paused
	return true
end

function Waves.setSpeed(state: State, speed: number): boolean
	if finished(state) or (speed ~= 1 and speed ~= 2) then
		return false
	end
	state.speed = speed
	return true
end

local function emit(state: State, events: { Event }, kind: "Kill" | "Breach" | "GateHit" | "WaveEnd", enemy: Enemy?)
	state.lastEventId += 1
	table.insert(events, {
		matchId = state.matchId,
		id = state.lastEventId,
		kind = kind,
		wave = state.wave,
		enemyId = if enemy then enemy.id else nil,
		enemyKind = if enemy then enemy.kind else nil,
	})
end

local function move(state: State, events: { Event })
	local enemies = state.enemies
	local index = 1
	while index <= #enemies do
		local enemy = enemies[index]
		local stats = Config.enemies[enemy.kind]
		local distance = enemy.distance + stats.speed * enemy.speedScale / Clock.HZ
		-- Прибавление дробных скоростей может оставить цель в доле шага от ворот.
		enemy.distance = if distance >= finish - 1e-9 then finish else distance
		if enemy.distance < finish then
			index += 1
			continue
		end

		if enemy.kind == "Troll" then
			local due = enemy.nextHit
			index += 1
			if not due then
				enemy.nextHit = state.tick + Config.bossInterval
				continue
			elseif state.tick < due then
				continue
			end
			enemy.nextHit = state.tick + Config.bossInterval
			emit(state, events, "GateHit", enemy)
		else
			table.remove(enemies, index)
			emit(state, events, "Breach", enemy)
		end

		state.gateHp = math.max(0, state.gateHp - stats.gateDamage)
		if state.gateHp == 0 then
			state.phase = "Defeat"
			return
		end
	end
end

local function step(state: State, events: { Event }, combat: Combat?)
	state.tick += 1
	for _, enemy in state.enemies do
		enemy.speedScale = 1
	end
	-- Бой меняет здоровье, статус и множитель скорости. В перерыве тикают эффекты.
	if combat then
		combat(state)
	end

	if state.phase == "Break" then
		state.breakTicks -= 1
		if state.breakTicks == 0 then
			beginWave(state)
		end
		return
	end

	local index = 1
	while index <= #state.enemies do
		local enemy = state.enemies[index]
		if enemy.hp <= 0 then
			emit(state, events, "Kill", enemy)
			table.remove(state.enemies, index)
		else
			index += 1
		end
	end
	move(state, events)
	if state.phase == "Defeat" then
		return
	end
	spawnDue(state)
	if #state.enemies == 0 and state.nextSpawn > #Config.waves[state.wave] then
		emit(state, events, "WaveEnd", nil)
		if state.wave == #Config.waves then
			state.phase = "Victory"
		else
			state.phase = "Break"
			state.breakTicks = Config.breakTicks
		end
	end
end

-- Сервер передаёт длительность кадра один раз. События принадлежат только этому вызову.
function Waves.advance(state: State, seconds: number, combat: Combat?): { Event }
	local events: { Event } = {}
	if state.phase == "Preparation" or finished(state) then
		return events
	end
	local steps = Clock.advance(state.clock, seconds, state.speed, state.paused)
	for _ = 1, steps do
		step(state, events, combat)
		if finished(state) then
			break
		end
	end
	return events
end

return table.freeze(Waves)
