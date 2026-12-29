--!strict
local rgb = Color3.fromRGB
local Particles = {}

-- Для вспышек Rate = 0, частицы появляются только по подтверждённому удару.
function Particles.emit(parent: BasePart, offset: Vector3, style: string, rate: number, size: number): ParticleEmitter
	local anchor = Instance.new("Attachment")
	anchor.Position = offset
	anchor.Parent = parent
	local e = Instance.new("ParticleEmitter")
	e.Name, e.Rate = style, rate
	e.Lifetime = NumberRange.new(0.38, 0.68)
	e.Rotation, e.RotSpeed = NumberRange.new(-30, 30), NumberRange.new(-60, 60)
	e.SpreadAngle = Vector2.new(25, 25)
	e.Speed = NumberRange.new(2, 4)
	e.LightEmission = 0.55
	e.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.65), NumberSequenceKeypoint.new(0.18, 0.12),
		NumberSequenceKeypoint.new(1, 1),
	})
	e.Size = NumberSequence.new(size, size * 0.15)
	if style == "Steam" then
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.LightEmission = 0.4
		e.Size = NumberSequence.new(size * 0.5, size)
		e.Transparency = NumberSequence.new(0.18, 1)
		e.Acceleration = Vector3.new(2, 2, 0)
		e.Lifetime = NumberRange.new(0.9, 1.35)
	elseif style == "Flame" then
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.LightEmission, e.Brightness = 0.75, 3
		e.Transparency = NumberSequence.new(0.01, 0.85)
		e.Color = ColorSequence.new(rgb(255, 169, 13), rgb(230, 14, 3))
		e.Speed = NumberRange.new(3, 6)
	else
		local water = style == "Spray"
		e.LightEmission, e.Brightness = 1, 2
		e.Texture = if water then "rbxasset://textures/glow.png" else "rbxasset://textures/sparkle.png"
		local color = if water then rgb(25, 165, 255) elseif style == "Frost" then rgb(142, 228, 255) else rgb(255, 112, 14)
		e.Color = ColorSequence.new(rgb(255, 251, 221), color)
		if water or rate == 0 then
			e.Acceleration = Vector3.new(0, -38, 0)
			e.Speed = NumberRange.new(6, 12)
			e.SpreadAngle = Vector2.new(68, 68)
			e.Lifetime = NumberRange.new(0.24, 0.44)
		end
	end
	e.Parent = anchor
	return e
end

function Particles.trail(head: Part, color: Color3)
	local a, b = Instance.new("Attachment"), Instance.new("Attachment")
	a.Position, b.Position = Vector3.yAxis * 0.85, -Vector3.yAxis * 0.85
	a.Parent, b.Parent = head, head
	local trail = Instance.new("Trail")
	trail.Attachment0, trail.Attachment1 = a, b
	trail.FaceCamera = true
	trail.Lifetime = 0.13
	trail.WidthScale = NumberSequence.new(1, 0)
	trail.Transparency = NumberSequence.new(0.08, 1)
	trail.Color = ColorSequence.new(Color3.new(1, 1, 1), color)
	trail.LightEmission = 0.75
	trail.Parent = head
end

return Particles
