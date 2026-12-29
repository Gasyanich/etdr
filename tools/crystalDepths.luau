--!strict
-- Запечённая сцена Rojo. Маршрут и свободные клетки общие с симуляцией.
local map = require("../src/shared/CrystalDepths")
local format = string.format
local groups: { [string]: { string } } = {}
local order: { string } = {}
local function group(name: string)
	table.insert(order, name)
	groups[name] = {}
	return groups[name]
end

type Parts = { string }
local function part(parent: Parts, name: string, color: number, x: number, y: number, z: number,
	w: number, h: number, d: number, yaw: number?, roll: number?, material: string?)
	local c, s = math.cos(yaw or 0), math.sin(yaw or 0)
	local a, b = math.cos(roll or 0), math.sin(roll or 0)
	local rotation = format("%.6f,%.6f,%.6f,%.6f,%.6f,0,%.6f,%.6f,%.6f", c*a, -c*b, s, b, a, -s*a, s*b, c)
	local r = math.floor(color / 65536) / 255
	local g = math.floor(color / 256) % 256 / 255
	local blue = color % 256 / 255
	table.insert(parent, format(
		'{"Name":"%s","ClassName":"Part","Properties":{"Anchored":true,"CanCollide":false,"CanTouch":false,"CanQuery":false,'
		.. '"CastShadow":%s,"Material":"%s","Color":[%.5f,%.5f,%.5f],'
		.. '"Size":[%.3f,%.3f,%.3f],"CFrame":[%.3f,%.3f,%.3f,%s]}}',
		name, tostring(y > 1 and material ~= "Neon"), material or "SmoothPlastic", r, g, blue, w, h, d, x, y, z, rotation))
end

