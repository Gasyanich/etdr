--!strict
local Storage = game:GetService("ReplicatedStorage")
local Shared = Storage.Shared
local Map = require(Shared.GreenValley)
local Catalog = require(Shared.TowerConfig)
local Range = require(Shared.Range)
local Controls = require(Shared.Controls)

local function mount()
	local folder = Instance.new("Folder")
	folder.Name = "Placement"
	folder.Parent = workspace
	local key = ""

	local function mark(size: Vector3, cf: CFrame, color: Color3)
		local part = Instance.new("Part")
		part.Name = "Guide"
		part.Anchored = true
		part.CanCollide, part.CanTouch, part.CanQuery, part.CastShadow = false, false, false, false
		part.Material = Enum.Material.Neon
		part.Color = color
		part.Size, part.CFrame = size, cf
		part.Parent = folder
		return part
	end

	local function render(state: Controls.State)
		local cell, tower = state.cell, Controls.tower(state)
		local kind = state.kind or (tower and tower.kind)
		if not cell or not kind then
			if key ~= "" then
				key = ""
				folder:ClearAllChildren()
			end
			return
		end
		local invalid = state.kind and Controls.reason(state)
		local level = if tower then tower.level else 1
		local nextKey = table.concat({kind, cell.x, cell.y, level, invalid or "", if tower then "tower" else "new"}, "/")
		if key == nextKey then
			return
		end
		key = nextKey
		folder:ClearAllChildren()
		local color = if invalid then Color3.fromRGB(255, 56, 70) else Color3.fromRGB(255, 246, 115)
		local x, z = Map.toWorld(cell.x, cell.y)
		local center = CFrame.new(x, 0.77, z)
		local stats = Catalog.levels[kind][level]
		local radius = stats.radius * Map.cellSize
		local segments = 48
		local length = 2 * radius * math.tan(math.pi / segments)
		for index = 1, segments do
			local cf = center * CFrame.Angles(0, 2 * math.pi * index / segments, 0)
			mark(Vector3.new(length + 0.04, 0.12, 0.31), cf * CFrame.new(0, 0, radius), color)
		end
		for side = 1, 4 do
			local cf = center * CFrame.Angles(0, side * math.pi / 2, 0)
			mark(Vector3.new(8, 0.2, 0.55), cf * CFrame.new(0, 0, 3.75), color)
		end
		for _, tile in Map.path do
			local covered = if stats.damage > 0 then Range.contains(cell.x, cell.y, stats.radius, tile.x, tile.y)
				else Range.touchesCell(cell.x, cell.y, stats.radius, tile.x, tile.y)
			if covered then
				local tx, tz = Map.toWorld(tile.x, tile.y)
				local dot = mark(Vector3.new(1.35, 0.13, 1.35), CFrame.new(tx, 0.8, tz) * CFrame.Angles(0, math.pi / 4, 0), color)
				dot.Name = "Coverage"
			end
		end
		if not tower then
			local ghost = (Storage.Models[kind] :: Model):Clone()
			ghost.Name = "Ghost"
			for _, part in ghost:GetDescendants() do
				if part:IsA("BasePart") then
					part.LocalTransparencyModifier = 0.52
				end
			end
			ghost:PivotTo(center)
			ghost.Parent = folder
		end
	end
	return { render = render, destroy = function() folder:Destroy() end }
end

return mount
