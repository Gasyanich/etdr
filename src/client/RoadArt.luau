--!strict
local Shared = game:GetService("ReplicatedStorage").Shared
local Contracts = require(Shared.Contracts)
local Map = require(Shared.GreenValley)
local Art = require(script.Parent:WaitForChild("WorldArt"))

local rgb, v = Color3.fromRGB, Vector3.new
type Layer = {layer: Folder, tile: Contracts.RoadView, update: (number) -> ()}

local function draw(folder: Folder, i: number, tile: Contracts.RoadView, delay: number): Layer
	local layer = Instance.new("Folder")
	layer.Name = "Road" .. i
	layer.Parent = folder
	local center = CFrame.new(Art.position(i - 1))
	local pattern = center * CFrame.Angles(0, math.pi / 2 * (i % 4), 0)
	local ripples: {Part} = {}
	local cracks: {Part} = {}
	local steam: {Part} = {}
	if tile.surface ~= "Dry" or tile.heated then
		local color = if tile.surface == "Ice" then rgb(157, 241, 252)
			elseif tile.surface == "Water" then rgb(20, 149, 246) else rgb(255, 101, 34)
		local surface = Art.part(layer, tile.surface, center * CFrame.new(0, -0.035, 0), v(7.84, 0.07, 7.84), color)
		surface.Material = Enum.Material.SmoothPlastic
		surface.Transparency = if tile.surface == "Dry" then 0.25 else 0.1
	end
	if tile.surface == "Water" then
		for j = 1, 3 do
			local p = Art.part(layer, "Ripple", pattern, v(if j == 2 then 3 else 1.8, 0.06, 0.4), rgb(154, 253, 255), Enum.PartType.Ball)
			table.insert(ripples, p)
		end
	elseif tile.surface == "Ice" then
		local function crack(x: number, z: number, dx: number, dz: number)
			local length = math.sqrt(dx * dx + dz * dz)
			local cf = pattern * CFrame.new(x + dx/2, 0.045, z + dz/2) * CFrame.Angles(0, -math.atan2(dz, dx), 0)
			local p = Art.part(layer, "Crack", cf, v(length + 0.17, 0.06, 0.42), rgb(62, 115, 193))
			p.Material = Enum.Material.SmoothPlastic
			table.insert(cracks, p)
		end
		crack(-3.55, -1.8, 3.65, 1)
		crack(0.1, -0.8, -0.75, 2.3)
		crack(-0.65, 1.5, 3.75, 1.95)
		crack(0.1, -0.8, 2.65, -2.6)
		Art.part(layer, "Glint", pattern * CFrame.new(-2.2, 0.05, 2) * CFrame.Angles(0, 0.78, 0),
			v(1.05, 0.08, 1.05), rgb(245, 255, 255))
	end
	if tile.heated then
		for _, sign in {-1, 1} do
			local cf = pattern * CFrame.new(2 * sign, 0.06, 2.25 * sign) * CFrame.Angles(0, 0.75, 0)
			Art.part(layer, "Heat", cf, v(1.7, 0.08, 1.7), rgb(255, 68, 18))
			Art.part(layer, "Ember", cf * CFrame.new(0, 0.05, 0), v(1, 0.06, 1), rgb(255, 222, 42))
		end
	end
	if tile.steam then
		for j = 1, 3 do
			local p = Art.part(layer, "Steam", center, Vector3.one * (if j == 2 then 3.6 else 2.75),
				rgb(250, 249, 255), Enum.PartType.Ball)
			p.Material, p.Transparency = Enum.Material.SmoothPlastic, 0.34
			table.insert(steam, p)
		end
	end
	local function update(seconds: number)
		delay -= seconds
		local phase = i * 2.3 - delay * 3.5
		for j, p in ripples do
			p.CFrame = pattern * CFrame.new(math.sin(phase + j * 2) * 1.5, 0.07, (j - 2) * 2.4)
		end
		for j, p in steam do
			p.Position = center.Position + v((j-2) * 1.75, (if j == 2 then 3 else 2.2) + math.sin(phase + j)*0.45, -1)
		end
		if #cracks > 0 then
			for _, p in cracks do
				p.Transparency = math.clamp(0.8 + delay * 8, 0, 0.8)
			end
			if delay <= -0.1 then
				table.clear(cracks)
			end
		end
	end
	update(0)
	return {layer = layer, update = update, tile = tile}
end

local function mount(folder: Folder)
	local tiles: {[number]: Layer} = {}
	local function render(snapshot: Contracts.Snapshot)
		for i, tile in snapshot.road do
			local old = tiles[i]
			if old then
				local prev = old.tile
				if tile.surface == prev.surface and tile.heated == prev.heated and tile.steam == prev.steam then
					continue
				end
				old.layer:Destroy()
				tiles[i] = nil
			end
			if tile.surface == "Dry" and not tile.steam and not tile.heated then
				continue
			end
			local delay = -1
			if tile.surface == "Ice" and not snapshot.paused and not (old and old.tile.surface == "Ice") then
				local cell = Map.path[i]
				delay = 0.36
				for _, tower in snapshot.towers do
					if tower.kind == "Crystal" then
						delay = math.min(delay, 0.04 * (math.abs(cell.x - tower.x) + math.abs(cell.y - tower.y)))
					end
				end
			end
			tiles[i] = draw(folder, i, tile, delay)
		end
	end
	return {render = render, update = function(dt: number)
		for _, tile in tiles do
			tile.update(dt)
		end
	end}
end

return mount
