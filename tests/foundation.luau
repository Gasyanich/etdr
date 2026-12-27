--!strict
local Clock = require("../src/shared/Clock")
local Contracts = require("../src/shared/Contracts")

local currency: Contracts.Resource = Contracts.currency
assert(currency == "Coins")
local clock = Clock.new()
assert(Clock.advance(clock, 0.025, 1, false) == 0)
assert(Clock.advance(clock, 3600, 2, true) == 0)
assert(Clock.advance(clock, 0.0125, 2, false) == 1)
assert(Clock.new().remainder == 0)
for _, speed in { 1, 2 } do
	local state = Clock.new()
	local ticks = 0
	for _ = 1, 60 / speed do
		ticks += Clock.advance(state, 1 / 60, speed, false)
	end
	assert(ticks == 20)
end
assert(not pcall(Clock.advance, clock, 1, 3, false))
assert(not pcall(Clock.advance, clock, -1, 1, false))
assert(not pcall(Clock.advance, clock, math.huge, 1, false))
assert(not pcall(Clock.advance, clock, 0/0, 1, false))
print("foundation OK")
