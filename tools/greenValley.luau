--!strict
-- Локальная запечённая сцена Rojo. Никаких генераторов во время матча.
local map = require("../src/shared/GreenValley")
local format = string.format
local groups: { [string]: { string } } = {}
local order = {}
local function group(name: string)
	table.insert(order, name)
	groups[name] = {}
	return groups[name]
end

type Parts = { string }
local materials: {[string]: string} = {
	Meadow = "Grass", Sand = "Sand", Granite = "Slate", Sunlit = "Slate", Chip = "Slate",
	Plank = "WoodPlanks", Rail = "Wood", Post = "Wood", Trunk = "Wood",
	Current = "Ice", Shallows = "Ice", Fall = "Ice",
}
local function part(parent: Parts, name: string, color: number, x: number, y: number, z: number,
	w: number, h: number, d: number, angle: number?, shape: string?)
	local c, s = math.cos(angle or 0), math.sin(angle or 0)
	local rotation = format("%.6f,0,%.6f,0,1,0,%.6f,0,%.6f", c, s, -s, c)
	if shape == "Cylinder" then
		w, h = h, w -- В Roblox ось цилиндра направлена по X.
		rotation = "0,-1,0,1,0,0,0,0,1"
	end
	local r = math.floor(color / 65536) / 255
	local g = math.floor(color / 256) % 256 / 255
	local b = color % 256 / 255
	table.insert(parent, format(
		'{"Name":"%s","ClassName":"Part","Properties":{"Anchored":true,"CanCollide":false,"CanTouch":false,"CanQuery":false,'
		.. '"CastShadow":%s,"Material":"%s","Color":[%.5f,%.5f,%.5f],"Shape":"%s",'
		.. '"Size":[%.3f,%.3f,%.3f],"CFrame":[%.3f,%.3f,%.3f,%s]}}',
		name, tostring(y > 1), materials[name] or "SmoothPlastic", r, g, b, shape or "Block", w, h, d, x, y, z, rotation))
end

local function disc(parent: Parts, name: string, color: number, x: number, top: number, z: number, size: number, depth: number)
	part(parent, name, color, x, top - depth / 2, z, size, depth, size, 0, "Cylinder")
end

local function ball(parent: Parts, name: string, color: number, x: number, y: number, z: number, size: number)
	part(parent, name, color, x, y, z, size, size, size, 0, "Ball")
end

-- Плавные уступы по контуру острова. Небольшой перепад высот в местах стыка.
local land = group("Valley")
local halfX, halfZ = map.width * map.cellSize / 2, map.height * map.cellSize / 2
local function shelf(name: string, color: number, top: number, depth: number, apron: number)
	local w, d, r = halfX + apron, halfZ + apron, 18
	part(land, name, color, 0, top - depth / 2, 0, 2 * (w - r), depth, d * 2)
	for _, side in { -1, 1 } do
		part(land, name, color, side * (w - r / 2), top - depth / 2, 0, r, depth, 2 * (d - r))
		for _, endZ in { -1, 1 } do
			disc(land, name, color, side * (w - r), top - 0.04, endZ * (d - r), r * 2, depth)
		end
	end
end
shelf("Stone", 0x605365, -6.5, 6, 6)
shelf("Clay", 0xa06044, -3, 5, 8)
shelf("Turf", 0x4c944b, -1.2, 2.4, 9.5)
shelf("Meadow", 0x7cc55a, 0, 1.6, 10)

local woods, rocks, grass = group("Forest"), group("Rocks"), group("MeadowDetails")
local leaf = { 0x17865b, 0x3eaa48, 0x387f45, 0x60b433, 0x209966 }
local tips = { 0x36ac64, 0x83d045, 0x5aca58, 0xa7dd39, 0x55c644 }
local function tree(x: number, z: number, scale: number, n: number)
	local i = n % #leaf + 1
	disc(woods, "Moss", 0x619f3e, x, 0.035 + i * 0.006, z, scale * 7.3, 0.15)
	disc(woods, "Trunk", 0x845236, x, 5 * scale, z, 1.85 * scale, 5 * scale)
	if n % 3 == 0 then
		for k = 0, 2 do
			local size = (6 - k * 1.6) * scale
			part(woods, "Fir", if k == 2 then tips[i] else leaf[i], x, (4 + 2.35 * k) * scale, z,
				size, 3 * scale, size, 0.67 + n % 4 * 0.1)
		end
	else
		ball(woods, "Crown", leaf[i], x, 5 * scale, z, 7.3 * scale)
		ball(woods, "Crown", tips[i], x - 1.15 * scale, 7 * scale, z - scale * 0.45, 5.2 * scale)
		ball(woods, "Crown", leaf[i], x + 2.1 * scale, 4.35 * scale, z + scale, 4.5 * scale)
	end
