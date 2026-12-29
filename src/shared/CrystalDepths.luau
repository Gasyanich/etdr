--!strict
local Contracts = require("./Contracts")
type Cell = Contracts.Cell

-- Общий план пещеры для сервера, клиента и генератора модели.
local rows = table.freeze({
	"^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^",
	"^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^",
	"^^^^..............~~~~~..............^^^^",
	"^^...############.~~~~~................^^",
	"^^...#..........#.~~~~~................^^",
	"^....#..........#.~~~~~.................^",
	".....#..........#.~~~~~.###########.....^",
	"S#####..........#.~~~~~.#.........#.....^",
	"................#.~~~~~.#.........#.....^",
	"^...............#.~~~~~.#.........#.....^",
	"^...............#.~~~~~.#.........#....^^",
	"^...#############.~~~~~.#######...#....^^",
	"^...#.............~~~~~.......#...#....^^",
	"^...#.............~~~~~.......#...######B",
	"^...#.............~~~~~.......#........^^",
	"^...#.............~~~~~.......#........^^",
	"^...##############=====########.........^",
	"^.................~~~~~.................^",
	"^^................~~~~~................^^",
	"^^^...............~~~~~...............^^^",
	"^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^",
	"^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^",
	"^^^^^^^^^^^^^^^^^^~~~~~^^^^^^^^^^^^^^^^^^",
})
local width, height, cellSize = #rows[1], #rows, 8

local function tile(x: number, y: number): string?
	if x % 1 ~= 0 or y % 1 ~= 0 or x < 1 or x > width or y < 1 or y > height then
		return nil
	end
	return string.sub(rows[y], x, x)
end

local function tracePath(): { Cell }
	local road: { [number]: Cell } = {}
	local current: Cell? = nil
	local count = 0
	for y, row in rows do
		assert(#row == width, "Inconsistent grid width")
		for x = 1, width do
			local symbol = string.sub(row, x, x)
			if string.find("S#=B", symbol, 1, true) then
				local cell: Cell = { x = x, y = y }
				table.freeze(cell)
				road[(y - 1) * width + x] = cell
				count += 1
				if symbol == "S" then
					assert(not current, "Multiple entrances")
					current = cell
				end
			end
		end
	end

	local path: { Cell } = {}
	while current do
		table.insert(path, current)
		local x, y = current.x, current.y
		local key = (y - 1) * width + x
		road[key] = nil
		if tile(x, y) == "B" then
			assert(#path == count, "Unreachable road cells")
			return table.freeze(path)
		end
		current = nil
		for _, offset in { -width, width, -1, 1 } do
			local neighbor = road[key + offset]
			if neighbor and math.abs(neighbor.x - x) + math.abs(neighbor.y - y) == 1 then
				assert(not current, "Road branches")
				current = neighbor
			end
		end
	end
	error("Broken road")
end

local path = tracePath()
local CrystalDepths = {
	rows = rows,
	width = width,
	height = height,
	cellSize = cellSize,
	path = path,
	tile = tile,
}

-- Занятость башнями определяет матч.
function CrystalDepths.canBuild(x: number, y: number): boolean
	return tile(x, y) == "."
end

function CrystalDepths.toWorld(x: number, y: number): (number, number)
	return (x - (width + 1) / 2) * cellSize, (y - (height + 1) / 2) * cellSize
end

function CrystalDepths.fromWorld(worldX: number, worldZ: number): Cell?
	local x = math.floor(worldX / cellSize + width / 2) + 1
	local y = math.floor(worldZ / cellSize + height / 2) + 1
	if tile(x, y) then
		return { x = x, y = y }
	end
	return nil
end

-- Прогресс в клетках от входа. На концах пути не выходим за пределы массива.
function CrystalDepths.atDistance(distance: number): Cell
	local d = math.clamp(distance, 0, #path - 1)
	local i = math.floor(d) + 1
	local a, b = path[i], path[i + 1] or path[i]
	local t = d - (i - 1)
	return { x = a.x + t * (b.x - a.x), y = a.y + t * (b.y - a.y) }
end

return table.freeze(CrystalDepths)
