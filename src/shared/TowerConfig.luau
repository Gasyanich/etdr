--!strict
local Clock = require("./Clock")
local Contracts = require("./Contracts")
type Kind = Contracts.TowerKind

local order: { Kind } = { "Spring", "Geyser", "Catapult", "Obelisk", "Brazier" }
local names: { [Kind]: string } = {
	Spring = "Источник",
	Geyser = "Гейзер",
	Catapult = "Ледяная катапульта",
	Obelisk = "Огненный обелиск",
	Brazier = "Жаровня",
}

export type Level = {
	read price: number,
	read radius: number,
	read description: string,
	read bonusTicks: number,
	read damage: number,
	read intervalTicks: number,
	read flightTicks: number,
	read targets: number,
	read wetMultiplier: number,
	read splashRadius: number,
	read splashDamage: number,
}

-- Параметры каждого уровня полные. В конфигурации секунды, в бою целые шаги.
type Effect = {
	bonus: number?,
	damage: number?, interval: number?, flight: number?, targets: number?,
	wetMultiplier: number?, splashRadius: number?, splashDamage: number?,
}

local function level(price: number, radius: number, description: string, effect: Effect): Level
	return table.freeze({
		price = price,
		radius = radius,
		description = description,
		bonusTicks = math.round((effect.bonus or 0) * Clock.HZ),
		damage = effect.damage or 0,
		intervalTicks = math.round((effect.interval or 0) * Clock.HZ),
		flightTicks = math.round((effect.flight or 0) * Clock.HZ),
		targets = effect.targets or 1,
		wetMultiplier = effect.wetMultiplier or 1,
		splashRadius = effect.splashRadius or 0,
		splashDamage = effect.splashDamage or 0,
	})
end

local levels: { [Kind]: { Level } } = {
	Spring = {
		level(100, 2, "Разлив под заморозку", {}),
		level(40, 3, "Шире разлив", {}),
		level(60, 4, "Больше воды, дольше влажность", { bonus = 1 }),
	},
	Geyser = {
		level(100, 3, "Мочит всех для глыбы", { damage = 2, wetMultiplier = 1.25, interval = 1.5 }),
		level(60, 3, "Чаще бьёт водой", { damage = 2, wetMultiplier = 1.25, interval = 1 }),
		level(80, 4, "Шире и сильнее удар", { damage = 3, wetMultiplier = 1.25, interval = 1 }),
	},
	Catapult = {
		level(120, 4, "Морозит лужу · ×5 по мокрым", { damage = 8, interval = 1.5, flight = 0.3, wetMultiplier = 5 }),
		level(80, 4, "Осколки бьют соседей", {
			damage = 8, interval = 1.5, flight = 0.3, wetMultiplier = 5, splashRadius = 1.5, splashDamage = 4,
		}),
		level(100, 4, "Сильнее глыба и бонус по мокрым", {
			damage = 10, interval = 1.5, flight = 0.3, wetMultiplier = 6, splashRadius = 1.5, splashDamage = 4,
		}),
	},
	Obelisk = {
		level(100, 3, "Поджигает огненным шаром", { damage = 3, interval = 1.2, flight = 0.2 }),
		level(60, 3, "Чаще стреляет", { damage = 3, interval = 0.9, flight = 0.2 }),
		level(100, 4, "Бьёт дальше и по двум целям", { damage = 3, interval = 0.9, flight = 0.2, targets = 2 }),
	},
	Brazier = {
		level(80, 2, "Греет дорогу, плавит лёд", {}),
		level(40, 3, "Шире зона нагрева", {}),
		level(60, 4, "Шире поле, дольше тепло", { bonus = 1 }),
	},
}

for _, entries in levels do
	table.freeze(entries)
end

return table.freeze({
	order = table.freeze(order),
	names = table.freeze(names),
	levels = table.freeze(levels),
})
