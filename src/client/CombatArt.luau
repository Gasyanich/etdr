--!strict
local Shared = game:GetService("ReplicatedStorage").Shared
local Contracts = require(Shared.Contracts)
local Playback = require(Shared.Playback)
local Catalog = require(Shared.TowerConfig)
local Map = require(Shared.CrystalDepths)
local Art = require(script.Parent:WaitForChild("WorldArt"))
local Particles = require(script.Parent:WaitForChild("Particles"))
local mountAudio = require(script.Parent:WaitForChild("Audio"))

type Effect = Contracts.Effect
type Flight = { shot: Effect, parts: {Part}, origin: Vector3, progress: number }
type Flash = { part: Part, origin: Vector3, velocity: Vector3, age: number }
local rgb, v = Color3.fromRGB, Vector3.new

local function arc(origin: Vector3, target: Vector3, t: number, ice: boolean): Vector3
	return origin:Lerp(target, t) + v(0, (if ice then 25 else 11) * t * (1-t), 0)
end

local function mount(folder: Folder)
	local audio = mountAudio(folder)
	local random = Random.new()
	local flights: {[string]: Flight} = {}
	local flashes: {Flash} = {}
	local function spark(pos: Vector3, velocity: Vector3, color: Color3, size: number, name: string)
		local p = Art.part(folder, name, CFrame.new(pos) * CFrame.Angles(0.65, 0, 0.78),
			Vector3.one * size, color, if name == "Water" or name == "Flash" then Enum.PartType.Ball else nil)
		if name == "Hit" then
			p.Material = Enum.Material.Ice
			p.Size = v(0.52, size, 0.62)
			p.CFrame = CFrame.lookAlong(pos, velocity) * CFrame.Angles(1.25, 0, 0.5)
		end
		table.insert(flashes, {part = p, origin = pos, velocity = velocity, age = 0})
		return p
	end

	local function burst(pos: Vector3, color: Color3, radius: number, count: number, name: string)
		for j = 1, count do
			local angle = 2 * math.pi * (j + random:NextNumber(-0.25, 0.25)) / count
			local direction = v(math.sin(angle), 0, math.cos(angle))
			local velocity = direction * radius * random:NextNumber(0.7, 1) + v(0, j % 3, 0)
			local size = if name == "Water" then random:NextNumber(0.42, 0.92) else random:NextNumber(0.75, 1.35)
			spark(pos + direction * 0.85, velocity, color, size, name)
		end
	end

	local function render(snapshot: Contracts.Snapshot, towers: {[number]: Model}, recoil: (number) -> ())
		audio.pause(snapshot.paused)
		local keep: {[string]: boolean} = {}
		for _, shot in snapshot.flights do
			local key = Playback.key(shot)
			keep[key] = true
			if not flights[key] then
				local parts: {Part} = {}
				local origin = Art.muzzle(towers[shot.towerId])
				local ice = shot.attack == "Catapult"
				for i = 1, 2 do
					local p = Art.part(folder, if i == 1 then "Projectile" else "Tail", CFrame.new(origin),
						Vector3.one * (2.65 - i * 0.52), if i == 2 then rgb(255, 253, 199) else Art.colors[shot.attack],
						if ice then Enum.PartType.Block else Enum.PartType.Ball)
					if ice and i == 1 then
						p.Material = Enum.Material.Ice
					end
					if i == 1 then
						Particles.trail(p, Art.colors[shot.attack])
						Particles.emit(p, Vector3.zero, if ice then "Frost" else "Flame", 35, 2.4)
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
			local origin = if tower then Art.muzzle(tower) else nil
			if effect.kind == "Shot" then
				if origin and attack == "Geyser" then
					local radius = Catalog.levels.Geyser[effect.level].radius * Map.cellSize
					burst(origin - v(0, 4, 0), color, radius, 16, "Water")
				elseif origin then
					burst(origin, color, 2.8, 4, "Shot")
				end
				return
			end
			local pos = Art.position(effect.distance) + v(0, 2.8, 0)
			audio.hit(attack)
			recoil(effect.enemyId)
			if short and origin then
				for j = 1, 6 do
					spark(arc(origin, pos, j/7, attack == "Catapult"), Vector3.yAxis, color, 0.7 + 0.16*j, "Streak")
				end
			end
			local small = attack == "Shard"
			local water = attack == "Geyser"
			local fire = attack == "Obelisk"
			local flash = spark(pos, Vector3.yAxis, rgb(255, 246, 202), if small then 0.8 else 1.65, "Flash")
			local style = if water then "Spray" elseif fire then "Embers" else "Frost"
			Particles.emit(flash, Vector3.zero, style, 0, 1.3):Emit(if small then 3 else 9)
			if fire then
				Particles.emit(flash, Vector3.zero, "Flame", 0, 5):Emit(5)
			else
				burst(pos, color, if small then 2 else 4, if small then 3 else 6, if water then "Water" else "Hit")
			end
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
			local target = targets[shot.enemyId] + v(0, 2.8, 0)
			local t = Playback.progress(shot, tick, flight.progress)
			flight.progress = t
			for i, part in flight.parts do
				local pos = arc(flight.origin, target, math.max(0, t - (i-1)*0.085), shot.attack == "Catapult")
				part.CFrame = CFrame.new(pos) * CFrame.Angles(0.6, t*5, 0)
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
				flash.part.Transparency = if flash.part.Name == "Flash" then math.min(t*3, 1) else t*t
			end
		end
	end
	return {render = render, update = update}
end

return mount
