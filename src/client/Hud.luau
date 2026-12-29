--!strict
local Storage = game:GetService("ReplicatedStorage")
local Shared = Storage.Shared
local Catalog = require(Shared.TowerConfig)
local Palette = require(Shared.Palette)
local Economy = require(Shared.Economy)
local WaveConfig = require(Shared.WaveConfig)
local Controls = require(Shared.Controls)
local Contracts = require(Shared.Contracts)

local rgb = Color3.fromRGB
local ink, panel, white = rgb(24, 21, 54), rgb(50, 49, 92), rgb(255, 253, 247)
local sun, mint, coral, iris = rgb(255, 213, 78), rgb(73, 230, 150), rgb(255, 120, 97), rgb(161, 145, 255)
local muted, disabled = rgb(205, 202, 244), rgb(138, 139, 165)
local accents: { [string]: Color3 } = {
	All = iris, Water = rgb(68, 155, 255), Ice = rgb(184, 249, 255), Fire = rgb(255, 153, 85),
}
local elements: { [string]: string } = { All = "Все", Water = "Вода", Ice = "Лёд", Fire = "Огонь" }
local shortNames: { [string]: string } = { Catapult = "Катапульта", Obelisk = "Обелиск" }
local tips: { [string]: { title: string, text: string } } = {
	Water = { title = "Гейзер + Катапульта", text = "Мокрые враги получают больше урона\nот глыб и следующих ударов воды." },
	Ice = { title = "Источник + Катапульта", text = "Если глыба попадает во врага в воде,\nзамерзает вся лужа." },
	Fire = { title = "Жаровня + Обелиск", text = "Обелиск сильнее бьёт согретых врагов.\nУчти, что жар растопит лёд." },
}
local errors: { [string]: string } = {
	Changed = "Условия изменились", RateLimited = "Слишком быстро", Occupied = "Место занято",
	Insufficient = "Не хватает монет", Closed = "Действие недоступно",
}

local function box(parent: Instance, name: string, x: number, y: number, w: number, h: number): Frame
	local frame = Instance.new("Frame")
	frame.Name = name
	frame.BackgroundTransparency = 1
	frame.Size, frame.Position = UDim2.fromOffset(w, h), UDim2.fromOffset(x, y)
	frame.Parent = parent
	return frame
end

local function style(frame: GuiObject, color: Color3, radius: number)
	frame.BackgroundTransparency = 0
	frame.BackgroundColor3 = color
	frame.BorderSizePixel = 0
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius)
	corner.Parent = frame
	local outline = Instance.new("UIStroke")
	outline.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	outline.Color, outline.Thickness = ink, 2
	outline.Parent = frame
	local shade = Instance.new("UIGradient")
	shade.Rotation = 90
	shade.Color = ColorSequence.new({
		ColorSequenceKeypoint.new(0, Color3.new(1, 1, 1)),
		ColorSequenceKeypoint.new(0.87, rgb(236, 234, 254)),
		ColorSequenceKeypoint.new(0.89, rgb(181, 175, 211)),
		ColorSequenceKeypoint.new(1, rgb(181, 175, 211)),
	})
	shade.Parent = frame
end

local function label(parent: Instance, value: string, size: number, color: Color3, x: number, y: number, w: number, h: number)
	local text = Instance.new("TextLabel")
	text.BackgroundTransparency = 1
	text.Position, text.Size = UDim2.fromOffset(x, y), UDim2.fromOffset(w, h)
	text.Font = Enum.Font.BuilderSansExtraBold
	text.TextScaled, text.TextColor3, text.Text = true, color, value
	local limit = Instance.new("UITextSizeConstraint")
	limit.MaxTextSize = size
	limit.Parent = text
	text.Parent = parent
	return text
end

local function coin(parent: Instance, x: number, y: number, size: number)
	local disk = box(parent, "Coin", x, y, size, size)
	style(disk, sun, size)
	local emblem = box(disk, "Stamp", size * 0.3, size * 0.25, size * 0.4, size * 0.4)
	emblem.BorderSizePixel, emblem.Rotation = 0, 45
	emblem.BackgroundTransparency, emblem.BackgroundColor3 = 0, rgb(211, 121, 34)
