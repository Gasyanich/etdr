"""Проверка содержимого rbxlx после сборки Rojo. Не запускает Studio."""
import re
import sys
from pathlib import Path
import xml.etree.ElementTree as ET

root = ET.parse(sys.argv[1] if len(sys.argv) > 1 else "build/etdr.rbxlx").getroot()


def item(path, expected_class):
    node = root
    for name in path.split("/"):
        matches = [child for child in node.findall("Item")
                   if child.findtext("Properties/string[@name='Name']") == name]
        assert len(matches) == 1, (path, name, len(matches))
        node = matches[0]
    assert node.get("class") == expected_class, path
    return node


players = item("Players", "Players")
assert players.findtext("Properties/bool[@name='CharacterAutoLoads']") == "false"
expected_scripts = set()
for path, kind in [
    ("ServerScriptService/Server/Main", "Script"),
    ("StarterPlayer/StarterPlayerScripts/Client/Main", "LocalScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/Hud", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/MapCamera", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/Preview", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/World", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/WorldArt", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/Markers", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/RoadArt", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/CombatArt", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/Particles", "ModuleScript"),
    ("StarterPlayer/StarterPlayerScripts/Client/Audio", "ModuleScript"),
    ("ReplicatedStorage/Shared/Playback", "ModuleScript"),
    ("ReplicatedStorage/Shared/Palette", "ModuleScript"),
    ("ReplicatedStorage/Shared/Controls", "ModuleScript"),
    ("ReplicatedStorage/Shared/Gestures", "ModuleScript"),
    ("ReplicatedStorage/Shared/Contracts", "ModuleScript"),
    ("ReplicatedStorage/Shared/Clock", "ModuleScript"),
    ("ReplicatedStorage/Shared/CrystalDepths", "ModuleScript"),
    ("ReplicatedStorage/Shared/WaveConfig", "ModuleScript"),
    ("ReplicatedStorage/Shared/Waves", "ModuleScript"),
    ("ReplicatedStorage/Shared/Range", "ModuleScript"),
    ("ReplicatedStorage/Shared/TowerConfig", "ModuleScript"),
    ("ReplicatedStorage/Shared/EconomyConfig", "ModuleScript"),
    ("ReplicatedStorage/Shared/Economy", "ModuleScript"),
    ("ReplicatedStorage/Shared/ReactionConfig", "ModuleScript"),
    ("ReplicatedStorage/Shared/Road", "ModuleScript"),
    ("ReplicatedStorage/Shared/Status", "ModuleScript"),
    ("ReplicatedStorage/Shared/Combat", "ModuleScript"),
    ("ReplicatedStorage/Shared/Match", "ModuleScript"),
]:
    script = item(path, kind)
    expected_scripts.add(script)
    assert script.findtext("Properties/string[@name='Source']", "").startswith("--!strict"), path
    assert script.findtext("Properties/bool[@name='Disabled']") != "true", path

# В том числе внутри импортированных моделей. Имена тестов могут быть любыми.
for node in root.iter("Item"):
    if node.get("class") in {"Script", "LocalScript", "ModuleScript"}:
        assert node in expected_scripts, ("Unexpected script", node.findtext("Properties/string[@name='Name']"))

models = item("ReplicatedStorage/Models", "Folder")
assert not any(n.text == "Crystal" for n in models.findall("Item/Properties/string[@name='Name']"))
for kind in ["Spring", "Geyser", "Catapult", "Obelisk", "Brazier", "Lightning", "Air", "Goblin", "Rider", "Ogre", "Troll"]:
    model = item(f"ReplicatedStorage/Models/{kind}", "Model")
    pivot = item(f"ReplicatedStorage/Models/{kind}/Root", "Part")
    assert model.findtext("Properties/Ref[@name='PrimaryPart']") == pivot.get("referent"), kind
    if kind in {"Spring", "Geyser", "Catapult", "Obelisk", "Brazier", "Lightning", "Air"}:
        sculpture = item(f"ReplicatedStorage/Models/{kind}/Sculpture", "MeshPart")
        for axis in "XYZ":
            initial = sculpture.findtext(f"Properties/Vector3[@name='InitialSize']/{axis}", "0")
            assert float(initial) > 0, (kind, "InitialSize", axis)

depths = item("Workspace/Maps/CrystalDepths", "Model")
item("ServerStorage/Maps/ReactionLab", "Model")
assert not any(n.text == "ReactionLab" for n in item("Workspace", "Workspace").findall(".//string[@name='Name']"))
for name in ["Fungi", "Rocks", "Road", "Entrance", "Gate", "Bridge", "Rift", "Crystals", "Plateaus"]:
    group = item(f"Workspace/Maps/CrystalDepths/{name}", "Model")
    assert group.find("Item[@class='Part']") is not None, name
for part in depths.findall(".//Item[@class='Part']"):
    for prop in ["Anchored", "CanCollide", "CanQuery", "CanTouch"]:
        expected = "true" if prop == "Anchored" else "false"
        assert part.findtext(f"Properties/bool[@name='{prop}']") == expected, prop


def centers(group, name):
    parts = item(f"Workspace/Maps/CrystalDepths/{group}", "Model")
    return {(float(p.findtext("Properties/CoordinateFrame/X")), float(p.findtext("Properties/CoordinateFrame/Z")))
            for p in parts.findall("Item") if p.findtext("Properties/string[@name='Name']") == name}


assert centers("Bridge", "Bearer") == {(x, 40) for x in (-16, -8, 0, 8, 16)}
assert centers("Gate", "Seal") == {(160, 16)}
# В том числе огни под настилом и растительность у кромки. Сравниваем
# проекцию повёрнутых деталей с проходом и полным пятном основания башни.
source = Path(__file__).resolve().parents[1] / "src/shared/CrystalDepths.luau"
rows = re.findall(r'^\s*"([.#SB^~=]+)",', source.read_text(), re.MULTILINE)
assert len(rows) == 23 and all(len(row) == 41 for row in rows)
cells = [(8*(i-20), 8*(j-11)) for j, row in enumerate(rows)
         for i, tile in enumerate(row) if tile in ".S=#B"]
assert len(centers("Road", "Paver")) == 106
for name in ["Fungi", "Rocks", "Rift", "Crystals", "Entrance", "Gate", "Timber"]:
    for part in item(f"Workspace/Maps/CrystalDepths/{name}", "Model").findall("Item"):
        frame = [float(v.text) for v in part.find("Properties/CoordinateFrame")]
        size = [float(v.text) for v in part.find("Properties/Vector3[@name='size']")]
        x, y, z = frame[:3]
        w, h, d = (sum(abs(c)*extent/2 for c, extent in zip(frame[i:i+3], size)) for i in [3, 6, 9])
        if y+h >= .55:
            assert not any(abs(cx-x) < w+3.85 and abs(cz-z) < d+3.85 for cx, cz in cells), (name, x, y, z)

print("rbxlx OK")
