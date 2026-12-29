--!strict
local Shared = game:GetService("ReplicatedStorage").Shared
local Contracts = require(Shared.Contracts)
local Map = require(Shared.GreenValley)
local Art = require(script.Parent:WaitForChild("WorldArt"))
local Particles = require(script.Parent:WaitForChild("Particles"))

local rgb, v = Color3.fromRGB, Vector3.new
type Layer = {layer: Folder, tile: Contracts.RoadView, update: (number) -> ()}

-- У Ball видимый диаметр ограничен самой короткой осью детали.
local function oval(parent: Folder, name: string, cf: CFrame, size: Vector3, color: Color3): Part
	local part = Art.part(parent, name, cf, size, color)
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Sphere
	mesh.Parent = part
	return part
end

local function draw(folder: Folder, i: number, tile: Contracts.RoadView, delay: number): Layer
	local layer = Instance.new("Folder")
	layer.Name = "Road" .. i
	layer.Parent = folder
	local center = CFrame.new(Art.position(i - 1))
	local pattern = center * CFrame.Angles(0, math.pi / 2 * (i % 4), 0)
	local ripples: {Part} = {}
	local cracks: {Part} = {}
	if tile.surface ~= "Dry" or tile.heated then
		local color = if tile.surface == "Ice" then rgb(143, 226, 255)
			elseif tile.surface == "Water" then rgb(12, 144, 227) else rgb(203, 73, 21)
		local surface = Art.part(layer, tile.surface, center * CFrame.new(0, -0.035, 0), v(8, 0.07, 8), color)
		surface.Material = if tile.surface == "Dry" then Enum.Material.CrackedLava else Enum.Material.Ice
		surface.Transparency = if tile.surface == "Dry" then 0.28 else 0.12
		if tile.surface == "Water" then
			-- Светлая кайма только по открытым берегам, без сетки поперёк лужи.
			local cell = Map.path[i]
			for _, side in {{1, 0}, {-1, 0}, {0, 1}, {0, -1}} do
				local x, z = side[1], side[2]
				local symbol = Map.tile(cell.x + x, cell.y + z)
				if not symbol or not string.find("#=SB", symbol, 1, true) then
					local cf = center * CFrame.new(3.82*x, 0.04, 3.82*z)
					local foam = oval(layer, "Foam", cf, v(0.35+7.6*math.abs(z), 0.07,
						0.35+7.6*math.abs(x)), rgb(109, 238, 250))
					foam.Transparency = 0.28
				end
			end
		end
	end
	if tile.surface == "Water" then
		for j = 1, 3 do
			local p = oval(layer, "Ripple", center, v(if j == 2 then 3.6 else 2.2, 0.06, 0.32), rgb(154, 253, 255))
			table.insert(ripples, p)
		end
	elseif tile.surface == "Ice" then
		local function crack(x: number, z: number, dx: number, dz: number)
			local length = math.sqrt(dx * dx + dz * dz)
			local cf = pattern * CFrame.new(x + dx/2, 0.045, z + dz/2) * CFrame.Angles(0, -math.atan2(dz, dx), 0)
			local p = Art.part(layer, "Crack", cf, v(length + 0.12, 0.06, 0.27), rgb(62, 115, 193))
			p.Material = Enum.Material.SmoothPlastic
			table.insert(cracks, p)
		end
		crack(-3.55, -1.8, 3.65, 1)
		crack(0.1, -0.8, -0.75, 2.3)
		crack(-0.65, 1.5, 3.75, 1.95)
		crack(0.1, -0.8, 2.65, -2.6)
		crack(1.42, -2.1, 1.45, 0.15)
		crack(-0.65, 1.5, -1.65, 0.35)
		local glint = Art.part(layer, "Glint", pattern * CFrame.new(-2.2, 0.05, 2) * CFrame.Angles(0, 0.78, 0),
			v(1.05, 0.08, 1.05), rgb(245, 255, 255))
		Particles.emit(glint, Vector3.zero, "Frost", 1.2, 1.8)
	end
	if tile.heated then
		for _, sign in {-1, 1} do
			local cf = pattern * CFrame.new((1.5 + math.sin(i)*0.8) * sign, 0.06, 2.25 * sign)
				* CFrame.Angles(0, i + sign, 0)
			local heat = oval(layer, "Heat", cf, v(2.1, 0.08, 0.34), rgb(255, 117, 18))
			Particles.emit(heat, Vector3.zero, "Embers", 3, 1.25)
			if tile.surface == "Dry" then
				Particles.emit(heat, Vector3.zero, "Flame", 14, 3.2)
			end
		end
	end
	if tile.steam then
		local vent = Art.part(layer, "Steam", center, Vector3.one, rgb(255, 255, 255))
		vent.Transparency = 1
		Particles.emit(vent, v(0, 1.6, -1.6), "Steam", 7, 8):Emit(4)
	end
	local function update(seconds: number)
		delay -= seconds
		local phase = i * 2.3 - delay * 3.5
		for j, p in ripples do
			local wave = phase * 0.58 + j * 2
			p.CFrame = center * CFrame.new(math.sin(wave) * 1.5, 0.07, (j - 2) * 2.2 + 0.55*math.cos(wave))
				* CFrame.Angles(0, 0.25 * math.sin(wave), 0)
			p.Transparency = 0.42 + 0.35 * math.cos(wave)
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
