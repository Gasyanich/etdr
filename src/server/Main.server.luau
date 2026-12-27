--!strict
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

Players.CharacterAutoLoads = false

local Match = require(ReplicatedStorage.Shared.Match)
local remote = Instance.new("RemoteEvent")
remote.Name = "MatchEvent"

type Session = {
	match: Match.State,
	ready: boolean,
}

local sessions: { [Player]: Session } = {}

local function sendInitial(player: Player, session: Session)
	-- Ready подтверждает наличие подписки на снимки. В старых сборках
	-- Studio без Presence это единственный доступный сигнал готовности.
	local available, connected = pcall(function()
		return player.Presence == Enum.PlayerPresence.Connected
	end)
	if available and not connected then
		return
	end
	session.ready = true
	remote:FireClient(player, Match.snapshot(session.match))
end

Players.PlayerRemoving:Connect(function(player)
	sessions[player] = nil
end)

remote.OnServerEvent:Connect(function(player: Player, payload: unknown, ...: unknown)
	if player.Parent ~= Players or select("#", ...) ~= 0 then
		return
	end
	local session = sessions[player]
	if not session then
		if payload ~= "Ready" then
			return
		end
		-- Работает и для игрока, уже вошедшего к моменту запуска скрипта.
		session = { match = Match.new(1), ready = false }
		sessions[player] = session
		sendInitial(player, session)
		return
	end
	if not session.ready then
		return
	end
	local state = session.match
	local allowed = Match.allowRequest(state)
	if payload == "Ready" then
		if allowed then
			remote:FireClient(player, Match.snapshot(state))
		end
		return
	end
	local ack = Match.command(state, payload, not allowed)
	if allowed then
		remote:FireClient(player, Match.snapshot(state), ack)
	elseif ack.result == "RateLimited" then
		remote:FireClient(player, nil, ack)
	end
end)

-- Часы используют прошедшее время кадра, без физики персонажа и предсказания клиента.
RunService.Heartbeat:Connect(function(seconds: number)
	for player, session in sessions do
		if not session.ready then
			sendInitial(player, session)
			continue
		end
		local state = session.match
		if Match.advance(state, seconds) then
			remote:FireClient(player, Match.snapshot(state))
		end
	end
end)

-- Клиент видит канал только после установки обработчика.
remote.Parent = ReplicatedStorage
