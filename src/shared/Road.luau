--!strict
local Contracts = require("./Contracts")
local Config = require("./ReactionConfig")
local Range = require("./Range")
local TowerConfig = require("./TowerConfig")

export type Tile = Contracts.RoadView & {
	cell: Contracts.Cell,
	waterBonus: number?,
	heatBonus: number,
	coldScale: number?,
	meltUntil: number?,
	steamUntil: number,
}
export type State = { Tile }

local Road = {}

function Road.new(path: { Contracts.Cell }): State
	local road: State = {}
	for _, cell in path do
		local tile: Tile = {
			cell = cell,
			surface = "Dry",
			heated = false,
			steam = false,
			heatBonus = 0,
			steamUntil = 0,
		}
		table.insert(road, tile)
	end
	return road
end

function Road.atDistance(road: State, distance: number): Tile
	return road[math.floor(distance + 0.5 + 1e-9) + 1]
end

local function evaporate(tile: Tile, tick: number)
	tile.surface = "Dry"
	tile.meltUntil = nil
	tile.steam = true
	tile.steamUntil = tick + Config.steamTicks
end

-- Связность задаёт маршрут. Талая вода проводит холод, но сама пока не замерзает.
local function freezePools(road: State)
	local first = 1
	while first <= #road do
		if road[first].surface == "Dry" then
			first += 1
			continue
		end
		local after = first
		local frozen = false
		while after <= #road and road[after].surface ~= "Dry" do
			frozen = frozen or road[after].coldScale ~= nil
			after += 1
		end
		for i = first, after - 1 do
			local tile = road[i]
			tile.surface = if frozen and not tile.heated then "Ice" else "Water"
		end
		first = after
	end
end

function Road.advance(road: State, tick: number)
	local split = false
	for _, tile in road do
		if tile.meltUntil and tick >= tile.meltUntil then
			evaporate(tile, tile.meltUntil)
			split = true
		end
		tile.steam = tick < tile.steamUntil
	end
	if split then
		freezePools(road)
	end
end

local function cover(tile: Tile, towers: { Contracts.Tower })
	tile.waterBonus = nil
	tile.coldScale = nil
	tile.heated = false
	tile.heatBonus = 0
	for _, tower in towers do
		local kind = tower.kind
		if kind ~= "Spring" and kind ~= "Crystal" and kind ~= "Brazier" then
			continue
		end
		local level = TowerConfig.levels[kind][tower.level]
		if not Range.touchesCell(tower.x, tower.y, level.radius, tile.cell.x, tile.cell.y) then
			continue
		end
		if kind == "Spring" then
			tile.waterBonus = math.max(tile.waterBonus or 0, level.bonusTicks)
		elseif kind == "Crystal" then
			tile.coldScale = math.min(tile.coldScale or 1, level.slowScale)
		else
			tile.heated = true
			tile.heatBonus = math.max(tile.heatBonus, level.bonusTicks)
		end
	end
end

-- Перестройка поля в текущий момент. Союз источников не зависит от порядка башен.
function Road.refresh(road: State, towers: { Contracts.Tower }, tick: number)
	Road.advance(road, tick)
	for _, tile in road do
		local suppressed = tile.heated and tile.waterBonus ~= nil and tile.surface == "Dry"
		cover(tile, towers)
		if tile.waterBonus == nil then
			tile.surface = "Dry"
			tile.meltUntil = nil
		elseif not tile.heated then
			tile.surface = "Water"
			tile.meltUntil = nil
		elseif tile.surface == "Ice" then
			tile.surface = "Water"
			tile.meltUntil = tick + Config.meltTicks
		elseif not suppressed and not tile.meltUntil then
			evaporate(tile, tick)
		end
	end
	freezePools(road)
end

function Road.snapshot(road: State): { Contracts.RoadView }
	local view: { Contracts.RoadView } = {}
	for i, tile in road do
		view[i] = { surface = tile.surface, steam = tile.steam, heated = tile.heated }
	end
	return view
end

return table.freeze(Road)
