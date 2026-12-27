--!strict
local Storage = game:GetService("ReplicatedStorage")
local Map = require(Storage.Shared.GreenValley)
local Contracts = require(Storage.Shared.Contracts)

local function mount()
	local folder = Instance.new("Folder")
	folder.Name = "MatchWorld"
	folder.Parent = workspace

	local models: { [string]: Model } = {}
	local tiles: { [number]: Part } = {}
	local function model(key: string, kind: string): Model
		local existing = models[key]
		if existing then
			return existing
		end
		local clone = (Storage.Models[kind] :: Model):Clone()
		clone.Name = key
		clone.Parent = folder
		models[key] = clone
		return clone
	end

	local function render(snapshot: Contracts.Snapshot)
		local keep: { [string]: boolean } = {}
		for _, tower in snapshot.towers do
			local key = "Tower" .. tower.id
			local x, z = Map.toWorld(tower.x, tower.y)
			local instance = model(key, tower.kind)
			instance:PivotTo(CFrame.new(x, 0, z))
			instance:SetAttribute("Level", tower.level)
			keep[key] = true
		end
		for _, enemy in snapshot.enemies do
			local key = "Enemy" .. enemy.id
			local cell = Map.atDistance(enemy.distance)
			local x, z = Map.toWorld(cell.x, cell.y)
			model(key, enemy.kind):PivotTo(CFrame.new(x, 0.55, z))
			keep[key] = true
		end
		for key, instance in models do
			if not keep[key] then
				instance:Destroy()
				models[key] = nil
			end
		end
		for i, road in snapshot.road do
			local tile = tiles[i]
			if not tile then
				local cell = Map.path[i]
				local x, z = Map.toWorld(cell.x, cell.y)
				tile = Instance.new("Part")
				tile.Name = "Surface"
				tile.Anchored = true
				tile.CanCollide, tile.CanTouch, tile.CanQuery, tile.CastShadow = false, false, false, false
				tile.Size = Vector3.new(7.7, 0.08, 7.7)
				tile.Position = Vector3.new(x, 0.56, z)
				tile.Parent = folder
				tiles[i] = tile
			end
			tile.Color = if road.surface == "Ice" then Color3.fromRGB(180, 253, 255)
				elseif road.surface == "Water" then Color3.fromRGB(34, 157, 255) else Color3.fromRGB(255, 115, 47)
			tile.Transparency = if road.surface == "Dry" and not road.heated then 1 else 0.15
		end
	end

	return { render = render, destroy = function() folder:Destroy() end }
end

return mount
