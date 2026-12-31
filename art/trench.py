"""What holds a trench up, and what is walked on in it: boards, stakes, iron
sheets, woven hurdles, poured slabs, and duckboards; each whole and broken.
src/trench-walls.ts puts them against the earth.

What stands against the wall lies along x with its foot at y 0, its back at z 0
and its face to +z, and has no back. What lies loose is whole, about its middle.
Every piece is a metre long or high unless it says so."""
import math
import random

import bpy
from mathutils import Vector, noise

from sandbags import along_grain, grid

BOARD = (0.2, 0.035)  # a board's height and thickness


def rough(x, y, seed, size=1.0):
    """Smooth unevenness between -1 and 1."""
    return noise.noise(Vector((x * size + seed * 7.31, y * size - seed * 3.17, seed * 1.93)))


def plank(name, seed):
    """A board nailed to the stakes: its face and its upper edge."""
    high, thick = BOARD
    along = (-0.5, -0.2 + 0.06 * rough(1, 0, seed), 0.2 + 0.06 * rough(2, 0, seed), 0.5)
    rows, uv = [], []
    for k, (z, y) in enumerate(((0.002, thick - 0.004), (high - 0.016, thick), (high, thick - 0.012), (high, 0.0))):
        edge = 0.012 * (1 if k else -1)
        rows.append(
            [
                Vector((x + (0.012 * rough(k, x, seed + 40) if abs(x) == 0.5 else 0), -y - 0.012 * rough(x, 0, seed + 9, 1.6) * (y > 0), z + edge * rough(x, k > 0, seed + 20, 2.3)))
                for x in along
            ]
        )
        uv.append([(x + 0.5, (z + (0.02 if k == 3 else 0)) * 1.0) for x in along])
    return grid(name, rows, uv, ((0, 3), (0, 3)))


def board(name, seed, split=False):
    """A loose board, all round; `split`: one end torn off into splinters."""
    high, thick = BOARD
    r = random.Random(seed)
    along = [-0.5, -0.16, 0.18, 0.36, 0.5] if split else [-0.5, -0.17, 0.17, 0.5]
    ring = [(-high / 2, thick / 2), (high / 2, thick / 2), (high / 2, -thick / 2), (-high / 2, -thick / 2)]
    tear = [0.0, -0.3, -0.24, 0.05]
    rows, uv = [], []
    for k in range(5):
        z, y = ring[k % 4]
        row, marks = [], []
        for i, x in enumerate(along):
            end = x + (tear[k % 4] * (1 if i == len(along) - 1 else 0.45 if i == len(along) - 2 else 0) if split else 0)
            row.append(Vector((end, -y - 0.014 * rough(x, 0, seed, 1.5), z + 0.007 * rough(x, z * 20, seed + 5, 2))))
            marks.append((x + 0.5, (z + high / 2) + (0.04 if k in (2, 3) else 0)))
        rows.append(row)
        uv.append(marks)
    parts = [grid(name, rows, uv, ((0, 1, 2, 3, 4), (0, len(along) - 1)))]
    for end, way in ((0, 1), (len(along) - 1, -1)):
        four = [rows[k][end].copy() for k in range(4)]
        cap = [[four[1], four[2]], [four[0], four[3]]] if way > 0 else [[four[2], four[1]], [four[3], four[0]]]
        parts.append(grid(name + "_end", cap, [[(0.02, 0.1), (0.05, 0.1)], [(0.02, 0.3), (0.05, 0.3)]], ((0, 1), (0, 1))))
    return parts


def stake(name, seed, tall=2.0, thick=0.048, sides=4, whole=False, torn=False):
    """A round post driven in at the foot, its head beaten flat, or snapped off."""
    turn = math.radians(105 if not whole else 180)
    ups = (0.0, 0.42, 0.78, 0.985) if tall > 1 else (0.0, 0.5, 0.97)
    if whole:
        sides = 6
    rows, uv = [], []
    for k, u in enumerate((*ups, 1.0)):
        at = Vector((0.016 * rough(u, 0, seed, 2.4), 0.014 * rough(u, 5, seed, 2.4), 0))
        wide = thick * (1.0 - 0.12 * u + 0.1 * rough(u, 9, seed, 3)) * (0.72 if u == 1.0 else 1.06 if k == len(ups) - 1 else 1)
        row, marks = [], []
        for i in range(sides + 1):
            a = -turn + 2 * turn * i / sides
            jag = (0.09 * rough(i * 1.7, 3, seed, 3) - 0.05) if torn and u > 0.9 else 0
            row.append(at + Vector((math.sin(a) * wide, -math.cos(a) * wide - (0 if whole else 0.035), u * tall + jag)))
            marks.append((u * tall * 0.5, 0.05 + 0.2 * i / sides))
        if whole:
            row[-1] = row[0].copy()
        rows.append(row)
        uv.append(marks)
    top = sum(rows[-1], Vector()) / (sides + 1) + Vector((0, 0, -0.02 if torn else 0.008))
    rows.append([top.copy() for _ in range(sides + 1)])
    uv.append([(0.02, 0.1)] * (sides + 1))
    n = len(rows)
    return grid(name, rows, uv, ((0, n - 1), (0, 2, 4) if not whole else (0, 2, 4, 6)))


