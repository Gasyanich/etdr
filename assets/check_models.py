"""Проверка локальных шаблонов после сериализации Rojo и пробного исходника Meshy."""
import json
import math
from pathlib import Path
import struct
import subprocess
import xml.etree.ElementTree as ET


ASSETS = Path(__file__).resolve().parent
OUT = ASSETS.parent / "build/qa/02"
TOWERS = {"Spring": "Water", "Geyser": "Water", "Catapult": "Ice", "Obelisk": "Fire",
          "Brazier": "Fire", "Air": "Air", "Lightning": "Lightning"}
KINDS = set(TOWERS) | {"Goblin", "Rider", "Ogre", "Troll"}


def check_spring():
    data = (ASSETS / "Meshy/Spring.glb").read_bytes()
    magic, version, length, size, kind = struct.unpack_from("<4sIII4s", data)
    assert (magic, version, length, kind) == (b"glTF", 2, len(data), b"JSON")
    doc = json.loads(data[20:20 + size])
    payload, kind = struct.unpack_from("<I4s", data, 20 + size)
    assert kind == b"BIN\x00" and len(data) == 28 + size + payload
    assert len(doc["buffers"]) == 1 and "uri" not in doc["buffers"][0]
    primitive, = doc["meshes"][0]["primitives"]

    def read(index, fmt, component):
        accessor = doc["accessors"][index]
        view = doc["bufferViews"][accessor["bufferView"]]
        assert accessor["componentType"] == component and view["buffer"] == 0
        start = 28 + size + view["byteOffset"]
        end = start + view["byteLength"]
        assert end <= len(data) and view["byteLength"] == accessor["count"] * struct.calcsize(fmt)
        return list(struct.iter_unpack(fmt, data[start:end]))

    points = read(primitive["attributes"]["POSITION"], "<fff", 5126)
    faces = read(primitive["indices"], "<H", 5123)
    assert primitive.get("mode", 4) == 4 and len(faces) == 2430 * 3 and max(faces)[0] < len(points)
    assert all(math.isfinite(v) for point in points for v in point)
    # Поворот узла на 90° вокруг X переводит локальную −Z в мировую +Y.
    assert all(abs(a - b) < 1e-5 for a, b in zip(doc["nodes"][0]["rotation"], [.707107, 0, 0, .707107]))
    assert abs(max(-z for _, _, z in points) - 3) < 1e-5 and abs(min(-z for _, _, z in points)) < 1e-5
    print("Spring.glb", len(faces) // 3, "треугольников")


def check_tower(name, parts, primary):
    root, mesh, *trim = parts
    assert root.get("class") == "Part" and primary == root.get("referent")
    assert root.findtext("Properties/string[@name='Name']") == "Root"
    assert root.findtext("Properties/float[@name='Transparency']") == "1"
    assert mesh.get("class") == "MeshPart"
    for part in parts:
        assert not part.findall("Item")
        assert part.findtext("Properties/bool[@name='Anchored']") == "true"
        for key in ("CanCollide", "CanTouch", "CanQuery"):
            assert part.findtext(f"Properties/bool[@name='{key}']") == "false"
    assert bool(trim) == (name in {"Geyser", "Obelisk"})
    for part in trim:
        assert part.get("class") == "Part"
        frame = [float(node.text) for node in part.find("Properties/CoordinateFrame")]
        size = [float(node.text) for node in part.find("Properties/Vector3")]
        for axis in (0, 2):
            radius = sum(abs(frame[3+3*axis+i]) * size[i]/2 for i in range(3))
            assert abs(frame[axis]) + radius <= 3.9
    for key in ("MeshContent", "TextureContent"):
        uri = mesh.findtext(f"Properties/Content[@name='{key}']/uri")
        assert uri.startswith("rbxassetid://") and uri[13:].isdigit(), name
    size = [float(node.text) for node in mesh.find("Properties/Vector3[@name='size']")]
    assert max(size[0], size[2]) < 7.8 and 7.5 <= size[1] <= 12, name
    for part, y in ((root, 0), (mesh, size[1] / 2)):
        frame = [float(node.text) for node in part.find("Properties/CoordinateFrame")]
        front = 1 if part is root else -1
        assert math.dist(frame, [0, y, 0, front, 0, 0, 0, 1, 0, 0, 0, front]) < 1e-4
    data = (ASSETS / "Depths" / (TOWERS[name] + ".glb")).read_bytes()
    length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20+length])
    mesh_data, = doc["meshes"]
    primitive, = mesh_data["primitives"]
    pos = doc["accessors"][primitive["attributes"]["POSITION"]]
    assert abs(pos["min"][1]) < 1e-5
    scale = {"Brazier": .81, "Spring": .89}.get(name, 1)
    extent = [(b-a)*scale/0.28 for a, b in zip(pos["min"], pos["max"])]
    assert math.dist(extent, size) < 0.001
    # Без InitialSize в rbxlx Studio видит MeshSize = 0, модель не помещается в карточке.
    initial = mesh.find("Properties/Vector3[@name='InitialSize']")
    assert initial is not None, name
    native = [float(node.text) * scale / 0.28 for node in initial]
    assert math.dist(native, size) < 0.001, name
    triangles = doc["accessors"][primitive["indices"]]["count"] // 3
    assert 0 < triangles <= 20000 and doc["images"][0]["mimeType"] == "image/png"
    print(name, triangles, "треугольников, высота", size[1])


