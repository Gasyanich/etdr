--!strict
local playerGui = game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui") :: PlayerGui
local Storage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local GuiService = game:GetService("GuiService")
local Input = game:GetService("UserInputService")
local StarterGui = game:GetService("StarterGui")
local ContentProvider = game:GetService("ContentProvider")
local Lighting = game:GetService("Lighting")

playerGui.ScreenOrientation = Enum.ScreenOrientation.LandscapeSensor
GuiService.TouchControlsEnabled = false
StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, false)
StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Chat, false)

local remote = Storage:WaitForChild("MatchEvent") :: RemoteEvent
local shared = Storage:WaitForChild("Shared")
for _, name in { "Contracts", "Clock", "Playback", "GreenValley", "TowerConfig", "WaveConfig", "EconomyConfig", "Economy", "Range", "Controls", "Gestures" } do
	shared:WaitForChild(name)
end
local Catalog = require(Storage.Shared.TowerConfig)
local models = Storage:WaitForChild("Models")
local sculptures: {Instance} = {}
for _, kind in Catalog.order do
	local model = models:WaitForChild(kind)
	model:WaitForChild("Root")
	table.insert(sculptures, model:WaitForChild("Sculpture"))
end
for _, kind in { "Goblin", "Rider", "Ogre", "Troll" } do
	models:WaitForChild(kind):WaitForChild("Root")
end
-- Не задерживаем появление карты, пока загружаются модели.
local preload = task.spawn(function()
	ContentProvider:PreloadAsync(sculptures)
end)
local exposure = Lighting.ExposureCompensation
Lighting.ExposureCompensation = -0.55
local Controls = require(Storage.Shared.Controls)
local Gestures = require(Storage.Shared.Gestures)
local Contracts = require(Storage.Shared.Contracts)

local mountWorld = require(script.Parent:WaitForChild("World"))
local mountHud = require(script.Parent:WaitForChild("Hud"))
local mountPreview = require(script.Parent:WaitForChild("Preview"))
local mountCamera = require(script.Parent:WaitForChild("MapCamera"))

local hud = mountHud(playerGui)
local camera = mountCamera(hud.field)
local preview = mountPreview()
local world = mountWorld(hud.field)
local state: Controls.State? = nil
local gesture = Gestures.new()
local connections: { RBXScriptConnection } = {}

local function resetInput()
	gesture = Gestures.new()
end

local function refresh(current: Controls.State)
	hud.render(current)
	preview.render(current)
	camera.select(current.cell)
end

local function receive(snapshot: Contracts.Snapshot?, ack: Contracts.Ack?)
	local current = state
	if snapshot and (not current or snapshot.matchId > current.snapshot.matchId) then
		if current then
			world.destroy()
			world = mountWorld(hud.field)
		end
		resetInput()
		camera.reset()
		current = Controls.new(snapshot)
		state = current
		world.render(snapshot)
	elseif current then
		if Controls.receive(current, snapshot, ack) then
			world.render(current.snapshot)
		end
	else
		return
	end
	refresh(current)
end

local function tap(target: string, x: number, y: number)
	local current = state
	if not current or current.pending then
		return
	end
	if target == "" then
		Controls.select(current, camera.pick(x, y))
	elseif target == "Cancel" then
		Controls.clear(current)
	elseif Catalog.levels[target] then
		Controls.choose(current, target :: Contracts.TowerKind)
	else
		local command = Controls.command(current, target)
		if command then
			remote:FireServer(command)
		end
	end
	refresh(current)
end

-- Начало и отпускание обрабатываются вместе для карты и HUD. Даже если второй
-- палец попал на кнопку, после масштабирования ни одна команда не отправится.
local function pointer(input: InputObject): unknown
	if input.UserInputType == Enum.UserInputType.Touch then
		return input
	elseif input.UserInputType == Enum.UserInputType.MouseButton1 then
		return "Mouse"
	end
	return nil
end

table.insert(connections, Input.InputBegan:Connect(function(input, processed)
	local id = pointer(input)
	if not id or not state or GuiService.MenuIsOpen then
		return
	end
	local p = input.Position
	local target = hud.target(p.X, p.Y)
	if (processed and target == "") or state.pending then
		target = "-"
	end
	Gestures.begin(gesture, id, p.X, p.Y, target, os.clock())
end))

table.insert(connections, Input.InputChanged:Connect(function(input, processed)
	local p = input.Position
	local kind = input.UserInputType
	if kind == Enum.UserInputType.MouseWheel then
		if not processed and hud.target(p.X, p.Y) == "" and not GuiService.MenuIsOpen then
			gesture.moved = true
			camera.move(p.X, p.Y, p.X, p.Y, 1.18 ^ p.Z)
		end
	elseif kind == Enum.UserInputType.Touch or kind == Enum.UserInputType.MouseMovement then
		local id = if kind == Enum.UserInputType.Touch then input else "Mouse"
		local x, y, nextX, nextY, scale = Gestures.move(gesture, id, p.X, p.Y)
		if x and y and nextX and nextY and scale then
			camera.move(x, y, nextX, nextY, scale)
		end
	end
end))

table.insert(connections, Input.InputEnded:Connect(function(input)
	local id = pointer(input)
	if not id then
		return
	end
	local p = input.Position
	local target = Gestures.finish(gesture, id, p.X, p.Y, hud.target(p.X, p.Y), os.clock())
	if target and input.UserInputState == Enum.UserInputState.End and not GuiService.MenuIsOpen then
		tap(target, p.X, p.Y)
	end
end))

table.insert(connections, Input.WindowFocusReleased:Connect(resetInput))
table.insert(connections, GuiService.MenuOpened:Connect(resetInput))
table.insert(connections, RunService.PreRender:Connect(camera.update))
table.insert(connections, remote.OnClientEvent:Connect(receive))
script.Destroying:Connect(function()
	if coroutine.status(preload) == "suspended" then
		task.cancel(preload)
	end
	Lighting.ExposureCompensation = exposure
	for _, connection in connections do
		connection:Disconnect()
	end
	preview.destroy()
	world.destroy()
	hud.destroy()
end)
remote:FireServer("Ready")
