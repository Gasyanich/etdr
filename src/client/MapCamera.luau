--!strict
local Shared = game:GetService("ReplicatedStorage").Shared
local Map = require(Shared.CrystalDepths)
local Contracts = require(Shared.Contracts)

local rotation = CFrame.Angles(math.rad(-40), 0, 0)
local halfWidth, halfDepth = Map.toWorld(Map.width, Map.height)

local function ground(camera: Camera, x: number, y: number): Vector3
	local ray = camera:ScreenPointToRay(x, y)
	return ray.Origin - ray.Direction * (ray.Origin.Y / ray.Direction.Y)
end

-- Прямоугольник игрового поля и InputObject.Position в координатах CoreUISafeInsets.
local function mount(field: Frame)
	local camera: Camera? = nil
	local focus = Vector3.zero
	local zoom = 1
	local anchor: Vector3? = nil
	local selected: Contracts.Cell? = nil
	local size = Vector2.zero
	local origin = Vector2.zero
	local distance, overview, nearest = 0, 0, 0

	local function place(cam: Camera)
		cam.CFrame = rotation + (focus - rotation.LookVector * distance)
		local center = origin + size / 2
		cam.CFrame += focus - ground(cam, center.X, center.Y)
		cam.Focus = CFrame.new(focus)
	end

	local function adjust(cam: Camera, delta: Vector3)
		local target = focus + delta
		focus = Vector3.new(math.clamp(target.X, -halfWidth, halfWidth), 0, math.clamp(target.Z, -halfDepth, halfDepth))
		place(cam)
		if anchor then
			local p = cam:WorldToScreenPoint(anchor)
			if p.Z <= 1 then
				-- При резком приближении с другого края карты точка могла
				-- оказаться позади камеры. Вернём её в центр до проекции.
				focus = anchor
				place(cam)
				return
			end
			local cell = (cam:WorldToScreenPoint(anchor + Vector3.xAxis * Map.cellSize)).X - p.X
			local h = math.min(size.Y * 0.46, cell + 4)
			local w = math.min(size.X * 0.46, cell * 0.65 + 4)
			local x = math.clamp(p.X, origin.X + w, origin.X + size.X - w)
			local y = math.clamp(p.Y, origin.Y + h, origin.Y + size.Y - h * 0.72)
			if x ~= p.X or y ~= p.Y then
				focus += anchor - ground(cam, x, y)
				place(cam)
			end
		end
	end

	-- Калибруем только при изменении окна или панелей. Ближний край
	-- в перспективе шире дальнего. Проверяем его и оба высоких портала.
	local function measure(cam: Camera)
		local saved = focus
		focus = Vector3.zero
		local edge = halfDepth - Map.cellSize * 2.5
		local function fits(world: Vector3): boolean
			local p = cam:WorldToScreenPoint(world)
			return p.Z > 1 and p.X >= origin.X + 4 and p.X <= origin.X + size.X - 4
				and p.Y >= origin.Y + 4 and p.Y <= origin.Y + size.Y - 4
		end
		local low, high = halfDepth, 4096
		for _ = 1, 15 do
			distance = (low + high) / 2
			place(cam)
			local visible = true
			for _, side in {-1, 1} do
				local x = (halfWidth + Map.cellSize / 2) * side
				visible = visible and fits(Vector3.new(x, 0, edge))
					and fits(Vector3.new(x, 6, -edge))
					and fits(Vector3.new(x + side * 31, 24, if side < 0 then -32 else 16))
			end
			if visible then
				high = distance
			else
				low = distance
			end
		end
		overview = high
		local focal = cam.ViewportSize.Y / (2 * math.tan(math.rad(cam.FieldOfView / 2)))
		nearest = math.max(45, 28 * focal / size.Y, 7 * Map.cellSize * focal / size.X)
		zoom = math.clamp(zoom, 1, math.max(1, overview / nearest))
		distance = overview / zoom
		focus = saved
	end

	local api = {}
	function api.update()
		local cam = workspace.CurrentCamera
		if not cam or field.AbsoluteSize.Y < 1 or field.AbsoluteSize.X < 1 then
			return
		end
		if cam ~= camera or size ~= field.AbsoluteSize or origin ~= field.AbsolutePosition
			or cam.CameraType ~= Enum.CameraType.Scriptable then
			camera = cam
			size, origin = field.AbsoluteSize, field.AbsolutePosition
			cam.CameraType = Enum.CameraType.Scriptable
			cam.FieldOfViewMode = Enum.FieldOfViewMode.Vertical
			-- На низком качестве мелкие детали исчезают за дальностью отрисовки.
			-- Подбираем объектив по доступной области, сохраняя наклон и масштаб.
			local focalLimit = math.max(1, math.min(0.85 * (size.X - 8), 2.85 * (size.Y - 8)))
			cam.FieldOfView = math.clamp(math.deg(2 * math.atan(cam.ViewportSize.Y / (2 * focalLimit))), 44, 66)
			measure(cam)
			adjust(cam, Vector3.zero)
		end
		cam.Focus = CFrame.new(focus)
	end

	function api.move(oldX: number, oldY: number, x: number, y: number, factor: number)
		local cam = camera
		if not cam then
			return
		end
		local before = ground(cam, oldX, oldY)
		if factor ~= 1 then
			zoom = math.clamp(zoom * factor, 1, math.max(1, overview / nearest))
			distance = overview / zoom
			if zoom == 1 then
				focus = Vector3.zero
				adjust(cam, Vector3.zero)
				return
			end
			place(cam)
		end
		adjust(cam, before - ground(cam, x, y))
	end

	function api.select(cell: Contracts.Cell?)
		if selected == cell then
			return
		end
		selected = cell
		anchor = nil
		if cell then
			local x, z = Map.toWorld(cell.x, cell.y)
			anchor = Vector3.new(x, 0, z)
			if camera then
				adjust(camera, Vector3.zero)
			end
		end
	end

	function api.pick(x: number, y: number): Contracts.Cell?
		if camera then
			local p = ground(camera, x, y)
			return Map.fromWorld(p.X, p.Z)
		end
		return nil
	end

	function api.reset()
		camera, focus, zoom, anchor, selected = nil, Vector3.zero, 1, nil, nil
		api.update()
	end
	return api
end

return mount
