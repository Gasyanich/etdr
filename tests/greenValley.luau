--!strict
local valley = require("../src/shared/GreenValley")
local Contracts = require("../src/shared/Contracts")
local map: Contracts.Map = valley

assert(map.width == 25 and map.height == 13 and map.cellSize == 8)
assert(#map.path == 34)
local turns = { [1] = { 1, 8 }, [6] = { 6, 8 }, [10] = { 6, 4 }, [21] = { 17, 4 }, [27] = { 17, 10 }, [34] = { 24, 10 } }
for index, expected in turns do
	local cell = map.path[index]
	assert(cell.x == expected[1] and cell.y == expected[2])
end
local seen: { [number]: boolean } = {}
for i, cell in map.path do
	local key = cell.y * map.width + cell.x
	assert(not seen[key] and not valley.canBuild(cell.x, cell.y))
	seen[key] = true
	local bridge = i == 16 or i == 17
	local expected = if i == 1 then "S" elseif i == 34 then "B" elseif bridge then "=" else "#"
	assert(valley.tile(cell.x, cell.y) == expected)
	if i > 1 then
		local previous = map.path[i - 1]
		assert(math.abs(previous.x - cell.x) + math.abs(previous.y - cell.y) == 1)
		local middle = valley.atDistance(i - 1.5)
		assert(middle.x == (cell.x + previous.x) / 2 and middle.y == (cell.y + previous.y) / 2)
	end
end
assert(valley.atDistance(-1).x == 1 and valley.atDistance(33.1).x == 24)
for y, row in map.rows do
	for x = 1, map.width do
		local tile = row:sub(x, x)
		assert(valley.canBuild(x, y) == (tile == "."))
		assert((seen[y * map.width + x] == true) == (string.find("S#=B", tile, 1, true) ~= nil))
		local worldX, worldZ = valley.toWorld(x, y)
		local cell = valley.fromWorld(worldX, worldZ)
		assert(cell and cell.x == x and cell.y == y)
	end
end
assert(valley.canBuild(7, 5) and valley.canBuild(18, 9))
assert(valley.canBuild(23, 9) and valley.canBuild(23, 11))
assert(not valley.canBuild(0, 5) and not valley.canBuild(25, 14))
assert(not valley.canBuild(7.5, 5) and not valley.canBuild(0/0, 5))
local first = valley.fromWorld(-100, -52)
assert(first and first.x == 1 and first.y == 1)
assert(not valley.fromWorld(-100.01, 0) and not valley.fromWorld(100, 0))
assert(not valley.fromWorld(0, -52.01) and not valley.fromWorld(0, 52))
assert(not valley.fromWorld(0/0, 0) and not valley.fromWorld(0, math.huge))
local origin = valley.fromWorld(0, 0)
assert(origin and origin.x == 13 and origin.y == 7)
print("greenValley OK")
