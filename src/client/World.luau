--!strict
local Shared = game:GetService("ReplicatedStorage").Shared
local RunService = game:GetService("RunService")
local Map = require(Shared.GreenValley)
local Contracts = require(Shared.Contracts)
local Playback = require(Shared.Playback)
local Art = require(script.Parent:WaitForChild("WorldArt"))
local mountMarkers = require(script.Parent:WaitForChild("Markers"))
local mountRoad = require(script.Parent:WaitForChild("RoadArt"))
local mountCombat = require(script.Parent:WaitForChild("CombatArt"))

type Enemy = {
	model: Model,
	from: number, to: number, distance: number, attack: number,
}

local function mount(field: Frame)
	local folder = Instance.new("Folder")
	folder.Name = "MatchWorld"
	folder.Parent = workspace

	local towers: {[number]: Model} = {}
	local enemies: {[number]: Enemy} = {}
	local targets: {[number]: Vector3} = {}
	local markers = mountMarkers(field)
	local road = mountRoad(folder)
	local combat = mountCombat(folder)
	local time = Playback.new()

	local function update(seconds: number)
		local dt = seconds * time.speed
		local fraction = Playback.step(time, seconds)
		for id, enemy in enemies do
			local d = enemy.from + (enemy.to - enemy.from) * fraction
			enemy.distance = d
			local pos = Art.position(d)
			targets[id] = pos
			local facing = Art.position(d + 0.18) - Art.position(d - 0.18)
			local stride = if d < #Map.path - 1 then math.sin(d * 10) else 0
			enemy.attack = math.max(0, enemy.attack - dt / 0.46)
			local swing = math.sin(math.pi * enemy.attack)
			local cf = CFrame.lookAlong(pos, facing) * CFrame.new(0, math.abs(stride) * 0.29, -swing * 1.6)
			enemy.model:PivotTo(cf * CFrame.Angles(-swing * 0.44, 0, stride * 0.075))
		end
		combat.update(dt, time.flightTick, targets)
		road.update(dt)
	end

	local function render(snapshot: Contracts.Snapshot)
		Playback.receive(time, snapshot)
		local keep: {[number]: boolean} = {}
		for _, tower in snapshot.towers do
			if not towers[tower.id] then
				local x, z = Map.toWorld(tower.x, tower.y)
				local angle = if tower.kind == "Catapult" then math.rad(70) else 0
				local cf = CFrame.new(x, 0, z) * CFrame.Angles(0, angle, 0)
				towers[tower.id] = Art.clone(folder, tower.kind, "Tower" .. tower.id, cf)
			end
			Art.level(towers[tower.id], tower)
			keep[tower.id] = true
		end
		road.render(snapshot)
		combat.render(snapshot, towers)
		for id, model in towers do
			if not keep[id] then
				model:Destroy()
				towers[id] = nil
			end
		end

		table.clear(keep)
		for _, view in snapshot.enemies do
			local enemy = enemies[view.id]
			if not enemy then
				local model = Art.clone(folder, view.kind, "Enemy" .. view.id, CFrame.new(Art.position(view.distance)))
				enemy = {
					model = model,
					distance = view.distance, from = view.distance, to = view.distance, attack = 0,
				}
				enemies[view.id] = enemy
			end
			enemy.from, enemy.to = enemy.distance, view.distance
			keep[view.id] = true
		end
		for id, enemy in enemies do
			if not keep[id] then
				enemy.model:Destroy()
				enemies[id], targets[id] = nil, nil
			end
		end
		for _, event in snapshot.events do
			local id = event.enemyId
			if event.kind == "GateHit" and id and enemies[id] then
				enemies[id].attack = 1
			end
		end
		markers.render(snapshot)
		update(0)
		markers.update(targets)
	end

	local connection = RunService.PreRender:Connect(function(dt)
		if time.speed > 0 then
			update(dt)
		end
		markers.update(targets)
	end)
	return {render = render, destroy = function()
		connection:Disconnect()
		markers.destroy()
		folder:Destroy()
	end}
end

return mount
