"""Проверка содержимого rbxlx после сборки Rojo. Не запускает Studio."""
import sys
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
for path, kind in [
    ("ServerScriptService/Server/Main", "Script"),
    ("StarterPlayer/StarterPlayerScripts/Client/Main", "LocalScript"),
    ("ReplicatedStorage/Shared/Contracts", "ModuleScript"),
    ("ReplicatedStorage/Shared/Clock", "ModuleScript"),
]:
    script = item(path, kind)
    assert script.findtext("Properties/string[@name='Source']", "").startswith("--!strict"), path
    assert script.findtext("Properties/bool[@name='Disabled']") != "true", path
assert not any(n.text in {"tests", "Tests", "foundation"} for n in root.findall(".//string[@name='Name']"))
print("rbxlx OK")
