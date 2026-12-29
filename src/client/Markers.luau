--!strict
local Shared = game:GetService("ReplicatedStorage").Shared
local Contracts = require(Shared.Contracts)
local Map = require(Shared.CrystalDepths)
local Playback = require(Shared.Playback)
local Art = require(script.Parent:WaitForChild("WorldArt"))
local rgb = Color3.fromRGB
local water = Art.colors.Spring

local function mark(parent: Instance, name: string, color: Color3, x: number, y: number, w: number, h: number, round: boolean?)
	local f = Instance.new("Frame")
	f.Active, f.Interactable = false, false
	f.Name, f.BackgroundColor3, f.BorderSizePixel = name, color, 0
	f.Size, f.Position = UDim2.fromScale(w, h), UDim2.fromScale(x, y)
	if round then
		local corner = Instance.new("UICorner")
		corner.CornerRadius = UDim.new(0.5, 0)
		corner.Parent = f
	end
	f.Parent = parent
	return f
end

local ink = rgb(26, 18, 54)

local function rank(parent: Frame, tower: Contracts.Tower)
	local level = tower.level
	local color = Art.colors[tower.kind]
	local rank = mark(parent, "Rank" .. tower.id, ink, 0, 0, 0, 0)
	rank.BackgroundTransparency = 1
	rank.AnchorPoint = Vector2.new(0.5, 0.5)
	for i = 1, level do
		local gem = mark(rank, "Gem", ink, (i - 0.83) / level, 0.17, 0.66 / level, 0.66)
		gem.Rotation = 45
		local fill = if level == 3 then rgb(255, 207, 48) elseif level == 2 then color else rgb(255, 255, 255)
		mark(gem, "Facet", fill, 0.18, 0.18, 0.64, 0.64)
	end
	return rank
end

local function health(parent: Frame, view: Contracts.EnemyView)
	local boss = view.kind == "Troll"
	local gui = mark(parent, "Health" .. view.id, ink, 0, 0, 0, 0)
	gui.BackgroundTransparency, gui.AnchorPoint, gui.ZIndex = 1, Vector2.new(0.5, 1), 2
	local track = mark(gui, "Track", ink, 0, 0, 1, 1, true)
	local fill = mark(track, "Health", water, 0, 0, 1, 1, true)
	fill.Position = UDim2.fromOffset(1, 1)
	local badge = mark(gui, "Status", ink, 0.5, 0, 0, 0)
	badge.BackgroundTransparency, badge.AnchorPoint = 1, Vector2.new(0.5, 1)
	local circle = mark(badge, "Seal", ink, 0, 0, 1, 1, true)
	circle.Position = UDim2.fromOffset(0, -1)
	local drop = mark(circle, "Wet", water, 0.23, 0.34, 0.54, 0.54, true)
	mark(drop, "Tip", water, 0.15, -0.15, 0.7, 0.7).Rotation = 45
	mark(drop, "Gleam", rgb(235, 255, 255), 0.19, 0.4, 0.22, 0.25, true)
	local sun = mark(circle, "Warm", rgb(255, 185, 26), 0.21, 0.21, 0.58, 0.58)
	mark(sun, "Rays", sun.BackgroundColor3, 0, 0, 1, 1).Rotation = 45
	mark(sun, "Core", rgb(255, 249, 159), 0.14, 0.14, 0.72, 0.72, true)
	local flame = mark(circle, "Burning", rgb(255, 48, 29), 0.18, 0.32, 0.64, 0.56, true)
	mark(flame, "Tongue", flame.BackgroundColor3, 0.35, -0.3, 0.57, 0.82).Rotation = 25
	mark(flame, "Core", rgb(255, 218, 73), 0.24, 0.24, 0.5, 0.76, true)
	local function update(enemy: Contracts.EnemyView)
		local hp = enemy.hp / enemy.maxHp
		fill.Size = UDim2.new(hp, -2 * hp, 1, -2)
		fill.BackgroundColor3 = if hp < 0.3 then rgb(255, 71, 66) elseif boss then rgb(255, 114, 198) else rgb(115, 252, 76)
		badge.Visible = enemy.status ~= nil
		drop.Visible, sun.Visible, flame.Visible = enemy.status == "Wet", enemy.status == "Warm", enemy.status == "Burning"
	end
	return {gui = gui, badge = badge, update = update, boss = boss}
