"""python pack.py <in.glb> <out.glb> [bits]: the model in about a quarter of
the bytes, read by src/glb-read.ts.

The site sends .glb files as they are, so the file is compressed here. Before
that, like is laid with like: every x, then every y, each number as the step
from the one before, in low and high bytes. Then:

- places are whole numbers of `bits` bits (12; a model may say `BITS = 16`),
  and a place that several corners share is stored once;
- texture places that follow from the corner's own place (a flat sheet laid
  through the piece) are stored as the sheet, not a corner at a time.

A glTF viewer cannot open the file: look at the .blend, or the .glb in out/."""
import gzip
import json
import struct
import sys

import numpy as np

path, out = sys.argv[1:3]
bits = int(sys.argv[3]) if len(sys.argv) > 3 else 12
# What is held close keeps finer slopes and colours too.
slope = 127 if bits > 13 else 31
raw = open(path, "rb").read()
n = struct.unpack_from("<I", raw, 12)[0]
doc = json.loads(raw[20 : 20 + n])
data = raw[20 + n + 8 :]
kinds = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
plain = ("POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0")


def read(i, real=True):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    k, w = np.dtype(kinds[a["componentType"]]), width[a["type"]]
    r = np.frombuffer(data, k, a["count"] * w, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, w)
    return r / np.iinfo(k).max if real and a.get("normalized") else r


body = bytearray()


def lay(numbers):
    """One row of whole numbers from 0 to 65535: all low bytes, then all high ones."""
    a = np.asarray(numbers, np.int64)
    assert a.min(initial=0) >= 0 and a.max(initial=0) < 65536
    body.extend((a & 255).astype(np.uint8).tobytes() + (a >> 8).astype(np.uint8).tobytes())


def steps(column):
    """Each number as the way from the last one; near ones are small whichever way they go."""
    d = (np.diff(np.asarray(column, np.int64), prepend=0) + 32768) % 65536 - 32768
    lay(np.where(d < 0, -2 * d - 1, 2 * d))


def back(numbers):
    """How far back from the next new one: 0 is new."""
    seen, r = 0, []
    for i in numbers.tolist():
        r.append(seen - i)
        seen += i == seen
    lay(r)


def in_order(asked, count):
    """Numbers things in the order they are first asked for: new number by old, -1 if never."""
    order = np.full(count, -1)
    old, i = np.unique(asked, return_index=True)
    order[old[np.argsort(i)]] = np.arange(len(old))
    return order


def sheets(xyz, normal, uv, near):
    """Flat sheets that many corners take their texture from: [(3x2 slopes, start)...] and which each corner is on (0 none)."""
    rng = np.random.default_rng(1)
    on, found = np.zeros(len(xyz), np.int64), []
    side = np.abs(normal).argmax(1)
    points = np.c_[xyz, np.ones(len(xyz))]
    for among in (np.ones(len(xyz), bool), side == 0, side == 1, side == 2):
        for _ in range(4):
            free = np.flatnonzero(among & (on == 0))
            if len(free) < 60:
                break
            best = None
            for _ in range(400):
                # Four corners settle a sheet; try until four from the same one come up.
                pick = free[rng.integers(0, len(free), 4)]
                m = np.linalg.lstsq(points[pick], uv[pick], rcond=None)[0]
                fits = np.abs(points[free] @ m - uv[free]).max(1) < near
                if best is None or fits.sum() > best.sum():
                    best = fits
            if best.sum() < max(60, len(free) * 0.08):
                break
            m = np.linalg.lstsq(points[free[best]], uv[free[best]], rcond=None)[0]
            fits = np.abs(points[free] @ m - uv[free]).max(1) < near
            found.append([round(float(v), 7) for v in m.reshape(-1)])
            on[free[fits]] = len(found)
    return found, on


