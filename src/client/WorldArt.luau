--!strict
local Storage = game:GetService("ReplicatedStorage")
local Map = require(Storage.Shared.GreenValley)
local Contracts = require(Storage.Shared.Contracts)

local Art = {}
local rgb, v = Color3.fromRGB, Vector3.new
local water, ice, fire = rgb(14, 180, 255), rgb(146, 248, 255), rgb(255, 87, 30)
Art.colors = {
	Spring = water, Geyser = water, Crystal = ice, Catapult = ice, Shard = ice,
	Obelisk = fire, Brazier = fire,
}

function Art.part(parent: Instance, name: string, cf: CFrame, size: Vector3, color: Color3, shape: Enum.PartType?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = false, false, false, false
	p.Material = Enum.Material.Neon
	p.Shape = shape or Enum.PartType.Block
	p.Size, p.CFrame, p.Color = size, cf, color
	p.Parent = parent
	return p
end

function Art.position(distance: number): Vector3
	local point = Map.atDistance(distance)
	local x, z = Map.toWorld(point.x, point.y)
	return v(x, 0.6, z)
end

function Art.clone(parent: Instance, kind: string, name: string, cf: CFrame): Model
	local clone = (Storage.Models[kind] :: Model):Clone()
	clone.Name = name
	if Map.cellSize ~= 8 then
		clone:ScaleTo(Map.cellSize / 8)
	end
	clone:PivotTo(cf)
	clone.Parent = parent
	return clone
end

function Art.tower(parent: Instance, kind: Contracts.TowerKind, name: string, cell: Contracts.Cell): Model
	local x, z = Map.toWorld(cell.x, cell.y)
	local angle = if kind == "Catapult" then math.rad(70) else 0
	return Art.clone(parent, kind, name, CFrame.new(x, 0, z) * CFrame.Angles(0, angle, 0))
end

function Art.level(model: Model, tower: Contracts.Tower)
	local level = tower.level
	if model:GetAttribute("Level") == level then
		return
	end
	model:SetAttribute("Level", level)
	local color = Art.colors[tower.kind]
	-- Светящиеся спутники по бокам оставляют открытым силуэт самой башни.
	local pos = model:GetPivot().Position
	for i = 2, level do
		local name = "Spark" .. i
		if not model:FindFirstChild(name) then
			local cf = CFrame.new(pos + v(if i == 2 then -3 else 3, 5, 0.5)) * CFrame.Angles(0.6, 0, 0.78)
			Art.part(model, name, cf, v(1.35, 1.35, 1.35), color)
		end
	end
end

return Art
