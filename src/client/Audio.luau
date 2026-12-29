--!strict
-- Один канал на стихию. Групповое попадание не умножает громкость.
local function mount(parent: Folder)
	local output = Instance.new("AudioDeviceOutput")
	output.Name = "ValleyMix"
	output.Parent = parent

	local function channel(name: string, id: string, gain: number): AudioPlayer
		local player = Instance.new("AudioPlayer")
		player.Name, player.Asset, player.Volume = name, "rbxassetid://" .. id, gain
		player.Parent = output
		local wire = Instance.new("Wire")
		wire.SourceInstance, wire.TargetInstance = player, output
		wire.Parent = player
		return player
	end

	local music = channel("Valley", "80063457363581", 0.19)
	local hits: {[string]: AudioPlayer} = {
		Geyser = channel("Water", "113153090673751", 0.48),
		Catapult = channel("Ice", "110783620115054", 0.38),
		Obelisk = channel("Fire", "86836593542651", 0.32),
	}
	music.Looping = true
	music:Play()
	local last: {[string]: number} = {}
	local random = Random.new()
	local function hit(attack: string)
		local player = hits[attack]
		local now = os.clock()
		if not player or not player.IsReady or now - (last[attack] or -1) < 0.14 then
			return
		end
		last[attack] = now
		player.PlaybackSpeed = random:NextNumber(0.94, 1.06)
		player.TimePosition = 0
		player:Play()
	end
	return {hit = hit, pause = function(paused: boolean)
		music.Volume = if paused then 0.07 else 0.19
	end}
end

return mount
