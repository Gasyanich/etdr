--!strict
local depths = require("../src/shared/CrystalDepths")
local Contracts = require("../src/shared/Contracts")
local map: Contracts.Map = depths

assert(map.width == 41 and map.height == 23 and map.cellSize == 8)
assert(#map.path == 111)
local turns = {
	[1] = { 1, 8 },
	[6] = { 6, 8 },
	[10] = { 6, 4 },
	[21] = { 17, 4 },
	[29] = { 17, 12 },
	[41] = { 5, 12 },
	[46] = { 5, 17 },
	[72] = { 31, 17 },
	[77] = { 31, 12 },
	[83] = { 25, 12 },
	[88] = { 25, 7 },
	[98] = { 35, 7 },
	[105] = { 35, 14 },
	[111] = { 41, 14 },
}
for index, expected in turns do
	local cell = map.path[index]
	assert(cell.x == expected[1] and cell.y == expected[2])
end
local seen: { [number]: boolean } = {}
for i, cell in map.path do
	local key = cell.y * map.width + cell.x
	assert(not seen[key] and not depths.canBuild(cell.x, cell.y))
	seen[key] = true
	local bridge = i >= 60 and i <= 64
	local expected = if i == 1 then "S" elseif i == 111 then "B" elseif bridge then "=" else "#"
	assert(depths.tile(cell.x, cell.y) == expected)
	if i > 1 then
		local previous = map.path[i - 1]
		assert(math.abs(previous.x - cell.x) + math.abs(previous.y - cell.y) == 1)
		local middle = depths.atDistance(i - 1.5)
		assert(middle.x == (cell.x + previous.x) / 2 and middle.y == (cell.y + previous.y) / 2)
	end
end
assert(depths.atDistance(-1).x == 1 and depths.atDistance(110.1).x == 41)
for y, row in map.rows do
	for x = 1, map.width do
		local tile = row:sub(x, x)
		assert(depths.canBuild(x, y) == (tile == "."))
		assert((seen[y * map.width + x] == true) == (string.find("S#=B", tile, 1, true) ~= nil))
		local worldX, worldZ = depths.toWorld(x, y)
		local cell = depths.fromWorld(worldX, worldZ)
		assert(cell and cell.x == x and cell.y == y)
	end
end
assert(depths.canBuild(7, 5) and depths.canBuild(18, 9))
assert(depths.canBuild(39, 13) and depths.canBuild(39, 15))
assert(not depths.canBuild(0, 5) and not depths.canBuild(41, 24))
assert(not depths.canBuild(7.5, 5) and not depths.canBuild(0/0, 5))
local first = depths.fromWorld(-164, -92)
assert(first and first.x == 1 and first.y == 1)
assert(not depths.fromWorld(-164.01, 0) and not depths.fromWorld(164, 0))
assert(not depths.fromWorld(0, -92.01) and not depths.fromWorld(0, 92))
assert(not depths.fromWorld(0/0, 0) and not depths.fromWorld(0, math.huge))
local origin = depths.fromWorld(0, 0)
assert(origin and origin.x == 21 and origin.y == 12)
print("crystalDepths OK")
