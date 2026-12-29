--!strict
local Storage = game:GetService("ReplicatedStorage")
local Map = require(Storage.Shared.GreenValley)
local Contracts = require(Storage.Shared.Contracts)
local Particles = require(script.Parent:WaitForChild("Particles"))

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

local enemyScale: {[string]: number} = {Goblin = 1.36, Rider = 1.19, Ogre = 1.21, Troll = 1.24}

function Art.clone(parent: Instance, kind: string, name: string, cf: CFrame): Model
	local clone = (Storage.Models[kind] :: Model):Clone()
	clone.Name = name
	local scale = (enemyScale[kind] or 1) * Map.cellSize / 8
	if scale ~= 1 then
		clone:ScaleTo(scale)
	end
	clone:PivotTo(cf)
	clone.Parent = parent
	return clone
end

function Art.tower(parent: Instance, kind: Contracts.TowerKind, name: string, cell: Contracts.Cell): Model
	local x, z = Map.toWorld(cell.x, cell.y)
	local angle = if kind == "Catapult" then math.rad(90) else 0
	return Art.clone(parent, kind, name, CFrame.new(x, 0, z) * CFrame.Angles(0, angle, 0))
end

function Art.muzzle(model: Model): Vector3
	local muzzle = assert(model.PrimaryPart):FindFirstChild("Muzzle") :: Attachment
	return muzzle.WorldPosition
end

function Art.level(model: Model, tower: Contracts.Tower)
	local level = tower.level
	if model:GetAttribute("Level") == level then
		return
	end
	model:SetAttribute("Level", level)
	local color = Art.colors[tower.kind]
	local root = assert(model.PrimaryPart)
	if not root:FindFirstChild("Muzzle") then
		local mount = Instance.new("Attachment")
		mount.Name = "Muzzle"
		local height = model:GetExtentsSize().Y
		mount.Position = if tower.kind == "Catapult" then v(0, height - 1, -2.35)
			else v(0, height * 0.79, 0)
		mount.Parent = root
		local style = if color == water then "Spray" elseif color == ice then "Frost" else "Embers"
		Particles.emit(root, mount.Position, style, if style == "Spray" then 12 else 5, 1.45)
		if tower.kind == "Brazier" then
			Particles.emit(root, mount.Position - v(0, 1, 0), "Flame", 15, 4)
		elseif tower.kind == "Obelisk" then
			Particles.emit(root, mount.Position, "Flame", 8, 2.6)
		end
	end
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
