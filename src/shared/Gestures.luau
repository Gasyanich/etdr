--!strict
-- Пустая строка означает карту, "-" — поглощённый ввод, остальные строки — кнопки.
type Point = { id: unknown, x: number, y: number, startX: number, startY: number, target: string }
export type State = { points: { Point }, started: number, moved: boolean, blocked: boolean }

local Gestures = {}

function Gestures.new(): State
	return { points = {}, started = 0, moved = false, blocked = false }
end

function Gestures.begin(state: State, id: unknown, x: number, y: number, target: string, time: number)
	local points = state.points
	if #points == 0 then
		state.started = time
		state.moved = false
		state.blocked = false
	else
		state.moved = true
		if #points >= 2 or points[1].target ~= "" or target ~= "" then
			state.blocked = true
		end
	end
	table.insert(points, { id = id, x = x, y = y, startX = x, startY = y, target = target })
end

local function center(points: { Point }): (number, number, number)
	local a, b = points[1], points[2]
	if not b then
		return a.x, a.y, 1
	end
	local span = math.sqrt((a.x - b.x)^2 + (a.y - b.y)^2)
	return (a.x + b.x)/2, (a.y + b.y)/2, math.max(12, span)
end

local function dragged(point: Point, x: number, y: number): boolean
	return (point.startX - x)^2 + (point.startY - y)^2 > 8^2
end

function Gestures.move(state: State, id: unknown, x: number, y: number): (number?, number?, number?, number?, number?)
	for _, point in state.points do
		if point.id ~= id then
			continue
		end
		local oldX, oldY, oldSpan = center(state.points)
		point.x, point.y = x, y
		if not state.moved and dragged(point, x, y) then
			state.moved = true
			oldX, oldY = point.startX, point.startY
		end
		if state.moved and not state.blocked and point.target == "" then
			local newX, newY, span = center(state.points)
			return oldX, oldY, newX, newY, span / oldSpan
		end
	end
	return nil, nil, nil, nil, nil
end

function Gestures.finish(state: State, id: unknown, x: number, y: number, target: string, time: number): string?
	for index, point in state.points do
		if point.id == id then
			table.remove(state.points, index)
			if not state.blocked and not state.moved and time - state.started < 0.5
				and target ~= "-" and target == point.target and not dragged(point, x, y) then
				return target
			end
			break
		end
	end
	return nil
end

return table.freeze(Gestures)
