--!strict
local Clock = require("./Clock")

return table.freeze({
	iceSpeed = 0.6,
	iceTicks = 2 * Clock.HZ,
	meltTicks = Clock.HZ,
	steamTicks = 2 * Clock.HZ,
	wetTicks = 3 * Clock.HZ,
	warmTicks = 3 * Clock.HZ,
	warmFire = 5,
	warmWater = 0.5,
	burnInterval = Clock.HZ,
	burnCount = 3,
	burnDamage = 1,
})