end

local function boulder(x: number, z: number, i: number)
	disc(rocks, "Moss", 0x70ae42, x, 0.055, z, 7.6, 0.16)
	local a = (i % 5 - 2) * 0.27
	part(rocks, "Granite", 0x707688, x, 1.3, z, 5, 2.8, 4.6, a)
	part(rocks, "Sunlit", 0xa7afae, x - 0.25, 2.9, z, 4, 1.4, 3.9, a)
	part(rocks, "Chip", 0x919a9f, x + 2, 0.8, z + 1.9, 2.7, 1.7, 2.3, -a)
end

local stream: { number } = {}
for row, line in map.rows do
	for col = 1, map.width do
		local x, z = map.toWorld(col, row)
		local n = (col * 73 + row * 37 + row * col * 11) % 97
		local tile = line:sub(col, col)
		if tile == "T" then
			local scale = if row >= 8 then 0.43 + n % 4 * 0.06 else 0.8 + n % 6 * 0.07
			tree(x + n % 3 - 1, z + n % 5 * 0.4 - 0.8, scale, n)
		elseif tile == "^" then
			boulder(x, z, n)
		elseif tile == "~" or tile == "=" then
			if not stream[row] then
				stream[row] = x + map.cellSize / 2
			end
		elseif tile == "." and n % 4 == 0 then
			-- Низкие штрихи по краям клеток оставляют середину под башню.
			local side = if n % 8 == 0 then -1 else 1
			part(grass, "Blade", 0x68ae41, x + 2.8 * side, 0.04, z + 2.4, 1.2, 0.09, 0.5, 0.35)
			part(grass, "Blade", 0x9ed752, x + 1.9 * side, 0.05, z + 3, 1, 0.11, 0.45, -0.5)
			if n % 3 == 0 then
				ball(grass, "Buttercup", 0xffdf63, x + 3 * side, 0.23, z + 3, 0.63)
			end
		end
	end
end

