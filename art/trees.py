"""What a barrage leaves of a wood: trunks broken off high or low, and the
boughs still on them. In the measures of src/forest-geometry.ts, so that either
can stand in a tree's box: a trunk is one tall and one across, the boughs are
in parts of the tree's height."""
import math
import random

from mathutils import Vector

from props import rough
from sandbags import grid


def round_the(sides):
    return [6.283185 * s / sides for s in range(sides)]


def trunk(i, low):
    """Bark with swellings and roots, torn off aslant, and the pale wood inside the break."""
    r = random.Random((71 if low else 61) + i)
    sides, seed = 10, i + (5 if low else 0)
    lean, split = r.random() * 6.28, r.random() * 6.28
    heights = (-0.05, 0.0, 0.03, 0.1, 0.42, 0.66) if low else (-0.05, 0.0, 0.015, 0.05, 0.16, 0.4, 0.64, 0.8)
    roots = [0.35 + 0.65 * r.random() if s % 2 == i % 2 or r.random() < 0.2 else 0.0 for s in range(sides)]

    def reach(s, a, z):
        t = max(0.0, z)
        girth = 0.5 - 0.17 * t if low else 0.5 - 0.27 * t**0.8
        flare = 0.5 * roots[s] * math.exp(-t / (0.045 if low else 0.02)) + 0.05 * math.exp(-t / 0.1)
        # Fluted with its roots a long way up, with a burr here and there.
        return girth * (1 + 0.07 * (1 if roots[s] else -1) * (1 - t) + 0.16 * rough(s * 1.1, z * (4 if low else 7), seed)) + flare

    def middle(z):
        t = max(0.0, z)
        return Vector((math.cos(lean) * 0.1 * math.sin(t * 3.4), math.sin(lean) * 0.1 * math.sin(t * 3.4), 0))

    rows = [[middle(z) + Vector((math.cos(a) * reach(s, a, z), math.sin(a) * reach(s, a, z), z)) for s, a in enumerate(round_the(sides))] for z in heights]
    foot = heights[-1] + 0.03
    rim = []
    for s, a in enumerate(round_the(sides)):
        # One side stands as a long splinter, the other went with the top.
        high = foot + (0.98 - foot) * max(0.0, 0.5 + 0.5 * math.cos(a - split)) ** 1.6 + (0.07 if s % 2 else 0.0) * (1.6 if low else 0.8) + 0.05 * r.random()
        out = reach(s, a, heights[-1]) * (0.98 - 0.3 * (high - foot) / (1 - foot))
        rim.append(middle(high) + Vector((math.cos(a) * out, math.sin(a) * out, min(high, 1.12))))
    rows.append(rim)
    name = "snag" if low else "spar"
    bark = grid(
        f"{name}_{i}",
        [[*row, row[0].copy()] for row in rows],
        [[(s / sides, p.z * 3) for s, p in enumerate([*row, row[0]])] for row in rows],
        ((0, 2, 4, 5, 6) if low else (0, 2, 4, 6, 8), tuple(range(0, sides + 1, 2))),
    )
    # The inside of the shell that is left, and the broken heart it stands round.
    inner = [middle(foot) + (p - middle(p.z)) * 0.62 for p in rim]
    for p in inner:
        p.z = foot - 0.02 + 0.03 * r.random()
    heart = middle(foot) + Vector((0, 0, foot + (0.14 if low else 0.07)))
    torn = [[p.copy() for p in [*rim, rim[0]]], [p.copy() for p in [*inner, inner[0]]], [heart.copy()] * (sides + 1)]
    wood = grid(f"{name}wood_{i}", torn, [[(s / sides, 0.3 * k) for s in range(sides + 1)] for k in range(3)], ((0, 2), tuple(range(0, sides + 1, 2))))
    return [bark], [wood]