def both(name, rows, uv, far=None):
    """A thin sheet that is seen from either side."""
    back = [[p.copy() for p in reversed(row)] for row in rows]
    w = len(rows[0]) - 1
    flip = (far[0], tuple(sorted(w - c for c in far[1]))) if far else None
    return [grid(name, rows, uv, far), grid(name + "_back", back, [list(reversed(m)) for m in uv], flip)]


RIBS = 9


def sheet(name, seed, torn=False):
    """Corrugated iron: nine ribs a metre, as in the game's picture of it."""
    ups = (0.0, 0.3, 0.62, 1.0) if torn else (0.0, 1.0)
    rows, uv = [], []
    for v in ups:
        row, marks = [], []
        for i in range(RIBS * 2 + 1):
            u = i / (RIBS * 2)
            x, y, z = u - 0.5, 0.018 + 0.016 * math.cos(u * math.pi * 2 * RIBS), v
            z += 0.012 * rough(u, v, seed, 4)
            y += 0.02 * max(0, rough(u, v, seed + 3, 1.5))
            if torn:
                # Struck once: pushed in about the middle, and the upper corner folded over to the front.
                y -= 0.09 * math.exp(-(((u - 0.45) / 0.2) ** 2) - ((v - 0.45) / 0.25) ** 2)
                fold = max(0.0, u + v - 1.35)
                y += fold * 0.55
                z -= fold * 0.45
                x -= fold * 0.3
                if v == 1.0:
                    z -= 0.2 * max(0, rough(u, 2, seed + 8, 5))
            row.append(Vector((x, -y, z)))
            marks.append((u, v))
        rows.append(row)
        uv.append(marks)
    ends = (0, RIBS * 2)
    if torn:
        return both(name, rows, uv, ((0, 2, 3), (0, 6, 12, 18)))
    return [grid(name, rows, uv, ((0, 1), ends))]