def check_model(model):
    name = model.findtext('Properties/string[@name="Name"]')
    primary = model.findtext('Properties/Ref[@name="PrimaryPart"]')
    bottom, top = math.inf, 0
    parts = model.findall("Item")
    if name in TOWERS:
        check_tower(name, parts, primary)
        return name
    assert 5 < len(parts) <= 36, name
    for part in parts:
        assert part.get("class") == "Part" and not part.findall("Item")
        props = part.find("Properties")
        label = props.findtext('string[@name="Name"]')
        assert props.findtext('bool[@name="Anchored"]') == "true"
        for option in ("CanCollide", "CanTouch", "CanQuery", "CastShadow"):
            assert props.findtext(f'bool[@name="{option}"]') == "false", (name, label, option)
        assert props.findtext('token[@name="Material"]') in ("272", "288")
        frame = [float(node.text) for node in props.find("CoordinateFrame")]
        size = [float(node.text) for node in props.find("Vector3")]
        assert len(size) == 3 and all(.05 <= v <= 8 for v in size)
        if label == "Root":
            assert primary == part.get("referent") and props.findtext("float[@name='Transparency']") == "1"
            assert frame == [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]
            continue
        assert part.get("referent") != primary
        shape = props.findtext('token[@name="shape"]')
        assert shape in ("0", "1", "2")
        # Проекции полуосей шара, бруска и цилиндра на оси клетки.
        for axis in range(3):
            row = frame[3 + 3 * axis:6 + 3 * axis]
            assert abs(math.hypot(*row) - 1) < 1e-5
            x, y, z = [abs(c) * s / 2 for c, s in zip(row, size)]
            radius = {"0": math.hypot(x, y, z), "1": x + y + z, "2": x + math.hypot(y, z)}[shape]
            if axis == 1:
                bottom = min(bottom, frame[axis] - radius)
                top = max(top, frame[axis] + radius)
            else:
                assert abs(frame[axis]) + radius <= 3.9, (name, label)
    assert any(part.get("referent") == primary for part in parts)
    assert abs(bottom) < .001 and 3 < top < 8, (name, bottom, top)
    print(name, len(parts), "деталей, высота", round(top, 2))
    return name


if __name__ == "__main__":
    check_spring()
    OUT.mkdir(exist_ok=True, parents=True)
    project = OUT / "models.project.json"
    target = OUT / "models.rbxlx"
    tree = {"$className": "DataModel", "ReplicatedStorage": {"Models": {"$path": "../../../assets/Models"}}}
    project.write_text(json.dumps({"name": "Templates", "tree": tree}))
    subprocess.run(["rojo", "build", str(project), "-o", str(target)], check=True)
    models = ET.parse(target).findall('./Item[@class="ReplicatedStorage"]/Item[@class="Folder"]/Item')
    assert all(m.get("class") == "Model" for m in models)
    assert len(models) == len(KINDS) and {check_model(m) for m in models} == KINDS
