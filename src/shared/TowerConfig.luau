--!strict
local Clock = require("./Clock")
local Contracts = require("./Contracts")
type Kind = Contracts.TowerKind

local order: { Kind } = { "Spring", "Geyser", "Crystal", "Catapult", "Obelisk", "Brazier" }
local names: { [Kind]: string } = {
	Spring = "Источник",
	Geyser = "Гейзер",
	Crystal = "Кристалл холода",
	Catapult = "Ледяная катапульта",
	Obelisk = "Огненный обелиск",
	Brazier = "Жаровня",
}

export type Level = {
	read price: number,
	read radius: number,
	read description: string,
	read bonusTicks: number,
	read slowScale: number,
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
	bonus: number?, slowScale: number?,
	damage: number?, interval: number?, flight: number?, targets: number?,
	wetMultiplier: number?, splashRadius: number?, splashDamage: number?,
}

local function level(price: number, radius: number, description: string, effect: Effect): Level
	return table.freeze({
		price = price,
		radius = radius,
		description = description,
		bonusTicks = math.round((effect.bonus or 0) * Clock.HZ),
		slowScale = effect.slowScale or 1,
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
		level(100, 2, "Заливает дорогу", {}),
		level(40, 3, "Шире разлив", {}),
		level(60, 4, "Больше воды, дольше влажность", { bonus = 1 }),
	},
	Geyser = {
		level(100, 3, "Бьёт и мочит всех в круге", { damage = 10, interval = 1.5 }),
		level(60, 3, "Чаще бьёт водой", { damage = 10, interval = 1 }),
		level(80, 4, "Шире и сильнее удар", { damage = 16, interval = 1 }),
	},
	Crystal = {
		level(80, 2, "Замораживает всю лужу", {}),
		level(40, 3, "Дальше достаёт до воды", {}),
		level(60, 4, "Шире поле, сильнее замедление", { slowScale = 0.8 }),
	},
	Catapult = {
		level(120, 4, "Сильнее бьёт мокрых", { damage = 20, interval = 1.5, flight = 0.3, wetMultiplier = 1.5 }),
		level(80, 4, "Осколки бьют соседей", {
			damage = 20, interval = 1.5, flight = 0.3, wetMultiplier = 1.5, splashRadius = 1.5, splashDamage = 8,
		}),
		level(100, 4, "Сильнее глыба и бонус по мокрым", {
			damage = 26, interval = 1.5, flight = 0.3, wetMultiplier = 2, splashRadius = 1.5, splashDamage = 8,
		}),
	},
	Obelisk = {
		level(100, 3, "Поджигает огненным шаром", { damage = 14, interval = 1.2, flight = 0.2 }),
		level(60, 3, "Чаще стреляет", { damage = 14, interval = 0.9, flight = 0.2 }),
		level(100, 4, "Бьёт дальше и по двум целям", { damage = 14, interval = 0.9, flight = 0.2, targets = 2 }),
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
