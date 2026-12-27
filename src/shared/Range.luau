--!strict
-- Все координаты и радиусы в клетках карты.
local Range = {}
-- Сумма дробных шагов пути может сместить точку на границе круга.
local DISTANCE_SQUARED_EPSILON = 1e-10

function Range.contains(x: number, y: number, radius: number, targetX: number, targetY: number): boolean
	local dx, dy = targetX - x, targetY - y
	return dx * dx + dy * dy <= radius * radius + DISTANCE_SQUARED_EPSILON
end

function Range.touchesCell(x: number, y: number, radius: number, cellX: number, cellY: number): boolean
	-- Расстояние от центра башни до ближайшей точки квадрата.
	local dx = math.max(0, math.abs(cellX - x) - 0.5)
	local dy = math.max(0, math.abs(cellY - y) - 0.5)
	return dx * dx + dy * dy <= radius * radius
end

return table.freeze(Range)