total, triangles, parts = 0, 0, []
for node in doc["nodes"]:
    if "mesh" not in node:
        continue
    mesh = doc["meshes"][node["mesh"]]
    points = [read(p["attributes"]["POSITION"]).astype(np.float64) for p in mesh["primitives"]]
    lo = np.min([p.min(0) for p in points], 0)
    most = 2**bits - 1
    unit = float((np.max([p.max(0) for p in points], 0) - lo).max()) / most or 1.0
    for p, xyz in zip(mesh["primitives"], points):
        at = p["attributes"]
        place = np.rint((xyz - lo) / unit).astype(np.int64)
        # A skin that the game bends works out its own slopes and texture places: nothing to keep.
        normal = np.rint(read(at["NORMAL"]) * slope).astype(np.int64) if "NORMAL" in at else np.zeros_like(place)
        uv = read(at["TEXCOORD_0"]).astype(np.float64) if "TEXCOORD_0" in at else np.zeros((len(xyz), 2))
        uv = uv - np.floor(uv.min(0))
        # A quarter of a pixel in a sheet of many surfaces; coarser on one that repeats.
        fine = 4095 if uv.max() <= 1 else 1024
        found, on = sheets(place * unit + lo, normal, uv, 1.5 / fine)
        spot = np.where(on[:, None] > 0, 0, np.rint(uv * fine).astype(np.int64))
        # Grey paint stays as it is. Colours are stored as the eye sees steps, or the dark ones run together.
        paint = np.clip(read(at["COLOR_0"]).astype(np.float64), 0, 1)
        grey = bool(np.abs(paint[:, :3] - paint[:, :1]).max() < 0.004)
        paint[:, :3] = paint[:, :3] if grey else paint[:, :3] ** (1 / 2.2)
        tones = 255 if grey or bits > 13 else 63
        paint = np.rint(paint * tones).astype(np.int64)
        clear = paint.shape[1] > 3 and paint[:, 3].min() < tones
        shade = paint[:, : 1 if grey else 3]
        if not grey:
            shade = np.c_[shade[:, 1], shade[:, 0] - shade[:, 1], shade[:, 2] - shade[:, 1]]
        if clear:
            shade = np.c_[shade, paint[:, 3]]
        # What else a corner carries, in bytes: bones and their weights, shades for other poses.
        more = {}
        for k in sorted(k for k in at if k not in plain):
            v = read(at[k])
            whole = np.issubdtype(v.dtype, np.integer)
            more[k] = (v if whole else np.rint(np.clip(v, 0, 1) * 255)).astype(np.int64)
            assert more[k].min() >= 0 and more[k].max() < 256, k
        # The same corner twice is one.
        rows = np.concatenate([place, normal, on[:, None], spot, shade, *more.values()], 1)
        _, first, same = np.unique(rows, axis=0, return_index=True, return_inverse=True)
        index = same.reshape(-1)[read(p["indices"]).astype(np.int64).reshape(-1)]
        order = in_order(index, len(first))
        index = order[index]
        rows = rows[first[np.argsort(np.where(order < 0, len(order), order))][: order.max() + 1]]
        place, normal, on, spot, shade = (rows[:, a:b] for a, b in ((0, 3), (3, 6), (6, 7), (7, 9), (9, 9 + shade.shape[1])))
        assert len(rows) < 65536, "too many corners in one piece"
        spots, which = np.unique(place, axis=0, return_inverse=True)
        turn = in_order(which.reshape(-1), len(spots))
        steps(index)
        back(turn[which.reshape(-1)])
        for column in spots[np.argsort(turn)].T:
            steps(column)
        for column in normal.T:
            steps(column)
        lay(on[:, 0])
        for column in spot[on[:, 0] == 0].T:
            steps(column)
        for column in shade.T:
            steps(column)
        for k, v in more.items():
            for column in np.split(rows, np.cumsum([9 + shade.shape[1], *(m.shape[1] for m in more.values())]), 1)[1 + list(more).index(k)].T:
                steps(column)
        parts.append({
            "group": node["name"],
            "material": doc["materials"][p["material"]]["name"],
            "corners": len(rows),
            "places": len(spots),
            "indices": len(index),
            "from": [round(float(v), 6) for v in lo],
            "unit": unit,
            "slope": slope,
            "fine": fine,
            "tones": tones,
            "sheets": found,
            **({"grey": True} if grey else {}),
            **({"clear": True} if clear else {}),
            **({"more": {k: v.shape[1] for k, v in more.items()}} if more else {}),
            **({"extras": e} if (e := {**mesh.get("extras", {}), **node.get("extras", {})}) else {}),
        })
        total += len(rows)
        triangles += len(index) // 3
inside = json.dumps(parts, separators=(",", ":")).encode()
packed = gzip.compress(struct.pack("<I", len(inside)) + inside + bytes(body), 9, mtime=0)
# Its own length, since browsers refuse to unzip with anything after the end.
head = json.dumps({"asset": {"version": "2.0", "generator": "art/pack.py", **({"copyright": c} if (c := doc["asset"].get("copyright")) else {})}, "extensionsUsed": ["BM_packed"], "extensionsRequired": ["BM_packed"], "extensions": {"BM_packed": {"bytes": len(packed)}}}, separators=(",", ":")).encode()
head += b" " * (-len(head) % 4)
packed += b"\0" * (-len(packed) % 4)
with open(out, "wb") as f:
    f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(packed)))
    f.write(struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(packed), b"BIN\0") + packed)
print(f"{triangles} triangles, {total} corners, {(28 + len(head) + len(packed)) / 1024:.0f} KB, sheets {[len(p['sheets']) for p in parts]}")