local land, stone, rift = group("Plateaus"), group("Rocks"), group("Rift")
local fungi, gems, timber = group("Fungi"), group("Crystals"), group("Timber")
local road, bridge, mine, gate = group("Road"), group("Bridge"), group("Entrance"), group("Gate")
local neon, quarter = "Neon", math.pi / 4
local slate = {0x26245c, 0x343471, 0x273766, 0x1e285a, 0x303776, 0x233663}
local caps = {0x42488c, 0x485296, 0x4853a0, 0x2b4177, 0x434682, 0x2c487a}
local function pick(list: {number}, n: number): number
	return list[n % #list + 1]
end

-- Пропасть продолжается за краями кадра. Обрывы собраны из отдельных ярусов.
part(rift, "Dark", 0x080b26, 0, -104, 0, 3000, 8, 3000)
part(rift, "Haze", 0x211448, 0, -55, 0, 60, 4, 560, 0, 0, neon)
part(rift, "Veil", 0x311759, 0, -54, 0, 19, 3, 560, 0, 0, neon)
local bridgeZ = 0
for _, cell in map.path do
	if map.tile(cell.x, cell.y) == "=" then
		local _, z = map.toWorld(cell.x, cell.y)
		bridgeZ = z
		break
	end
end
for _, side in {-1, 1} do
	part(land, "Shelf", 0x1b3666, side*96, -9, 0, 152, 17.94, 198)
	part(land, "Basalt", 0x151c4e, side*99, -34, 0, 150, 36, 209)
	for i = -10, 10 do
		local z, n = i*10, i*7 + side*3
		local x = side*(19 + n%5)
		local gap = math.abs(z-bridgeZ) <= 6
		local depth = 10+(n*n + 3*i)%18
		local inset = side*(6+(n*n+i*3)%8)
		part(rift,"Shard",pick({0x3c2b83,0x5221a2,0x44308b,0x663bbc},n),inset-side*3,-depth-16,z+3,4,22,3.8,0.12)
		part(rift,"Stratum",pick({0x301563,0x231752,0x45208b,0x41247b},n),inset,-depth-16,z,6,32,9)
		part(rift,"Glow",pick({0x7d37cc,0x993ede,0x6a2ec5,0x5228a3},n),inset-side*3,-depth-21,z,2,34,8,0,0,neon)
		if not gap and (i+side)%5==0 then
			part(rift,"Spire",0x164186,inset,-depth+4,z,3.8,11,4)
			part(rift,"Flare",0x10c6ff,inset,-depth+10,z,2.1,9,2,0,0,neon)
		end
		part(rift, "Edge", pick(slate,n), x, -11-n%4, z, 7, 21+n%4, 10.1)
		part(rift, "Column", pick(slate,n+3), x-side*3, -23-n%7, z+1, 5, 23+n%13, 7)
		part(rift, "Light", if i%3==0 then 0x12b5d7 else 0x8739ed, x-side*5.6, -25+n%4, z+1, 1.2, 14+n%16, 2.2, 0, 0, neon)
		if not gap then
			part(land, "Lip", pick(caps,n+1), side*20.8, -1.35, z, 3.5+n%3, 3.3, 6+n%4)
		end
	end
	-- Задняя стена с широкими гранями и лесами над откосом.
	for i = 1, 15 do
		local x, n = side*(16+13*i), i*17 + side*4
		local h = 28+n%23
		part(stone,"Wall",pick(slate,n),x,h/2-22,-111-n%6,15,h+36,30)
		part(stone,"Cornice",pick(caps,n),x,6+n%11,-96,14,9+n%8,9+n%5)
		part(stone,"Backdrop",0x111032,x,14,-144,14,68+n%11,35)
		part(stone,"Tooth",0x181743,x+3,35+n%15,-102,6+n%5,25+n%9,10,0.12)
		part(stone,"Rim",pick(slate,n),x,-9,101+n%4,15,20+n%13,25)
	end
	for i = -9, 9 do
		local z, n = i*13, i*11+side*2
		local portal = if side < 0 then -32 else 16
		local behind = math.abs(z-portal)<29
		local w = if behind then 208 else 182
		part(stone,"Buttress",pick(slate,n),side*(w+n%4),-6,z,21,35+n%23,15)
		part(stone,"Step",pick(caps,n),side*(w-6+n%6),4,z+3,13,9+n%8,8,0.12)
		for j = 1,3 do
			local height = ((n+3*j)^2+i*11)%42
			part(stone,"Vault",pick({0x101338,0x121739,0x1e1a47,0x151f46},n+j),side*(w+6+j*16),height/2-13,z,18,16+height,15)
		end
		if i%3==0 then
			part(stone,"Seam",0x6837ab,side*(w+12),7+n%7,z,3,14,4,0,0,neon)
		end
	end
end

-- Небольшие сколы сапфировой породы. Сплошные участки под строительство ровные.
for y = 1, map.height do
	for x = 1, map.width do
		local wx, wz = map.toWorld(x,y)
		local n = x*13 + y*23 + x*y*7
		if map.tile(x,y) == "^" then
			local h = if y <= 2 then 4+n%14 elseif y >= 20 then 2+n%6 elseif x>=40 and y<=16 then 0.6 else 2+n%5
			part(stone,"Block",pick(slate,n),wx,h/2-2,wz,7.99,h+4,7.99)
			if n%3~=0 then
				part(stone,"Facet",pick(caps,n),wx+0.3,h+0.25,wz,6.85,0.65,7.2)
			end
		elseif map.canBuild(x,y) and n%5<=1 then
			part(land,"Flagstone",pick({0x203c70,0x203763,0x1c396b,0x1d3869},n),wx,-0.115,wz,7.97,0.23,7.97)
		end
	end
end

local function crystal(x: number, y: number, z: number, h: number, violet: boolean)
	local w = h * 0.3
	local body = if violet then 0x9d37f2 else 0x03c5ec
	local tip = if violet then 0xf18cff else 0x66fbff
	part(gems,"Crystal",body,x,y+h*0.4,z,w,h*0.8,w,0.15,0,neon)
	part(gems,"Point",tip,x,y+h*0.8,z,w*0.7,w*0.7,w*0.88,0.15,quarter,neon)
	part(gems,"Glint",tip,x-w*0.28,y+h*0.43,z+w*0.565,w*0.14,h*0.65,w*0.1,0,0,neon)
end

local function cluster(x: number, y: number, z: number, h: number, violet: boolean)
	if y > 0 then
		part(gems,"Bed",0x33396d,x,y/2-0.8,z,0.72*h,y+1,0.47*h)
	end
	part(gems,"Matrix",0x504989,x,y-1.6,z,0.87*h,4,0.6*h,0.15)
	crystal(x,y,z,h,violet)
	crystal(x-h*0.24,y,z+h*0.1,h*0.58,violet)
	crystal(x+h*0.23,y,z+h*0.12,h*0.42,violet)
end

local function mushroom(x: number, y: number, z: number, h: number)
	part(fungi,"Stalk",0xdea5fc,x,y+h*0.32,z,h*0.29,h*0.69,h*0.29)
	part(fungi,"Gills",0xfa8bfd,x,y+h*0.63,z,h*0.87,h*0.15,h*0.87,0.3,0,neon)
	part(fungi,"Cap",0x9937f6,x,y+h*0.81,z,h,h*0.24,h,0.3)
	part(fungi,"Crown",0xbb68ff,x,y+h*0.98,z,h*0.65,h*0.13,h*0.65,0.3)
	for _, dx in {-0.21,0.19} do
		part(fungi,"Spot",0xfdbffa,x+dx*h,y+h*1.05,z+dx*h*0.42,h*0.13,h*0.03,h*0.13,0.3,0,neon)
	end
end

for _, p in {{-157,13,-79,19},{-62,14,-83,15},{-24,8,-85,20},{37,14,-84,17},{148,13,-79,22},
	{-164,4,27,17},{-139,5,80,16},{-60,4,83,12},{-24,5,88,20},{85,5,83,12},{155,6,75,18},{164,6,-36,13}} do
	cluster(p[1],p[2],p[3],p[4],false)
end
for _, p in {{-133,12,-81},{-163,6,-54},{-162,5,52},{-88,4,77},{-41,6,75},{22,3,80},{122,3,78},{162,6,50},
	{165,6,-60},{120,12,-81},{70,13,-83},{-90,12,-83},{-16,-11,6},{17,-13,-45},{-17,-14,69}} do
	cluster(p[1],p[2],p[3],11,true)
end
for _, p in {{-110,16,-84},{-39,15,-84},{93,15,-84},{-166,6,6},{-154,6,65},{-105,5,76},{47,5,78},{147,5,72},{163,5,-11}} do
	part(fungi,"Ledge",0x394780,p[1]+3,p[2]/2-1,p[3]+1,12,p[2]+2,7)
	mushroom(p[1],p[2],p[3],9)
	mushroom(p[1]+6,p[2],p[3]+3,5)
end

for _, x in {-127,56} do
	part(timber,"Walk",0x734560,x,21,-87,48,1.9,8)
	part(timber,"Railing",0xa4696e,x,27,-83,48,0.7,0.7)
	for i = -2,2 do
		part(timber,"Pillar",0x603952,x+i*11,16,-83,1.8,24,1.8)
	end
	for _, dx in {-15,15} do
		part(timber,"Chain",0x301f46,x+dx,18,-82,0.4,6,0.4)
		part(timber,"Lantern",0xf979fc,x+dx,14,-82,2.4,3.8,2.4,0,0,neon)
	end
end

-- На дороге нет перепадов высоты, под швами остаётся тёплая подложка.
local left: number, right: number = math.huge, -math.huge
for i, cell in map.path do
	local x,z = map.toWorld(cell.x,cell.y)
	local tile = map.tile(cell.x,cell.y)
	if tile == "=" then
		left = math.min(left, x-4)
		right = math.max(right, x+4)
		part(bridge,"Bearer",0x5c3249,x,-1.2,z,8,2.1,9.7)
		for j = -1, 1 do
			part(bridge,"Board",pick({0xc47356,0xef9d67,0xd58455},j+i),x+j*8/3,0.12,z,2.51,0.56,10.3,0,0,"Wood")
		end
	else
		part(road,"Grout",0x975665,x,0.09,z,8,0.21,8)
		part(road,"Paver",pick({0xf3ad70,0xfab578,0xffbd81,0xfdb87a},i),x,0.29,z,7.85,0.22,7.85)
		part(road,"Lip",0xffdfa7,x,0.401,z+3.65,7.6,0.035,0.38)
	end
end

for _, side in {-1,1} do
	local z = bridgeZ+side*5.45
	for _, x in {left,right} do
		part(bridge,"Piling",0x7d4643,x,0,z,2.7,13,2.7)
		part(bridge,"Cap",0xd59a77,x,6.6,z,3.35,0.72,3.35)
		for _, y in {0,4.9} do
			part(bridge,"Iron",0x363452,x,y,z,3.1,1.1,3.1)
		end
	end
	local function sag(t: number): number
		return 2.8+3*(2*t-1)^2
	end
	for i = 1,10 do
		local step = (right-left)/10
		local a,b = sag((i-1)/10), sag(i/10)
		local x = left+(i-0.5)*step
		part(bridge,"Rope",0xf1a56f,x,(a+b)/2,z,math.sqrt(step^2+(b-a)^2)+0.1,0.6,0.6,0,math.atan2(b-a,step))
		if i%2==0 and i<10 then
			part(bridge,"Cord",0xb87853,x+step/2,b/2,z,0.32,b,0.32)
		end
	end
end

-- Вход находится за первой клеткой. Проём и светильники видны с юга.
local sx,sz = map.toWorld(map.path[1].x,map.path[1].y)
sx,sz = sx-18,sz-5
part(mine,"Ramp",0xb44a85,sx+11,-0.6,sz+5,9,1.9,8)
part(mine,"Tunnel",0x130e2b,sx,8,sz-2,20,20,5)
part(mine,"Shadow",0x401453,sx,4,sz+0.65,13,7,0.6)
part(mine,"Threshold",0xcd479c,sx+3,0,sz+4,15,0.49,9)
for _, s in {-1,1} do
	local x = sx+s*9.5
	part(mine,"Upright",0xa55d49,x,9,sz,3.5,18,5)
	part(mine,"Brace",0xdd8c61,x-s*2.7,14,sz+1,2.2,9,2.5,0,-s*quarter)
	for _, y in {3,15} do
		part(mine,"Clamp",0x504460,x,y,sz,4.1,2.2,5.6)
		part(mine,"Rivet",0xa0adbc,x,y,sz+3,1,1,0.6)
	end
	part(mine,"Torch",0x883b76,x,8,sz+4,3.1,1.6,3)
	crystal(x,8.75,sz+4,5,true)
end
part(mine,"Lintel",0xbd7451,sx,18,sz,26,3.6,6)
part(mine,"Beam",0xe6a16c,sx,20,sz,27,0.8,6.6)
part(mine,"Medallion",0x382646,sx,18,sz+3.2,4.2,4.2,1,0,quarter)
part(mine,"Rune",0xff6dc9,sx,18,sz+4,2.7,2.7,0.7,0,quarter,neon)

local finish = map.path[#map.path]
local ex,ez = map.toWorld(finish.x,finish.y)
part(gate,"Seal",0x79fdfd,ex,0.44,ez,7.85,0.12,7.85,0,0,neon)
local gx,gz = ex+17,ez-6
part(gate,"Ramp",0x31c8e3,gx-7,-0.6,gz+6,13,1.9,8)
part(gate,"Door",0x123561,gx,10,gz-2,22,23,6)
for i = -3,3 do
	part(gate,"Portal",pick({0x77ffff,0x33faff,0x02cee2,0x039abb},math.abs(i)),gx+2*i,7,gz+1,1.95,14-math.abs(i),1,0,0,neon)
end
for _, s in {-1,1} do
	local x = gx+9*s
	part(gate,"Tower",0x373c78,x,10,gz,5.5,20,6)
	part(gate,"Inlay",0x06dbe2,x,9,gz+3,1.3,10,0.6,0,0,neon)
	for _, y in {2,16,19} do
		part(gate,"Trim",0x5367a1,x,y,gz,6.45,2,7)
	end
	crystal(x,20,gz,6,false)
	part(gate,"Gable",0x49558f,gx+s*5.5,18,gz+2,5,16,5,0,s*quarter)
	part(gate,"Arch",0x293065,gx+s*4.5,14,gz+1,2,12,4,0,s*quarter)
end
for i, color in {0x263068,0x4e68a5,0x101946,0x05dfed,0x91ffff} do
	local w = 14-i*2.25
	part(gate,"Keystone",color,gx,19,gz+4+0.65*i,w,w,1.4,0,quarter,if i>=4 then neon else nil)
end

local models = {}
for _, name in order do
	table.insert(models, format('{"ClassName":"Model","Name":"%s","Children":[\n%s\n]}', name, table.concat(groups[name], ",\n")))
end
print('{"ClassName":"Model","Children":[\n' .. table.concat(models, ",\n") .. '\n]}')
