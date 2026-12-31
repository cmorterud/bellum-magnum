"""python pack.py <in.glb> <out.glb>: the same model in about a third of the
bytes: whole numbers in place of decimals (KHR_mesh_quantization), one buffer."""
import json
import struct
import sys

import numpy as np

path, out = sys.argv[1:3]
raw = open(path, "rb").read()
n = struct.unpack_from("<I", raw, 12)[0]
doc = json.loads(raw[20 : 20 + n])
data = raw[20 + n + 8 :]
kinds = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    k, w = np.dtype(kinds[a["componentType"]]), width[a["type"]]
    r = np.frombuffer(data, k, a["count"] * w, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, w)
    return r / np.iinfo(k).max if a.get("normalized") else r


buffer, views, accessors = bytearray(), [], []


def write(array, component, kind, target, count, normalized=False, **more):
    while len(buffer) % 4:
        buffer.append(0)
    b = array.tobytes()
    stride = {"byteStride": len(b) // count} if target == 34962 else {}
    views.append({"buffer": 0, "byteOffset": len(buffer), "byteLength": len(b), "target": target, **stride})
    buffer.extend(b)
    accessors.append({"bufferView": len(views) - 1, "componentType": component, "count": count, "type": kind, **({"normalized": True} if normalized else {}), **more})
    return len(accessors) - 1


def pad(a, w=4):
    return np.concatenate([a, np.zeros((len(a), w - a.shape[1]), a.dtype)], 1) if a.shape[1] < w else a


total = 0
for node in doc["nodes"]:
    if "mesh" not in node:
        continue
    prims = doc["meshes"][node["mesh"]]["primitives"]
    points = [read(p["attributes"]["POSITION"]).astype(np.float64) for p in prims]
    lo = np.min([p.min(0) for p in points], 0)
    hi = np.max([p.max(0) for p in points], 0)
    mid, half = (lo + hi) / 2, float((hi - lo).max() / 2)
    node["translation"] = [round(float(v), 6) for v in mid]
    node["scale"] = [round(half, 6)] * 3
    for p, xyz in zip(prims, points):
        at = p["attributes"]
        q = np.rint((xyz - mid) / half * 32767).astype(np.int16)
        normal = np.rint(read(at["NORMAL"]) * 127).astype(np.int8)
        uv = read(at["TEXCOORD_0"])
        uv = uv - np.floor(uv.min(0))
        reach = float(np.ceil(uv.max()))
        # Grey paint stays as it is. Colours are stored as the eye sees steps, or the dark ones run together.
        shade = read(at["COLOR_0"])[:, :3]
        grey = bool(np.abs(shade - shade[:, :1]).max() < 0.004)
        shade = np.rint((shade if grey else np.clip(shade, 0, 1) ** (1 / 2.2)) * 255).astype(np.uint8)
        index = read(p["indices"]).astype(np.uint16).reshape(-1)
        # The same vertex twice is one.
        rows = np.concatenate([q, normal.astype(np.int16), np.rint(uv / reach * 65535).astype(np.uint16).view(np.int16), shade.astype(np.int16)], 1)
        _, first, back = np.unique(rows, axis=0, return_index=True, return_inverse=True)
        # In the order the triangles first ask for them.
        index = back.reshape(-1)[index]
        order = np.full(len(first), -1)
        seen, i = np.unique(index, return_index=True)
        for new, old in enumerate(seen[np.argsort(i)]):
            order[old] = new
        keep = first[np.argsort(np.where(order < 0, 1 << 30, order))][: len(seen)]
        index = order[index].astype(np.uint16)
        c = len(keep)
        total += c
        p["attributes"] = {
            "POSITION": write(pad(q[keep]), 5122, "VEC3", 34962, c, True, min=q[keep].min(0).tolist(), max=q[keep].max(0).tolist()),
            "NORMAL": write(pad(normal[keep]), 5120, "VEC3", 34962, c, True),
            "TEXCOORD_0": write(np.rint(uv[keep] / reach * 65535).astype(np.uint16), 5123, "VEC2", 34962, c, True),
            "COLOR_0": write(np.concatenate([shade[keep], np.full((c, 1), 255, np.uint8)], 1), 5121, "VEC4", 34962, c, True),
        }
        p["indices"] = write(index, 5123, "SCALAR", 34963, len(index))
        p["extras"] = {"uv": reach, **({} if grey else {"gamma": 2.2})}
doc = {
    "asset": {"version": "2.0", "generator": "Blender, packed for Bellum Magnum"},
    "extensionsUsed": ["KHR_mesh_quantization"],
    "extensionsRequired": ["KHR_mesh_quantization"],
    "scene": 0,
    "scenes": doc["scenes"],
    "nodes": [{k: v for k, v in x.items() if k in ("name", "mesh", "translation", "scale", "children")} for x in doc["nodes"]],
    "meshes": [{"name": m["name"], "primitives": m["primitives"]} for m in doc["meshes"]],
    "materials": [{"name": m["name"], "pbrMetallicRoughness": m.get("pbrMetallicRoughness", {})} for m in doc["materials"]],
    "accessors": accessors,
    "bufferViews": views,
    "buffers": [{"byteLength": len(buffer)}],
}
head = json.dumps(doc, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
buffer += b"\0" * (-len(buffer) % 4)
with open(out, "wb") as f:
    f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(buffer)))
    f.write(struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(buffer), b"BIN\0") + buffer)
print(total, "vertices once packed")
