--!strict
local Catalog = require("./TowerConfig")
local Contracts = require("./Contracts")
type Kind = Contracts.TowerKind

local elements: { [Kind]: string } = {
	Spring = "Water", Geyser = "Water", Catapult = "Ice", Obelisk = "Fire", Brazier = "Fire",
}

export type Group = { element: string, kinds: { Kind } }
export type State = {
	groups: { Group },
	group: number,
	page: number,
	menuPage: number?,
}

local Palette = { elements = table.freeze(elements) }

-- Порядок стихий задаёт первая доступная башня каждой из них.
function Palette.new(): State
	local groups: { Group } = { { element = "All", kinds = Catalog.order } }
	local byElement: { [string]: Group } = {}
	for _, kind in Catalog.order do
		local element = assert(elements[kind], kind)
		local group = byElement[element]
		if not group then
			group = { element = element, kinds = {} }
			table.insert(groups, group)
			byElement[element] = group
		end
		table.insert(group.kinds, kind)
	end
	return { groups = groups, group = 1, page = 1 }
end

-- Стрелки занимают место одной карточки. Размер остальных кнопок постоянен.
function Palette.bounds(state: State): (number, number, number, number)
	local count = if state.menuPage then #state.groups else #state.groups[state.group].kinds
	local size = if count > 5 then 4 else 5
	local page = state.menuPage or state.page
	local first = (page - 1) * size + 1
	return first, math.min(first + size - 1, count), page, math.ceil(count / size)
end

function Palette.navigate(state: State, action: string): boolean
	if action == "Elements" then
		if state.menuPage then
			state.menuPage = nil
		else
			state.menuPage = if #state.groups > 5 then math.ceil(state.group / 4) else 1
		end
	elseif action == "Previous" or action == "Next" then
		local _, _, page, pages = Palette.bounds(state)
		local delta = if action == "Next" then 1 else -1
		local nextPage = (page - 1 + delta) % pages + 1
		if state.menuPage then
			state.menuPage = nextPage
		else
			state.page = nextPage
		end
	elseif state.menuPage then
		local group = tonumber(string.match(action, "^Group(%d+)$") or "")
		if not group or not state.groups[group] then
			return false
		end
		if group ~= state.group then
			state.group, state.page = group, 1
		end
		state.menuPage = nil
	else
		return false
	end
	return true
end

return table.freeze(Palette)
