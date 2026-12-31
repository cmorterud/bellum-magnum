"""Kite balloons, watching over both sides' lines: the finned Caquot of 1917,
and the older "sausage" with its one rudder bag. src/kite-balloon.ts moors them.

The bag lies about y 0 with its nose at -z, into the wind; the basket hangs under it."""
import math

from far_kit import Far, finish  # noqa: F401

BASKET = -9.5


def body(f, profile, sides, seams=True):
    """A body of revolution along z from (z, radius[, sag]): gores of cloth, pale and less pale, dark beneath."""
    v, q, s = [], [], []
    for z, r, sag in profile:
        for i in range(sides):
            a = 6.283185 * i / sides
            v.append((math.cos(a) * r, math.sin(a) * r * (1 if math.sin(a) > 0 else 1 + sag) , z))
    for k in range(len(profile) - 1):
        for i in range(sides):
            a, b = k * sides + i, k * sides + (i + 1) % sides
            q.append((a, a + sides, b + sides, b))

            def tone(j, k=k):
                up = math.sin(6.283185 * j / sides)
                return (0.8 + 0.2 * up) * (0.95 if seams and k % 2 else 1)

            s.append([tone(i), tone(i), tone(i + 1), tone(i + 1)])
    return f.emit("cloth", v, q, s)


def lobe(f, root, out, z0, z1, size, up=(0, 1, 0)):
    """A fin filled with air: thick at its root, drawn to a blunt edge."""
    from mathutils import Vector

    out, up = Vector(out).normalized(), Vector((0, 0, 1))
    side = out.cross(up)
    rows = []
    for t, fat, a, b in ((0, 0.9, 0.0, 1.0), (0.5, 1.0, 0.12, 1.05), (0.85, 0.7, 0.35, 1.02), (1.0, 0.0, 0.5, 0.92)):
        row = []
        lo, hi = z0 + (z1 - z0) * a, z0 + (z1 - z0) * b
        for i in range(8):
            c, n = math.cos(6.283185 * i / 8), math.sin(6.283185 * i / 8)
            row.append(Vector(root) + out * size * t + up * ((lo + hi) / 2 + (hi - lo) / 2 * c) + side * (n * fat * 0.85))
        rows.append(row)
    v = [tuple(p) for row in rows for p in row]
    q, s = [], []
    for k in range(3):
        for i in range(8):
            a, b = k * 8 + i, k * 8 + (i + 1) % 8
            q.append((a, b, b + 8, a + 8))
            s.append(0.82 + 0.08 * k)
    f.emit("cloth", v, q, s)


def rigging(f, ends, knot, wide=0.05):
    for p in ends:
        f.beam("wood", p, knot, wide, ends=False, shade=0.7)


def basket(f, z=0.6):
    f.lathe("wood", [(BASKET, 0.55, 0.7), (BASKET + 1.05, 0.68, 1)], 8, (0, 0, z), cap=False)
    f.lathe("dark", [(BASKET + 0.9, 0.0), (BASKET + 0.9, 0.62)], 8, (0, 0, z), cap=False)
    f.lathe("trim", [(BASKET + 0.98, 0.7), (BASKET + 1.1, 0.7)], 8, (0, 0, z), cap=False)
    # The observer leaning on its edge.
    f.lathe("paint", [(BASKET + 0.8, 0.2), (BASKET + 1.5, 0.24), (BASKET + 1.6, 0.1)], 6, (0.1, 0, z - 0.2))
    f.lathe("trim", [(BASKET + 1.58, 0.1), (BASKET + 1.7, 0.14), (BASKET + 1.85, 0.08)], 6, (0.1, 0, z - 0.24))
    for a in range(4):
        c, s = math.cos(a * 1.571 + 0.785) * 0.66, math.sin(a * 1.571 + 0.785) * 0.66
        f.beam("wood", (c, BASKET + 1.05, z + s), (0, BASKET + 3.4, z), 0.05, ends=False)
    f.beam("wood", (0, BASKET + 3.4, z), (0, -4.8, z), 0.06, ends=False)


def caquot():
    f = Far(81)
    body(f, [(-9.6, 0.02, 0), (-9.2, 1.3, 0), (-8.0, 2.6, 0), (-5.8, 3.75, 0.03), (-2.8, 4.3, 0.08), (0.8, 4.2, 0.12), (4.4, 3.3, 0.1), (7.6, 2.0, 0.05), (9.8, 0.75, 0), (10.4, 0.02, 0)], 14)
    # Three fins at 120 degrees, one of them straight down.
    for a in (-math.pi / 2, math.pi / 6, 5 * math.pi / 6):
        out = (math.cos(a), math.sin(a), 0)
        lobe(f, (out[0] * 0.5, out[1] * 0.5, 0), out, 3.4, 9.9, 5.8)
    rigging(f, [(s * 3.4, -2.6, z) for s in (1, -1) for z in (-5.0, -1.0, 3.0)], (0, -4.8, 0.6))
    rigging(f, [(s * 3.0, -2.9, -4.4) for s in (1, -1)], (0, -7.4, -2.4))
    basket(f)
    return f.parts


def sausage():
    f = Far(82)
    body(f, [(-9.4, 0.02, 0), (-9.0, 1.6, 0), (-8.0, 2.6, 0), (-6.4, 3.2, 0.02), (-2.5, 3.35, 0.06), (2.0, 3.35, 0.1), (6.2, 3.2, 0.05), (7.9, 2.55, 0), (8.9, 1.5, 0), (9.3, 0.02, 0)], 14)
    # The rudder bag, curled under the stern, and the small sails at its sides.
    rows = []
    for k in range(7):
        a = 0.3 - k * 0.42
        rows.append((6.2 + math.cos(a) * 3.6, -1.6 + math.sin(a) * 3.0, (0.35, 0.95, 1.2, 1.25, 1.15, 0.9, 0.3)[k], a))
    v, q, s = [], [], []
    for z, y, r, a in rows:
        for i in range(8):
            t = 6.283185 * i / 8
            v.append((math.cos(t) * r, y + math.sin(t) * r * math.sin(a), z + math.sin(t) * r * math.cos(a)))
    for k in range(len(rows) - 1):
        for i in range(8):
            c, d = k * 8 + i, k * 8 + (i + 1) % 8
            q.append((c, d, d + 8, c + 8))
            s.append(0.86 - 0.03 * k)
    f.emit("cloth", v, q, s)
    for x in (-1, 1):
        w = [(x * 3.1, 0.2, 3.4), (x * 5.6, -0.4, 4.4), (x * 5.4, -0.3, 6.6), (x * 3.0, 0.2, 6.2)]
        f.flat("cloth", w if x < 0 else w[::-1], 0.95)
        f.flat("cloth", w[::-1] if x < 0 else w, 0.62)
    rigging(f, [(s * 2.9, -1.8, z) for s in (1, -1) for z in (-5.0, -1.0, 3.0)], (0, -4.8, 0.6))
    basket(f)
    return f.parts


def build():
    return {"caquot": caquot(), "sausage": sausage()}