-- Речка проходит под мостом. Блики и русло только в модели.
local river = group("River")
local function ribbon(name: string, color: number, width: number, top: number)
	local px, pz = stream[1], -halfZ - 10
	for i = 1, #stream + 1 do
		local x = stream[i] or stream[#stream]
		local z = if i > #stream then halfZ + 10 else (i - (map.height + 1) / 2) * map.cellSize
		local dx, dz = x - px, z - pz
		part(river, name, color, (px + x) / 2, top - 0.065 + i % 2 * 0.01, (pz + z) / 2,
			width, 0.13, math.sqrt(dx * dx + dz * dz), math.atan2(dx, dz))
		if i <= #stream then
			disc(river, name, color, x, top - 0.02 - i % 2 * 0.01, z, width, 0.12)
		end
		px, pz = x, z
	end
end
ribbon("Bank", 0x68ab48, 16, 0.055)
ribbon("Shallows", 0x70e2d5, 14.8, 0.11)
ribbon("Current", 0x23b7cf, 12, 0.165)
for i, x in stream do
	local _, z = map.toWorld(1, i)
	for _, side in { -1, 1 } do
		part(river, "Glint", 0xb9f9e9, x + side * 2, 0.2, z + side * 1.3, 0.4, 0.055, 2 + i % 3, 0.2 * side)
	end
end
local spill = stream[#stream]
part(river, "Fall", 0x32b7d5, spill, -6.35, halfZ + 10, 14, 12.9, 0.6)
for i = -3, 3 do
	part(river, "Foam", 0x83e7ec, spill + 2 * i, -3.4, halfZ + 10.36, 0.75, 7 + i % 3, 0.3)
	ball(river, "Foam", 0xc3faf3, spill + 2 * i, -12.4, halfZ + 10.5, 2.6 + i % 3 * 0.85)
end

-- Песок со скруглениями на внешних углах. Настил на той же отметке.
local road, bridge = group("Road"), group("Bridge")
local size = map.cellSize
local function roadLayer(i: number, x: number, z: number, name: string, color: number, width: number, top: number)
	local here = map.path[i]
	disc(road, name, color, x, top - 0.02, z, width, 0.22)
	for _, neighbor in { map.path[i - 1], map.path[i + 1] } do
		local dx, dz = neighbor.x - here.x, neighbor.y - here.y
		part(road, name, color, x + dx * size / 4, top - 0.11 + dz * dz * 0.01, z + dz * size / 4,
			if dx == 0 then width else size / 2, 0.22, if dz == 0 then width else size / 2)
	end
end
for i, cell in map.path do
	local x, z = map.toWorld(cell.x, cell.y)
	if map.tile(cell.x, cell.y) == "=" then
		part(bridge, "Bearer", 0x77412e, x, -0.02, z, size, 0.55, size)
		for j = 0, 3 do
			part(bridge, "Plank", if j % 2 == 0 then 0xe59c52 else 0xc87c3f,
				x - 3 + j * 2, 0.3, z, 1.86, 0.2, 7.95)
		end
		for _, sign in { -1, 1 } do
			local edge = z + 3.65 * sign
			part(bridge, "Rail", 0x935028, x, 1.16, edge, 8, 0.52, 0.48)
			for _, post in { x - 3.5, x + 3.5 } do
				disc(bridge, "Post", 0x74422d, post, 1.72, edge, 0.87, 2.2)
				disc(bridge, "Cap", 0xffc560, post, 1.92, edge, 0.94, 0.25)
			end
		end
	else
		roadLayer(i, x, z, "Rim", 0xc58a44, 8, 0.29)
		roadLayer(i, x, z, "Sand", 0xf6c578, 7.15, 0.39)
		if i % 3 ~= 0 then
			local prev = map.path[math.max(1, i - 1)]
			local offset = if i % 2 == 0 then -2.35 else 2.35
			disc(road, "Pebble", 0xeab667, x + offset * (cell.y - prev.y), 0.425,
				z + offset * (cell.x - prev.x), 0.87, 0.09)
		end
	end
end

local entrance, gate = group("Entrance"), group("Gate")
local start, finish = map.path[1], map.path[#map.path]
local startX, startZ = map.toWorld(start.x, start.y)
local endX, endZ = map.toWorld(finish.x, finish.y)
part(entrance, "Approach", 0xe9b86b, startX - 7, 0.14, startZ, 12, 0.38, size)
for _, side in { -1, 1 } do
	tree(startX - 9, startZ + 8.5 * side, if side == 1 then 0.68 else 1.2, 5)
	for j = 0, 2 do
		part(entrance, "Arrow", 0xe75037, startX - 8 + j * 3, 0.43, startZ + side * 0.95,
			3, 0.1, 0.96, side * 0.78)
	end
end
-- Шпили за границей поля не занимают соседние клетки. Босс стоит перед створками.
local gx = halfX + 4
disc(gate, "Goal", 0xf3a42d, endX, 0.44, endZ, 5.9, 0.16)
disc(gate, "Goal", 0x2466c7, endX, 0.47, endZ, 5, 0.11)
part(gate, "Seal", 0xffe68c, endX, 0.5, endZ, 2.45, 0.08, 2.45, math.pi / 4)
part(gate, "Doors", 0x784531, gx, 3.25, endZ, 1.3, 6.5, 8)
part(gate, "Lintel", 0xf6e6c6, gx, 7.2, endZ, 2.7, 1.45, 10)
for _, side in { -1, 1 } do
	local tz = endZ + 5.2 * side
	part(gate, "Tower", 0xe8c69f, gx, 4.1, tz, 5.2, 8.2, 5.2)
	part(gate, "Foot", 0x998487, gx, 1, tz, 5.8, 2, 5.8)
	part(gate, "Battlement", 0xffefd1, gx, 8.45, tz, 6, 1.5, 6)
	part(gate, "Window", 0x3c405d, gx, 5.4, tz + 2.64, 1.2, 2.6, 0.17)
	for j = 0, 2 do
		local w = 6.6 - 1.85 * j
		part(gate, "Roof", if j == 0 then 0x2353ad else 0x4288e4, gx, 9.7 + 1.2 * j, tz, w, 1.3, w)
	end
	ball(gate, "Finial", 0xffcb43, gx, 13.1, tz, 1.5)
	part(gate, "Brace", 0xffbc41, gx - 0.72, 3.2 + side * 1.6, endZ, 0.33, 0.65, 5.4)
end
part(gate, "Banner", 0x1558ae, gx - 1.45, 7.3, endZ, 0.5, 3.8, 3)
ball(gate, "Crest", 0xffd85a, gx - 1.63, 7.42, endZ, 1.7)

local models = {}
for _, name in order do
	table.insert(models, format('{"ClassName":"Model","Name":"%s","Children":[\n%s\n]}', name, table.concat(groups[name], ",\n")))
end
print('{"ClassName":"Model","Children":[\n' .. table.concat(models, ",\n") .. '\n]}')
