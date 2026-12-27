--!strict
local Shared = game:GetService("ReplicatedStorage").Shared
local Contracts = require(Shared.Contracts)
local Playback = require(Shared.Playback)
local Catalog = require(Shared.TowerConfig)
local Map = require(Shared.GreenValley)
local Art = require(script.Parent:WaitForChild("WorldArt"))

type Effect = Contracts.Effect
type Flight = { shot: Effect, parts: {Part}, origin: Vector3, progress: number }
type Flash = { part: Part, origin: Vector3, velocity: Vector3, age: number }
local rgb, v = Color3.fromRGB, Vector3.new

local function arc(origin: Vector3, target: Vector3, t: number, ice: boolean): Vector3
	return origin:Lerp(target, t) + v(0, (if ice then 25 else 11) * t * (1-t), 0)
end

local function mount(folder: Folder)
	local flights: {[string]: Flight} = {}
	local flashes: {Flash} = {}
	local function spark(pos: Vector3, velocity: Vector3, color: Color3, size: number, name: string)
		local p = Art.part(folder, name, CFrame.new(pos) * CFrame.Angles(0.65, 0, 0.78),
			Vector3.one * size, color, if name == "Water" then Enum.PartType.Ball else nil)
		table.insert(flashes, {part = p, origin = pos, velocity = velocity, age = 0})
	end

	local function burst(pos: Vector3, color: Color3, radius: number, count: number, name: string)
		for j = 1, count do
			local angle = 2 * math.pi * j / count
			local direction = v(math.sin(angle), 0, math.cos(angle))
			spark(pos + direction * 0.85, direction * radius + v(0, j % 3, 0), color, 1.15, name)
		end
	end

	local function render(snapshot: Contracts.Snapshot, towers: {[number]: Model})
		local keep: {[string]: boolean} = {}
		for _, shot in snapshot.flights do
			local key = Playback.key(shot)
			keep[key] = true
			if not flights[key] then
				local parts: {Part} = {}
				local origin = towers[shot.towerId]:GetPivot().Position + v(0, 6, 0)
				local ice = shot.attack == "Catapult"
				for i = 1, 3 do
					local p = Art.part(folder, if i == 1 then "Projectile" else "Tail", CFrame.new(origin),
						Vector3.one * (2.65 - i * 0.52), if i == 2 then rgb(255, 253, 199) else Art.colors[shot.attack],
						if ice then Enum.PartType.Block else Enum.PartType.Ball)
					if ice and i == 1 then
						p.Material = Enum.Material.SmoothPlastic
					end
					table.insert(parts, p)
				end
				flights[key] = {shot = shot, parts = parts, origin = origin, progress = 0}
			end
		end
		for key, flight in flights do
			if not keep[key] then
				for _, part in flight.parts do
					part:Destroy()
				end
				flights[key] = nil
			end
		end

		Playback.effects(snapshot.effects, function(effect, short)
			local attack = effect.attack
			local color = Art.colors[attack]
			-- Башня могла быть продана с момента удара. World удаляет её после render.
			local tower = towers[effect.towerId]
			local origin = if tower then tower:GetPivot().Position + v(0, 6, 0) else nil
			if effect.kind == "Shot" then
				if origin and attack == "Geyser" then
					local radius = Catalog.levels.Geyser[effect.level].radius * Map.cellSize
					burst(origin - v(0, 4, 0), color, radius, 16, "Water")
				elseif origin then
					burst(origin, color, 2.8, 4, "Shot")
				end
				return
			end
			local pos = Art.position(effect.distance) + v(0, 2.2, 0)
			if short and origin then
				for j = 1, 6 do
					spark(arc(origin, pos, j/7, attack == "Catapult"), Vector3.yAxis, color, 0.7 + 0.16*j, "Streak")
				end
			end
			burst(pos, color, if attack == "Shard" then 2 else 4, if attack == "Shard" then 3 else 6, "Hit")
			spark(pos, Vector3.yAxis, rgb(255, 246, 202), 1.9, "Flash")
		end)
		for _, event in snapshot.events do
			if event.kind == "GateHit" or event.kind == "Breach" then
				burst(Art.position(#Map.path - 1) + v(4, 3, 0), rgb(255, 66, 35), 6, 9, event.kind)
			end
		end
	end

	local function update(dt: number, tick: number, targets: {[number]: Vector3})
		for _, flight in flights do
			local shot = flight.shot
			local target = targets[shot.enemyId] + v(0, 2.4, 0)
			local t = Playback.progress(shot, tick, flight.progress)
			flight.progress = t
			for i, part in flight.parts do
				local pos = arc(flight.origin, target, math.max(0, t - (i-1)*0.085), shot.attack == "Catapult")
				part.CFrame = CFrame.new(pos) * CFrame.Angles(0.6, t*5, t*4)
			end
		end
		for i = #flashes, 1, -1 do
			local flash = flashes[i]
			flash.age += dt
			local t = flash.age / 0.37
			if t >= 1 then
				flash.part:Destroy()
				table.remove(flashes, i)
			else
				flash.part.Position = flash.origin + flash.velocity * (2*t - t*t) + v(0, 6*t*(1-t), 0)
				flash.part.Transparency = t*t
			end
		end
	end
	return {render = render, update = update}
end

return mount