end

type Meter = {gui: Frame, badge: Frame, update: (Contracts.EnemyView) -> (), boss: boolean}
type Rank = {gui: Frame, level: number, position: Vector3}

local function mount(field: Frame)
	local screen = Instance.new("ScreenGui")
	screen.Name = "MatchMarkers"
	screen.ResetOnSpawn = false
	screen.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets
	screen.DisplayOrder = 4
	screen.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	local area = mark(screen, "Field", ink, 0, 0, 0, 0)
	area.BackgroundTransparency, area.ClipsDescendants = 1, true
	screen.Parent = assert(field:FindFirstAncestorOfClass("ScreenGui")).Parent
	local ranks: {[number]: Rank} = {}
	local meters: {[number]: Meter} = {}
	local function render(snapshot: Contracts.Snapshot)
		local keep: {[number]: boolean} = {}
		for _, tower in snapshot.towers do
			local old = ranks[tower.id]
			if not old or old.level ~= tower.level then
				if old then
					old.gui:Destroy()
				end
				local x, z = Map.toWorld(tower.x, tower.y)
				ranks[tower.id] = {gui = rank(area, tower), level = tower.level, position = Vector3.new(x, 0, z)}
			end
			keep[tower.id] = true
		end
		for id, entry in ranks do
			if not keep[id] then
				entry.gui:Destroy()
				ranks[id] = nil
			end
		end
		table.clear(keep)
		for _, enemy in snapshot.enemies do
			local meter = meters[enemy.id] or health(area, enemy)
			meters[enemy.id] = meter
			meter.update(enemy)
			keep[enemy.id] = true
		end
		for id, meter in meters do
			if not keep[id] then
				meter.gui:Destroy()
				meters[id] = nil
			end
		end
	end

	local function update(targets: {[number]: Vector3})
		local camera = workspace.CurrentCamera
		if not camera then
			return
		end
		local origin, size = field.AbsolutePosition, field.AbsoluteSize
		area.Position, area.Size = UDim2.fromOffset(origin.X, origin.Y), UDim2.fromOffset(size.X, size.Y)
		local function project(pos: Vector3)
			local p, visible = camera:WorldToScreenPoint(pos)
			local scale = camera:WorldToScreenPoint(pos + Vector3.xAxis).X - p.X
			return p.X - origin.X, p.Y - origin.Y, scale, visible
		end
		local used: {Playback.Rect} = {}
		for _, entry in ranks do
			local x, y, scale, visible = project(entry.position)
			entry.gui.Visible = visible
			if visible then
				local w = Playback.gemSize(scale, Map.cellSize, entry.level)
				entry.gui.Size = UDim2.fromOffset(w * entry.level, w)
				entry.gui.Position = UDim2.fromOffset(x, y + scale * 2.7)
				table.insert(used, {x = x, bottom = y + scale * 2.7 + w / 2, width = w * entry.level, height = w})
			end
		end
		for id, meter in meters do
			local x, y, scale, visible = project(targets[id])
			meter.gui.Visible = visible and x >= 0 and x <= size.X and y >= 0 and y <= size.Y
			if meter.gui.Visible then
				local width = if meter.boss then math.clamp(scale * 7, 36, 74) else math.clamp(scale * 4, 13, 36)
				local height = math.clamp(scale + 2, 4, 8)
				local icon = math.clamp(scale * 2 + 5, 11, 19)
				meter.gui.Size = UDim2.fromOffset(width, height)
				local block = height + (if meter.badge.Visible then icon + 1 else 0)
				local bottom = math.max(block, y - scale * (if meter.boss then 9.5 else 6))
				local mx, my = Playback.place(used, x, bottom, width, block, size.X, size.Y)
				meter.gui.Position = UDim2.fromOffset(mx, my)
				meter.badge.Size = UDim2.fromOffset(icon, icon)
			end
		end
	end
	return {render = render, update = update, destroy = function() screen:Destroy() end}
end

return mount