end

local function icon(parent: GuiObject, kind: Contracts.TowerKind)
	local viewport = Instance.new("ViewportFrame")
	viewport.Name = "Icon"
	viewport.BackgroundTransparency = 1
	viewport.Position, viewport.Size = UDim2.fromOffset(1, 0), UDim2.fromOffset(55, 53)
	viewport.Ambient, viewport.LightColor = rgb(189, 187, 216), white
	viewport.LightDirection = Vector3.new(0.5, -1, -0.5)
	local model = (Storage.Models[kind] :: Model):Clone()
	model.Parent = viewport
	local camera = Instance.new("Camera")
	camera.FieldOfView = 31
	local frame, size = model:GetBoundingBox()
	local center = frame.Position
	local distance = math.max(size.Y, size.X, size.Z) * 2.12
	camera.CFrame = CFrame.lookAt(center + Vector3.new(1, 5, 14).Unit * distance, center)
	camera.Parent = viewport
	viewport.CurrentCamera = camera
	viewport.Parent = parent
end

local function mount(gui: PlayerGui)
	local screen = Instance.new("ScreenGui")
	screen.Name = "MatchHud"
	screen.ResetOnSpawn = false
	screen.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets
	screen.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	screen.DisplayOrder = 5
	local root = box(screen, "SafeArea", 0, 0, 0, 0)
	root.Size = UDim2.fromScale(1, 1)
	local field = box(root, "Field", 0, 0, 0, 0)
	local upper = box(root, "Status", 0, 0, 620, 48)
	local lower = box(root, "Actions", 0, 0, 620, 76)
	upper.AnchorPoint, lower.AnchorPoint = Vector2.new(0.5, 0), Vector2.new(0.5, 1)
	upper.Position, lower.Position = UDim2.new(0.5, 0, 0, 5), UDim2.new(0.5, 0, 1, -5)
	local topScale, bottomScale = Instance.new("UIScale"), Instance.new("UIScale")
	topScale.Parent, bottomScale.Parent = upper, lower

	local buttons: { [string]: TextButton } = {}
	local function button(parent: GuiObject, name: string, value: string, color: Color3, x: number, y: number, w: number, h: number)
		local b = Instance.new("TextButton")
		b.Name, b.Text, b.TextColor3 = name, value, ink
		b.Font, b.TextSize = Enum.Font.BuilderSansExtraBold, 18
		b.Size, b.Position = UDim2.fromOffset(w, h), UDim2.fromOffset(x, y)
		style(b, color, 12)
		b.Parent = parent
		buttons[name] = b
		return b
	end

	local stats = box(upper, "Resources", 0, 0, 186, 48)
	style(stats, panel, 14)
	label(stats, "♥", 28, coral, 9, 4, 27, 35)
	local hp = label(stats, "", 23, white, 37, 4, 46, 35)
	coin(stats, 96, 11, 22)
	local coins = label(stats, "", 23, sun, 120, 4, 57, 35)
	local wave = box(upper, "Waves", 194, 0, 147, 48)
	style(wave, panel, 14)
	local waveTitle = label(wave, "", 16, muted, 5, 1, 137, 19)
	local waveInfo = label(wave, "", 18, white, 6, 20, 135, 22)
	local start = button(upper, "Start", "В бой!", mint, 363, 0, 100, 48)
	local speed = button(upper, "Speed", "×1", sun, 472, 0, 54, 48)
	local pause = button(upper, "Pause", "Пауза", iris, 535, 0, 85, 48)

	local palette = box(lower, "Palette", 0, 0, 620, 76)
	local filter = button(palette, "Elements", "", panel, 0, 0, 95, 76)
	local filterTitle = label(filter, "", 16, muted, 4, 4, 87, 20)
	local filterName = label(filter, "", 20, white, 4, 25, 87, 24)
	local pageNumber = label(filter, "", 14, muted, 4, 49, 87, 16)
	local previous = button(palette, "Previous", "‹", iris, 105, 0, 45, 76)
	local nextPage = button(palette, "Next", "›", iris, 575, 0, 45, 76)
	previous.TextSize, nextPage.TextSize = 36, 36
	local tip = box(palette, "Tip", 0, 0, 305, 76)
	style(tip, panel, 12)
	local tipTitle = label(tip, "", 18, sun, 9, 4, 287, 22)
	local tipText = label(tip, "", 15, white, 9, 27, 287, 37)
	local prices: { [Contracts.TowerKind]: TextLabel } = {}
	local cards: { TextButton } = {}
	local lastGroup: Palette.Group? = nil
	local lastPage, lastMenu = 0, false

	-- Модели создаём лишь для видимой страницы, без пересборки при каждом снимке боя.
	local function showPage(state: Palette.State)
		local first, last, page, pages = Palette.bounds(state)
		local group = state.groups[state.group]
		local menu = state.menuPage ~= nil
		if lastGroup == group and lastPage == page and lastMenu == menu then
			return
		end
		lastGroup, lastPage, lastMenu = group, page, menu
		for _, card in cards do
			buttons[card.Name] = nil
			card:Destroy()
		end
		table.clear(cards)
		table.clear(prices)
		local advice = tips[group.element]
		tip.Visible = not menu and #group.kinds <= 2 and advice ~= nil
		if tip.Visible and advice then
			local left = 105 * (1 + #group.kinds)
			tip.Position, tip.Size = UDim2.fromOffset(left, 0), UDim2.fromOffset(620 - left, 76)
			tipTitle.Size, tipText.Size = UDim2.new(1, -18, 0, 22), UDim2.new(1, -18, 0, 37)
			tipTitle.Text, tipText.Text = advice.title, advice.text
		end
		previous.Visible, nextPage.Visible = pages > 1, pages > 1
		filterTitle.Text = if menu then "‹ Назад" else "Стихии ›"
		filterName.Text, filterName.TextColor3 = elements[group.element], accents[group.element]
		filterName.Position = UDim2.fromOffset(4, if pages > 1 then 24 else 32)
		pageNumber.Text = if pages > 1 then ("%d / %d"):format(page, pages) else ""
		for index = first, last do
			local x = (if pages > 1 then 157 else 105) + (index - first) * 105
			if menu then
				local choice = state.groups[index]
				local card = button(palette, "Group" .. index, "", accents[choice.element], x, 0, 95, 76)
				label(card, elements[choice.element], 19, ink, 4, 9, 87, 26)
				label(card, "Башен · " .. #choice.kinds, 15, ink, 4, 38, 87, 19)
				table.insert(cards, card)
			else
				local kind = group.kinds[index]
				local card = button(palette, kind, "", accents[Palette.elements[kind]], x, 0, 95, 76)
				icon(card, kind)
				coin(card, 64, 7, 17)
				prices[kind] = label(card, tostring(Catalog.levels[kind][1].price), 19, ink, 51, 24, 41, 24)
				label(card, shortNames[kind] or Catalog.names[kind], 16, ink, 3, 47, 89, 21)
				table.insert(cards, card)
			end
		end
	end

	local detail = box(lower, "Details", 0, 0, 620, 76)
	style(detail, panel, 15)
	local title = label(detail, "", 19, white, 9, 6, 292, 23)
	local info = label(detail, "", 16, muted, 9, 29, 292, 20)
	local hint = label(detail, "", 15, sun, 9, 49, 292, 18)
	local build = button(detail, "Build", "", mint, 331, 10, 167, 51)
	local upgrade = button(detail, "Upgrade", "", mint, 310, 10, 121, 51)
	local sell = button(detail, "Sell", "", sun, 440, 10, 108, 51)
	local cancel = button(detail, "Cancel", "×", coral, 558, 10, 52, 51)
	cancel.TextSize = 32
	upgrade.TextSize, sell.TextSize = 16, 16

	local finish = box(lower, "Result", 0, 0, 620, 76)
	style(finish, panel, 15)
	local outcome = label(finish, "", 30, sun, 14, 11, 302, 45)
	button(finish, "Restart", "Ещё раз", mint, 336, 11, 267, 48)
	upper.Visible, lower.Visible = false, false

	local function layout()
		local size = root.AbsoluteSize
		local scale = math.clamp(math.min((size.X - 14) / 620, math.max(0.94, size.Y / 322)), 0.1, 1.45)
		topScale.Scale, bottomScale.Scale = scale, scale
		local top, bottom = 10 + math.ceil(48 * scale), 10 + math.ceil(76 * scale)
		field.Position = UDim2.fromOffset(0, top)
		field.Size = UDim2.new(1, 0, 1, -top - bottom)
	end
	root:GetPropertyChangedSignal("AbsoluteSize"):Connect(layout)
	screen.Parent = gui
	layout()

	local rendered: Controls.State? = nil
	local function render(state: Controls.State)
		rendered = state
		upper.Visible, lower.Visible = true, true
		local s = state.snapshot
		local ended = Controls.ended(s)
		local tower = Controls.tower(state)
		local kind = state.kind or (tower and tower.kind)
		local errorText = if state.error then errors[state.error] or "Попробуйте ещё раз" else nil
		hp.Text, coins.Text = tostring(s.gateHp), tostring(s.coins)
		waveTitle.Text = ("Волна %d / %d"):format(math.max(1, s.wave), #WaveConfig.waves)
		waveInfo.Text = Controls.waveInfo(s, if kind then nil else errorText)
		start.Visible = s.phase == "Preparation"
		start.BackgroundColor3 = if s.paused then disabled else mint
		pause.Visible, speed.Visible = not ended, not ended
		pause.Text = if s.paused then "Дальше" else "Пауза"
		pause.BackgroundColor3 = if s.paused then mint else iris
		speed.Text = "×" .. s.speed
		finish.Visible, palette.Visible, detail.Visible = ended, not ended and not kind, not ended and kind ~= nil
		outcome.Text = if s.phase == "Victory" then "Победа!" else "Поражение"
		if palette.Visible then
			showPage(state.palette)
			for id, price in prices do
				price.TextColor3 = if s.coins >= Catalog.levels[id][1].price then ink else rgb(147, 25, 56)
			end
		end
		if not kind then
			return
		end
		local cell = state.cell
		local coords = if cell then ("  (%d, %d)"):format(cell.x, cell.y) else ""
		title.Text = Catalog.names[kind] .. coords
		build.Visible, sell.Visible, upgrade.Visible = not tower, tower ~= nil, tower ~= nil and not state.sale
		local levels = Catalog.levels[kind]
		if tower then
			local nextLevel = levels[tower.level + 1]
			local refund = Economy.refund(tower, s.phase)
			local canBuy = nextLevel and s.coins >= nextLevel.price
			info.Text = if nextLevel then "Далее · " .. nextLevel.description else levels[tower.level].description
			hint.Text = errorText or ("Уровень %d · Радиус %d"):format(tower.level, levels[tower.level].radius)
			if state.sale then
				info.Text = "Продать за " .. refund .. " монет?"
			elseif not canBuy and nextLevel and not errorText then
				hint.Text ..= " · Мало монет"
			end
			upgrade.Text = if nextLevel then "Улучшить\n−" .. nextLevel.price else "Максимум"
			upgrade.BackgroundColor3 = if canBuy then mint else disabled
			sell.Text = (if state.sale then "Да, продать" else "Продать") .. "\n+" .. refund
			sell.BackgroundColor3 = if state.sale then coral else sun
		else
			local reason = Controls.reason(state)
			info.Text = levels[1].description
			hint.Text = errorText or (if reason then "⚠ " .. reason else "Радиус " .. levels[1].radius)
			build.Text = "Построить  −" .. levels[1].price
			build.BackgroundColor3 = if reason then disabled else mint
		end
		if state.pending then
			hint.Text = "Ждём ответ…"
		end
	end

	local function inside(frame: GuiObject, x: number, y: number): boolean
		local p, size = frame.AbsolutePosition, frame.AbsoluteSize
		return x >= p.X and x < p.X + size.X and y >= p.Y and y < p.Y + size.Y
	end

	local function target(x: number, y: number): string
		for name, b in buttons do
			if b.Visible and (b.Parent :: Frame).Visible and inside(b, x, y) then
				return if rendered then Controls.buttonTarget(rendered, name) else "-"
			end
		end
		return if inside(field, x, y) then "" else "-"
	end

	return { render = render, target = target, field = field, destroy = function() screen:Destroy() end }
end

return mount
