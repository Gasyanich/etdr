--!strict
-- Остаток хранится в долях шага. Целые шаги потребляет серверная симуляция.
local Clock = { HZ = 20 }
export type State = { remainder: number }

function Clock.new(): State
	return { remainder = 0 }
end

function Clock.advance(state: State, seconds: number, speed: number, paused: boolean): number
	assert(speed == 1 or speed == 2, "Invalid speed")
	assert(seconds >= 0 and seconds < math.huge, "Invalid frame time")
	if paused then
		return 0
	end
	local total = state.remainder + seconds * speed * Clock.HZ
	-- Погрешность суммы кадров (например, 1/60) не должна задерживать целый шаг.
	local steps = math.floor(total + 1e-9)
	state.remainder = math.max(0, total - steps)
	return steps
end

return table.freeze(Clock)