def hurdle(name, seed, torn=False):
    """Hazel rods woven between stakes. The stakes are parts of their own, of wood."""
    r = random.Random(seed)
    ups = (0.0, 0.28, 0.55, 0.8, 1.0)
    rows, uv = [], []
    for k, v in enumerate(ups):
        row, marks = [], []
        for i in range(9):
            u = i / 8
            way = 1 if (i // 2 + k) % 2 else -1
            y = 0.03 + (0.014 * way if i % 2 == 0 else 0) + 0.02 * rough(u, v, seed, 2)
            z = v + (0.035 * rough(u, 1, seed + 2, 5) if v == 1.0 else 0)
            if torn:
                if v == 1.0:
                    z -= 0.5 * max(0, rough(u, 4, seed, 2.6)) + 0.1 + 0.05 * r.random()
                y += 0.05 * rough(u, v, seed + 7, 2.2)
            row.append(Vector((u - 0.5 + (0.03 * (r.random() - 0.5) if i in (0, 8) else 0), -y, z)))
            marks.append((u, v * 0.98))
        rows.append(row)
        uv.append(marks)
    if torn:
        return both(name, rows, uv, ((0, 2, 4), (0, 3, 5, 8)))
    return [grid(name, rows, uv, ((0, 4), (0, 8)))]


def stakes(name, seed, torn=False):
    """The four stakes of a hurdle, their points up."""
    r = random.Random(seed)
    out = []
    for i in range(4):
        x, lean = (i + 0.5) / 4 - 0.5, 0.03 * (r.random() - 0.5)
        tall = 1.09 + 0.07 * r.random() - (0.35 * r.random() if torn else 0)
        w = 0.021
        rows = [
            [Vector((x + s * w + lean * z, -0.03 - (0.034 if s == 0 else 0.008), z)) for s in (-1, 0, 1)] for z in (0.0, tall - 0.06)
        ]
        rows.append([Vector((x + lean * tall + 0.004, -0.05, tall))] * 3)
        out.append(grid(name, rows, [[(z * 0.5, 0.1), (z * 0.5, 0.14), (z * 0.5, 0.18)] for z in (0, 0.9, 1)], ((0, 2), (0, 2))))
    return out


def slab(name, seed, torn=False):
    """A length of poured wall with its coping; `torn`: the top half shot away."""
    along = [i / 8 - 0.5 for i in range(9)] if torn else (-0.5, -0.12, 0.2, 0.5)
    face = 0.07
    # Both ends at one height, so that broken lengths side by side don't make a saw.
    line = [0.5 + 0.42 * rough(x, 0, seed, 3.1) * (1 - (2 * abs(x)) ** 3) + 0.05 * rough(x, 4, seed, 9) for x in along]
    if torn:
        steps = [[(0.0, face)] * 9, [(h - 0.05, face) for h in line], [(h, face - 0.03) for h in line], [(h - 0.02, 0.0) for h in line]]
    else:
        steps = [[(z, y)] * 4 for z, y in ((0.0, face), (0.93, face), (0.935, face + 0.03), (0.99, face + 0.028), (1.0, face + 0.012), (1.0, 0.0))]
    rows = [
        [Vector((x, -y - 0.004 * rough(x, z, seed, 5), z + (0.004 * rough(x, k, seed, 4) if k else 0))) for x, (z, y) in zip(along, step)]
        for k, step in enumerate(steps)
    ]
    uv = [[(x + 0.5, min(0.99, z + (0.03 if y < 0.05 else 0))) for x, (z, y) in zip(along, step)] for step in steps]
    far = ((0, 1, 3), (0, 2, 4, 6, 8)) if torn else ((0, 2, 5), (0, 3))
    return grid(name, rows, uv, far)


def lump(name, seed, size=0.16):
    """A piece of broken concrete, half in the mud."""
    r = random.Random(seed)
    n = 6
    rows = []
    for z, d in ((-0.02, 1.0), (0.55, 0.92), (0.95, 0.5)):
        row = [Vector((math.cos(a) * d * size * (0.8 + 0.4 * r.random()), math.sin(a) * d * size * (0.6 + 0.4 * r.random()), z * size * (0.8 + 0.3 * r.random()))) for a in [2 * math.pi * i / n for i in range(n)]]
        rows.append([*row, row[0].copy()])
    top = sum(rows[-1][:n], Vector()) / n
    rows.append([top + Vector((0, 0, 0.01))] * (n + 1))
    return grid(name, rows, [[(0.3 + p.x * 0.8, 0.4 + p.y * 0.8 + p.z * 0.5) for p in row] for row in rows], ((0, 1, 3), (0, 2, 4, 6)))


def heap(name, seed):
    """Earth that came through: a metre along the wall, lying against it."""
    along = [i / 6 - 0.5 for i in range(7)]
    rows = []
    for k, (out, up) in enumerate(((0.44, -0.02), (0.3, 0.1), (0.14, 0.24), (-0.04, 0.32))):
        rows.append(
            [
                Vector((x * (1 - 0.1 * k), -out * (1.15 - 3 * x * x) - 0.05 * rough(x, k, seed, 4), max(-0.02, up * (1.1 - 3.6 * x * x) + (0.05 * rough(x, k, seed + 3, 4) if k else 0))))
                for x in along
            ]
        )
    return grid(name, rows, [[(0.3 + p.x * 0.05, 0.3 + p.y * 0.05 + p.z * 0.03) for p in row] for row in rows], ((0, 1, 3), (0, 2, 4, 6)))


def splinter(name, seed):
    """A long thin piece of torn wood, 0.4 m."""
    rows = [[Vector((-0.2, -0.018, 0)), Vector((-0.02, -0.022, 0.0)), Vector((0.2, 0.004, 0))]]
    rows.append([Vector((-0.17, 0, 0.022)), Vector((0.03, 0.002, 0.026)), Vector((0.2, 0.004, 0.004))])
    rows.append([Vector((-0.2, 0.02, 0)), Vector((-0.03, 0.024, 0)), Vector((0.2, 0.006, 0))])
    return grid(name, rows, [[(p.x + 0.5, 0.2 + p.y) for p in row] for row in rows], ((0, 2), (0, 2)))


def walk(name, seed, planks=range(9), dropped=()):
    """A duckboard, 1.22 m across x and 1.8 m along z, face up: its foot at y 0. `planks`: which of nine it has."""
    r = random.Random(seed)
    parts = []
    lo, hi = (min(planks) - 4.45) * 0.2, (max(planks) - 3.55) * 0.2
    for side in (-1, 1):
        x, w = side * 0.4, 0.035
        rows = [[Vector((x + e * w, -z, h)) for z in (lo, hi)] for e, h in ((-1, 0.0), (-1, 0.03), (1, 0.03), (1, 0.0))]
        # Only its outer sides and its ends show between the planks.
        parts.append(grid(name, rows, [[(0.0, 0.3 + 0.03 * k), (0.9, 0.3 + 0.03 * k)] for k in range(4)], ((0, 3), (0, 1))))
    for i in planks:
        if i in dropped:
            continue
        at, turn = (i - 4) * 0.2 + 0.012 * (r.random() - 0.5), 0.05 * (r.random() - 0.5)
        half, wide, thick = 0.61 + 0.035 * (r.random() - 0.5), 0.083 + 0.006 * r.random(), 0.028
        lift = [0.03 + 0.006 * r.random() for _ in range(3)]
        xs = (-half, 0.1 * (r.random() - 0.5), half)
        rows, uv = [], []
        for k, (across, down) in enumerate(((-1, thick), (-0.97, 0.0), (0.97, 0.0), (1, thick))):
            row = []
            for j, x in enumerate(xs):
                # Trodden hollow in the middle, its ends split and uneven.
                z = across * wide + turn * x + (0.01 * (r.random() - 0.5) if j != 1 else 0)
                row.append(Vector((x + (0.014 * (r.random() - 0.5) if j != 1 else 0), -(at + z), lift[j] + thick - down - (0.005 if j == 1 and not down else 0))))
            rows.append(row)
            uv.append([(x / 1.3 + 0.5, 0.05 + 0.1 * (i % 9) + (across + 1) * 0.045) for x in xs])
        parts.append(grid(name, rows, uv, ((1, 2), (0, 2))))
        for end in (0, 2):
            four = [rows[k][end].copy() for k in range(4)]
            cap = [[four[0], four[1]], [four[3], four[2]]] if end else [[four[1], four[0]], [four[2], four[3]]]
            parts.append(grid(name, cap, [[(0.02, 0.1), (0.05, 0.1)], [(0.02, 0.24), (0.05, 0.24)]]))
    return parts


def build():
    out = {}
    for i in range(4):
        out[f"plank_{i}"] = [plank(f"plank_{i}", i + 1)]
    for i in range(2):
        out[f"board_{i}"] = board(f"board_{i}", i + 11)
        out[f"split_{i}"] = board(f"split_{i}", i + 21, split=True)
        out[f"stake_{i}"] = [stake(f"stake_{i}", i + 31)]
        out[f"sheet_{i}"] = sheet(f"sheet_{i}", i + 41)
        out[f"hurdle_{i}"] = hurdle(f"hurdle_{i}", i + 51)
        out[f"stakes_{i}"] = stakes(f"stakes_{i}", i + 51)
        out[f"lump_{i}"] = [lump(f"lump_{i}", i + 61)]
        out[f"torn_sheet_{i}"] = sheet(f"torn_sheet_{i}", i + 45, torn=True)
        out[f"torn_hurdle_{i}"] = hurdle(f"torn_hurdle_{i}", i + 55, torn=True)
        out[f"torn_stakes_{i}"] = stakes(f"torn_stakes_{i}", i + 55, torn=True)
        out[f"torn_slab_{i}"] = [slab(f"torn_slab_{i}", i * 6 + 5, torn=True)]
        out[f"walk_{i}"] = walk(f"walk_{i}", i + 71)
    out["stump_0"] = [stake("stump_0", 33, tall=0.8, whole=True, torn=True)]
    out["slab_0"] = [slab("slab_0", 3)]
    out["heap"] = [heap("heap", 2)]
    out["splinter"] = [splinter("splinter", 1)]
    out["half_0"] = walk("half_0", 81, range(0, 4), (2,))
    out["half_1"] = walk("half_1", 82, range(5, 9), (5,))
    return out


def finish(ob):
    """Dark where rain and earth lie: low down, and in under an edge."""
    me = ob.data
    shade = me.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = shade
    me.color_attributes.render_color_index = 0
    tall = max(v.co.z for v in me.vertices)
    if ob.name.startswith(("sheet", "hurdle", "torn_sheet", "torn_hurdle")) and "sharp_edge" in me.attributes:
        # Bent all in one piece: no hard edges.
        me.attributes.remove(me.attributes["sharp_edge"])
    kind = ob.name.split("_")[0]
    if kind in ("plank", "board", "split", "stake", "stakes", "stump", "splinter", "walk", "half") or ob.name.startswith("torn_stakes"):
        along_grain(ob)
    for i, v in enumerate(me.vertices):
        z = v.co.z / max(tall, 1e-6)
        if kind == "plank":
            # The board above throws its edge's shade on the one below.
            k = 0.74 + 0.26 * min(1, z / 0.35) if z < 0.9 else 1.0
        elif kind in ("walk", "half"):
            k = 0.55 if v.co.z < 0.032 else 1.0 - 0.14 * max(0, 1 - abs(v.co.x) / 0.3)
        elif kind in ("heap", "lump"):
            k = 0.6 + 0.4 * z
        elif kind in ("board", "split", "splinter"):
            k = 1.0 if v.normal.y < 0.3 else 0.8
        else:
            k = 0.7 + 0.3 * min(1, z / 0.4)
        shade.data[i].color = (k, k, k, 1)