def limb(name, path, sides, far=True):
    """A bough through these points, each with its thickness; the last is the break."""
    rows, side = [], None
    for k, (p, r) in enumerate(path):
        way = (path[min(k + 1, len(path) - 1)][0] - path[max(k - 1, 0)][0]).normalized()
        side = (way.cross(Vector((0, 0, 1))) if side is None else side - way * side.dot(way)).normalized()
        up = way.cross(side)
        rows.append([p + (side * math.cos(a) - up * math.sin(a)) * r * (1 + 0.12 * (s % 2)) for s, a in enumerate([*round_the(sides), 0.0])])
    long = [0.0]
    for (a, _), (b, _) in zip(path, path[1:]):
        long.append(long[-1] + (b - a).length)
    uv = [[(s / sides, 3 * d) for s in range(sides + 1)] for d in long]
    keep = (0, *range(2 if len(path) > 3 else 1, len(path)))
    return grid(name, rows, uv, (keep, (0, 1, 3, 5) if sides == 5 else (0, 1, 2, 3)))


def boughs(i):
    r = random.Random(81 + i)
    bark, wood = [], []
    count = 6
    for k in range(count):
        a = k * 2.399 + i * 1.7 + r.random() * 0.5
        low = 0.36 + 0.46 * k / (count - 1) + 0.04 * r.random()
        stub = k % 3 == 2
        reach = 0.105 + 0.02 * r.random() if stub else 0.15 + 0.11 * r.random()
        thick = (0.0185 - 0.007 * low) * (0.8 + 0.4 * r.random())
        rise = -0.1 + 1.1 * r.random()
        out = Vector((math.cos(a), math.sin(a), 0))
        across = Vector((-out.y, out.x, 0)) * (r.random() - 0.5)
        at = lambda t, lift: Vector((0, 0, low)) + (out + across * t * 1.2) * reach * t + Vector((0, 0, lift * reach))
        # Out, then up at an elbow, as an old bough grows.
        path = [(at(0, -0.12), thick * 1.5), (at(0.42, 0.1 * rise), thick), (at(0.72, 0.3 * rise + 0.08), thick * 0.72), (at(1, 0.95 * rise), thick * (0.6 if stub else 0.34))]
        bark.append(limb(f"boughs_{i}", path, 5))
        end, r_end = path[-1]
        way = (end - path[-2][0]).normalized()
        # The break: a splinter of pale wood.
        wood.append(limb(f"boughswood_{i}", [(end - way * 0.002, r_end * 1.02), (end + way * r_end * 3.2 + out.cross(way) * r_end * 0.6, r_end * 0.12)], 3))
        if not stub:
            for f in range(2):
                p, t = path[1 + f]
                turn = (1 if (k + f) % 2 else -1) * (0.7 + 0.5 * r.random())
                off = Vector((math.cos(a + turn), math.sin(a + turn), 0.35 + 0.8 * r.random())).normalized() * reach * (0.34 + 0.25 * r.random())
                bark.append(limb(f"boughs_{i}", [(p, t * 0.62), (p + off * 0.55 + Vector((0, 0, -0.006)), t * 0.4), (p + off, t * 0.1)], 3))
    return bark, wood


def build():
    out = {}
    for i in range(2):
        out[f"spar_{i}"], out[f"sparwood_{i}"] = trunk(i, False)
        out[f"snag_{i}"], out[f"snagwood_{i}"] = trunk(i, True)
        out[f"boughs_{i}"], out[f"boughswood_{i}"] = boughs(i)
    return out


def finish(ob):
    """Dark creases between the roots, and down inside the break."""
    me = ob.data
    shade = me.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = shade
    me.color_attributes.render_color_index = 0
    kind = ob.name.split("_")[0]
    top = max(v.co.z for v in me.vertices)
    low = min(v.co.z for v in me.vertices)
    for i, v in enumerate(me.vertices):
        if kind in ("sparwood", "snagwood"):
            k = 0.5 + 0.5 * (v.co.z - low) / (top - low)
        elif kind == "boughs":
            k = 0.86 + 0.14 * v.normal.z
        elif kind == "boughswood":
            k = 0.9
        else:
            k = 1.0 - 0.25 * max(0.0, 1 - max(v.co.z, 0) / 0.05)
        shade.data[i].color = (k, k, k, 1)
