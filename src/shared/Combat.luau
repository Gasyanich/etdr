--!strict
local Contracts = require("./Contracts")
local CrystalDepths = require("./CrystalDepths")
local Range = require("./Range")
local Config = require("./ReactionConfig")
local Road = require("./Road")
local Status = require("./Status")
local TowerConfig = require("./TowerConfig")
local Waves = require("./Waves")

type Tower = Contracts.Tower
type Enemy = Waves.Enemy
type Effect = Contracts.Effect

export type State = {
	road: Road.State,
	lastShot: { [number]: number },
	flying: { [number]: { Effect } },
	effects: { Effect },
}

local Combat = {}

function Combat.new(): State
	return {
		road = Road.new(CrystalDepths.path),
		lastShot = {},
		flying = {},
		effects = {},
	}
end

function Combat.remove(state: State, towerId: number)
	state.lastShot[towerId] = nil
	state.flying[towerId] = nil
end

local function hit(state: State, tick: number, towerId: number, level: number, attack: Contracts.Attack, enemy: Enemy)
	local kind: Contracts.TowerKind = if attack == "Shard" then "Catapult" else attack
	local stats = TowerConfig.levels[kind][level]
	local damage = Status.hit(enemy, attack, stats, tick)
	local effect: Effect = {
		tick = tick, kind = "Hit", attack = attack, towerId = towerId, level = level,
		enemyId = enemy.id, distance = enemy.distance, damage = damage,
	}
	table.insert(state.effects, effect)
end

local function inRange(enemy: Enemy, x: number, y: number, radius: number): boolean
	local point = CrystalDepths.atDistance(enemy.distance)
	return Range.contains(x, y, radius, point.x, point.y)
end

local function land(state: State, waves: Waves.State, shot: Effect, target: Enemy)
	local level = shot.level
	hit(state, waves.tick, shot.towerId, level, shot.attack, target)
	if shot.attack ~= "Catapult" then
		return
	end
	if Road.freeze(state.road, target.distance, waves.tick) then
		-- Движение ещё впереди. Не повторяем контакт со статусами в этом шаге.
		for _, enemy in waves.enemies do
			if Road.atDistance(state.road, enemy.distance).surface == "Ice" then
				enemy.speedScale = Config.iceSpeed
			end
		end
	end
	local radius = TowerConfig.levels.Catapult[level].splashRadius
	if radius == 0 then
		return
	end
	local center = CrystalDepths.atDistance(target.distance)
	for _, enemy in waves.enemies do
		if enemy ~= target and enemy.hp > 0 and inRange(enemy, center.x, center.y, radius) then
			hit(state, waves.tick, shot.towerId, level, "Shard", enemy)
		end
	end
end

local function fire(state: State, waves: Waves.State, tower: Tower)
	local kind = tower.kind
	if kind ~= "Catapult" and kind ~= "Obelisk" and kind ~= "Geyser" then
		return
	end
	local stats = TowerConfig.levels[kind][tower.level]
	local previous = state.lastShot[tower.id]
	if previous and waves.tick - previous < stats.intervalTicks then
		return
	end
	local targets: { Enemy } = {}
	for _, enemy in waves.enemies do
		if enemy.hp > 0 and inRange(enemy, tower.x, tower.y, stats.radius) then
			table.insert(targets, enemy)
		end
	end
	if #targets == 0 then
		return
	end
	state.lastShot[tower.id] = waves.tick
	table.sort(targets, function(a: Enemy, b: Enemy)
		return if a.distance == b.distance then a.id < b.id else a.distance > b.distance
	end)
	for i = 1, if kind == "Geyser" then #targets else math.min(#targets, stats.targets) do
		local enemy = targets[i]
		local shot: Effect = {
			tick = waves.tick, kind = "Shot", attack = kind, towerId = tower.id, level = tower.level,
			enemyId = enemy.id, distance = enemy.distance, landsAt = waves.tick + stats.flightTicks,
		}
		table.insert(state.effects, table.clone(shot))
		if stats.flightTicks == 0 then
			land(state, waves, shot, enemy)
		else
			local flights = state.flying[tower.id] or {}
			table.insert(flights, shot)
			state.flying[tower.id] = flights
		end
	end
end

local function findTarget(waves: Waves.State, id: number): Enemy?
	for _, enemy in waves.enemies do
		if enemy.id == id and enemy.hp > 0 then
			return enemy
		end
	end
	return nil
end

-- Прорыв и удаление погибших происходят после боя. Перед отправкой убираем
-- снаряды без цели, даже если на этом же шаге волна или матч закончились.
function Combat.prune(state: State, waves: Waves.State)
	if waves.phase == "Victory" or waves.phase == "Defeat" then
		table.clear(state.flying)
		return
	end
	for towerId, flights in state.flying do
		for i = #flights, 1, -1 do
			if not findTarget(waves, flights[i].enemyId) then
				table.remove(flights, i)
			end
		end
		if #flights == 0 then
			state.flying[towerId] = nil
		end
	end
end

function Combat.step(state: State, waves: Waves.State, towers: { Tower })
	local tick = waves.tick
	Road.advance(state.road, tick)
	for _, enemy in waves.enemies do
		Status.contact(enemy, Road.atDistance(state.road, enemy.distance), tick)
	end
	-- Economy хранит башни в порядке установки. Мгновенный удар Гейзера
	-- должен чередоваться с попаданиями ранее выпущенных снарядов.
	for _, tower in towers do
		local flights = state.flying[tower.id]
		if flights then
			local i = 1
			while i <= #flights do
				local shot = flights[i]
				if tick >= assert(shot.landsAt) then
					table.remove(flights, i)
					local target = findTarget(waves, shot.enemyId)
					if target then
						land(state, waves, shot, target)
					end
				else
					i += 1
				end
			end
		end
		fire(state, waves, tower)
	end
	for _, enemy in waves.enemies do
		Status.finish(enemy, tick)
	end
end

return table.freeze(Combat)
