--!strict
local Config = require("./ReactionConfig")
local Contracts = require("./Contracts")
local Road = require("./Road")
local TowerConfig = require("./TowerConfig")
local Waves = require("./Waves")

type Enemy = Waves.Enemy
export type Attack = Contracts.Attack
local Status = {}

local function wet(enemy: Enemy, tick: number)
	enemy.status = "Wet"
	-- Выход или заморозку обнаружим на следующем шаге после последнего контакта.
	enemy.statusUntil = tick + Config.wetTicks + (if enemy.waterBonus then 1 + enemy.waterBonus else 0)
	enemy.nextBurn = nil
end

local function heat(enemy: Enemy, tick: number, bonus: number, ignite: boolean)
	if enemy.status == "Wet" or (enemy.status == nil and not ignite) then
		enemy.status = "Warm"
		enemy.statusUntil = tick + Config.warmTicks + bonus
	else
		enemy.status = "Burning"
		enemy.nextBurn = enemy.nextBurn or tick + Config.burnInterval
		enemy.statusUntil = tick + Config.burnInterval * Config.burnCount
	end
end

-- До попаданий, один раз за игровой шаг. Облако не участвует в расчёте.
function Status.contact(enemy: Enemy, tile: Road.Tile, tick: number)
	if enemy.hp <= 0 then
		return
	end
	if enemy.statusUntil and tick >= enemy.statusUntil and enemy.status ~= "Burning" then
		enemy.status = nil
		enemy.statusUntil = nil
	end
	enemy.speedScale = if tile.surface == "Ice" then Config.iceSpeed * (tile.coldScale or 1) else 1
	enemy.waterBonus = if tile.surface == "Water" then tile.waterBonus else nil
	local heated = tile.heated and tile.surface == "Dry"
	if tile.surface == "Water" then
		wet(enemy, tick)
	elseif heated and not enemy.wasHeated then
		heat(enemy, tick, tile.heatBonus, false)
	end
	enemy.wasHeated = heated
end

local function damage(enemy: Enemy, amount: number): number
	local dealt = math.min(enemy.hp, math.round(amount))
	enemy.hp -= dealt
	return dealt
end

-- Параметры зафиксированы при выстреле, статус читаем при попадании.
function Status.hit(enemy: Enemy, attack: Attack, level: TowerConfig.Level, tick: number): number
	if enemy.hp <= 0 then
		return 0
	end
	local amount = level.damage
	if attack == "Shard" then
		amount = level.splashDamage
	elseif attack == "Catapult" and enemy.status == "Wet" then
		amount *= level.wetMultiplier
	elseif enemy.status == "Warm" then
		if attack == "Obelisk" then
			amount *= Config.warmFire
		elseif attack == "Geyser" then
			amount *= Config.warmWater
		end
	end
	local dealt = damage(enemy, amount)
	if enemy.hp > 0 then
		if attack == "Obelisk" then
			heat(enemy, tick, 0, true)
		elseif attack == "Geyser" then
			wet(enemy, tick)
		end
	end
	return dealt
end

-- После всех попаданий, чтобы тушение отменяло даже уже назначенный на этот шаг урон.
function Status.finish(enemy: Enemy, tick: number): number
	if enemy.hp <= 0 or enemy.status ~= "Burning" then
		return 0
	end
	local dealt = 0
	if enemy.nextBurn and tick >= enemy.nextBurn then
		dealt = damage(enemy, Config.burnDamage)
		enemy.nextBurn += Config.burnInterval
	end
	if enemy.statusUntil and tick >= enemy.statusUntil then
		enemy.status = nil
		enemy.statusUntil = nil
		enemy.nextBurn = nil
	end
	return dealt
end

return table.freeze(Status)
