--!strict
local Clock = require("./Clock")

return table.freeze({
	iceSpeed = 0.6,
	meltTicks = Clock.HZ,
	steamTicks = 2 * Clock.HZ,
	wetTicks = 3 * Clock.HZ,
	warmTicks = 3 * Clock.HZ,
	warmFire = 1.25,
	warmWater = 0.75,
	burnInterval = Clock.HZ,
	burnCount = 3,
	burnDamage = 4,
})
