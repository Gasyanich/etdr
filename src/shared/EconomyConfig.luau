--!strict
local Contracts = require("./Contracts")

local rewards: { [Contracts.EnemyKind]: number } = {
	Goblin = 8,
	Rider = 10,
	Ogre = 24,
	Troll = 50,
}

return table.freeze({
	startCoins = 300,
	waveReward = 60,
	killRewards = table.freeze(rewards),
	preparationRefund = 1,
	battleRefund = 0.75,
})
