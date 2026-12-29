--!strict
local Contracts = require("./Contracts")
local Config = require("./ReactionConfig")
local Range = require("./Range")
local TowerConfig = require("./TowerConfig")

export type Tile = Contracts.RoadView & {
	cell: Contracts.Cell,
	waterBonus: number?,
	heatBonus: number,
	iceUntil: number?,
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

local function indexAt(distance: number): number
	return math.floor(distance + 0.5 + 1e-9) + 1
end

function Road.atDistance(road: State, distance: number): Tile
	return road[indexAt(distance)]
end

local function evaporate(tile: Tile, tick: number)
	tile.surface = "Dry"
	tile.meltUntil = nil
	tile.steam = true
	tile.steamUntil = tick + Config.steamTicks
end

-- Холод приходит только в момент попадания. Уже замёрзший участок
-- не продлевает свой срок и не передаёт удар на новую воду.
function Road.freeze(road: State, distance: number, tick: number): boolean
	local index = indexAt(distance)
	local function freezeTile(tile: Tile?): boolean
		if not tile or tile.surface ~= "Water" or tile.heated then
			return false
		end
		tile.surface = "Ice"
		tile.iceUntil = tick + Config.iceTicks
		tile.iceOrigin = index
		return true
	end
	if not freezeTile(road[index]) then
		return false
	end
	for _, direction in { -1, 1 } do
		local i = index + direction
		while freezeTile(road[i]) do
			i += direction
		end
	end
	return true
end

function Road.advance(road: State, tick: number)
	for _, tile in road do
		if tile.iceUntil and tick >= tile.iceUntil then
			tile.surface = "Water"
			tile.iceUntil, tile.iceOrigin = nil, nil
		end
		if tile.meltUntil and tick >= tile.meltUntil then
			evaporate(tile, tile.meltUntil)
		end
		tile.steam = tick < tile.steamUntil
	end
end

local function cover(tile: Tile, towers: { Contracts.Tower })
	tile.waterBonus = nil
	tile.heated = false
	tile.heatBonus = 0
	for _, tower in towers do
		local kind = tower.kind
		if kind ~= "Spring" and kind ~= "Brazier" then
			continue
		end
		local level = TowerConfig.levels[kind][tower.level]
		if not Range.touchesCell(tower.x, tower.y, level.radius, tile.cell.x, tile.cell.y) then
			continue
		end
		if kind == "Spring" then
			tile.waterBonus = math.max(tile.waterBonus or 0, level.bonusTicks)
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
			tile.iceUntil, tile.iceOrigin = nil, nil
			tile.meltUntil = nil
		elseif not tile.heated then
			tile.surface = if tile.iceUntil then "Ice" else "Water"
			tile.meltUntil = nil
		elseif tile.surface == "Ice" then
			tile.iceUntil, tile.iceOrigin = nil, nil
			tile.surface = "Water"
			tile.meltUntil = tick + Config.meltTicks
		elseif not suppressed and not tile.meltUntil then
			evaporate(tile, tick)
		end
	end
end

function Road.snapshot(road: State): { Contracts.RoadView }
	local view: { Contracts.RoadView } = {}
	for i, tile in road do
		view[i] = { surface = tile.surface, steam = tile.steam, heated = tile.heated, iceOrigin = tile.iceOrigin }
	end
	return view
end

return table.freeze(Road)
