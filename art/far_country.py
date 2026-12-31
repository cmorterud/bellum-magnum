"""Country the war has not reached: the English village up the road from the
Training Grounds (src/training-camp.ts), and the farms of the Vosges past the
ends of Sawmill Valley (src/backdrop.ts). Fronts look along +z."""
import math

from far_kit import Far, finish, window  # noqa: F401
from far_town import house, slope, stack


def parish_church():
    """A flint church with a tower, battlements and a short spire: 24 m along x, the tower at -x."""
    f = Far(101)
    with f.at(2, 0, 0):
        slope(f, 14, 7.5, 5.2, 4.2)
        for s in (-1, 1):
            f.panel("wall", [(-7, -0.6), (7, -0.6), (7, 5.2), (-7, 5.2)], [window((u - 0.7, u + 0.7, 1.4, 4.1), "pointed") for u in (-4.8, -1.6, 1.6, 4.8)], 0.5, (0, 0, s * 3.75), 0 if s > 0 else math.pi, foot=0.15, back=False, rim=False)
            f.flat("dark", [(-6.5, 1, s * 3.3), (6.5, 1, s * 3.3), (6.5, 4.4, s * 3.3), (-6.5, 4.4, s * 3.3)][:: 1 if s > 0 else -1])
            for u in (-6.6, -3.2, 0, 3.2, 6.6):
                f.box("trim", (u, -0.6, s * 4.0), (0.6, 4.6, 0.7), shade=0.92)
            f.panel("wall", [(-3.75, -0.6), (3.75, -0.6), (3.75, 5.2), (0, 9.4), (-3.75, 5.2)], [], 0.4, (s * 7.05, 0, 0), s * math.pi / 2, back=False, foot=0.15, rim=False)
    with f.at(11.5, 0, 0):
        slope(f, 6, 5.6, 4.2, 3.2)
        for s in (-1, 1):
            f.panel("wall", [(-3, -0.6), (3, -0.6), (3, 4.2), (-3, 4.2)], [], 0.4, (0, 0, s * 2.8), 0 if s > 0 else math.pi, back=False, foot=0.15, rim=False)
        f.panel("wall", [(-2.8, -0.6), (2.8, -0.6), (2.8, 4.2), (0, 7.4), (-2.8, 4.2)], [window((-1.1, 1.1, 1.4, 4.8), "pointed")], 0.4, (3.05, 0, 0), math.pi / 2, foot=0.15, rim=False)
        f.flat("dark", [(2.6, 1, 1.4), (2.6, 1, -1.4), (2.6, 5, -1.4), (2.6, 5, 1.4)])
    x, w, h = -8, 5.4, 14.5
    for k in range(4):
        with f.at(x, 0, 0, yaw=k * math.pi / 2):
            holes = [window((-0.75, 0.75, 9.6, 12.8), "pointed")]
            if k == 3:
                holes.append(window((-0.9, 0.9, -0.1, 3.0), "pointed"))
            f.panel("wall", [(-w / 2, -0.6), (w / 2, -0.6), (w / 2, h), (-w / 2, h)], holes, 0.4, (0, 0, w / 2), foot=0.12, back=False, rim=False)
            f.flat("dark", [(-1, 9.4, w / 2 - 0.35), (1, 9.4, w / 2 - 0.35), (1, 12.9, w / 2 - 0.35), (-1, 12.9, w / 2 - 0.35)])
            if k == 3:
                f.flat("wood", [(-1, -0.1, w / 2 - 0.3), (1, -0.1, w / 2 - 0.3), (1, 3.1, w / 2 - 0.3), (-1, 3.1, w / 2 - 0.3)])
            for y in (4.6, 8.8, h - 0.2):
                f.box("trim", (0, y, w / 2), (w + 0.3, 0.26, 0.26))
            f.box("trim", (w / 2, -0.6, w / 2), (1.0, 12, 1.0), shade=0.92)
            for u in (-2.2, -0.75, 0.75, 2.2):
                f.box("wall", (u, h, w / 2 - 0.15), (0.8, 0.9, 0.4))
    f.box("roof", (x, h - 0.1, 0), (w - 0.4, 0.2, w - 0.4))
    f.lathe("roof", [(h, 1.9, 0.85), (h + 8.5, 0.04, 1)], 8, (x, 0, 0), cap=False)
    f.beam("brass", (x, h + 8.4, 0), (x, h + 9.6, 0), 0.07)
    f.box("brass", (x, h + 9.2, 0), (0.7, 0.1, 0.06))
    return f.parts


def thatched():
    """A cottage under thatch: 9 m by 5.5."""
    f = Far(102)
    w, d, e = 9, 5.5, 2.7
    for s in (-1, 1):
        holes = [(-3.4, -2.3, 0.9, 2.0), (2.2, 3.3, 0.9, 2.0)] + ([] if s > 0 else [(-0.5, 0.6, 0.9, 2.0)])
        door = [(-0.5, 0.5, 0.05, 2.1)] if s > 0 else []
        with f.at(0, 0, 0, yaw=0 if s > 0 else math.pi):
            f.panel("wall", [(-w / 2, -0.8), (w / 2, -0.8), (w / 2, e), (-w / 2, e)], [window(o) for o in holes + door], 0.25, (0, 0, d / 2), back=False, foot=0.12, rim=False)
            for a, b, lo, hi in holes:
                f.flat("dark", [(a, lo, d / 2 - 0.2), (b, lo, d / 2 - 0.2), (b, hi, d / 2 - 0.2), (a, hi, d / 2 - 0.2)])
                f.box("trim", ((a + b) / 2, lo, d / 2 - 0.14), (0.08, hi - lo, 0.06))
                f.box("trim", ((a + b) / 2, lo - 0.12, d / 2), (b - a + 0.2, 0.12, 0.16))
            for a, b, lo, hi in door:
                f.flat("paint", [(a, lo, d / 2 - 0.2), (b, lo, d / 2 - 0.2), (b, hi, d / 2 - 0.2), (a, hi, d / 2 - 0.2)])
        f.panel("wall", [(-d / 2, -0.8), (d / 2, -0.8), (d / 2, e), (0.6, e + 2.6), (-0.6, e + 2.6), (-d / 2, e)], [], 0.2, (s * w / 2, 0, 0), s * math.pi / 2, back=False, foot=0.12, rim=False)
    # Thatch: thick, round-shouldered, hipped a little at the ends.
    prof = [(3.35, e - 0.75), (3.45, e - 0.35), (1.9, e + 1.55), (0.7, e + 2.95), (0, e + 3.25)]
    prof = prof + [(-z, y) for z, y in reversed(prof[:-1])]
    xs = [(-w / 2 - 0.55, 0.0), (-w / 2 + 0.7, 1.0), (w / 2 - 0.7, 1.0), (w / 2 + 0.55, 0.0)]
    v = [(x, y - (0 if k else 0.45) * max(0, (y - e) / 3.2), z * (0.97 if not k else 1)) for x, k in xs for z, y in prof]
    n = len(prof)
    faces = [(a * n + j, a * n + j + 1, (a + 1) * n + j + 1, (a + 1) * n + j) for a in range(3) for j in range(n - 1)]
    f.emit("cloth", v, [q[::-1] for q in faces], [0.7 + 0.3 * min(1, max(0, (prof[j][1] - e + 0.7) / 3)) for a in range(3) for j in range(n - 1)])
    f.flat("cloth", v[:n][::-1], 0.8)
    f.flat("cloth", v[-n:], 0.8)
    f.beam("cloth", (-w / 2 + 0.7, e + 3.2, 0), (w / 2 - 0.7, e + 3.2, 0), 0.7, 0.24, shade=0.8)
    f.box("wall", (w / 2 - 1.2, e + 1.6, 0), (0.7, 2.7, 0.9), shade=0.95)
    return f.parts


def tithe_barn():
    """A weatherboarded barn, its great doors to +z: 16 m by 8."""
    f = Far(103)
    w, d, e = 16, 8, 3.6
    for s in (-1, 1):
        f.panel("wood", [(-w / 2, 0.6), (w / 2, 0.6), (w / 2, e), (-w / 2, e)], [], 0.2, (0, 0, s * d / 2), 0 if s > 0 else math.pi, back=False, rim=False)
        f.panel("wood", [(-d / 2, 0.6), (d / 2, 0.6), (d / 2, e), (0, e + 5), (-d / 2, e)], [], 0.2, (s * w / 2, 0, 0), s * math.pi / 2, back=False, rim=False, shade=0.95)
    f.box("wall", (0, -0.8, 0), (w + 0.2, 1.45, d + 0.2))
    slope(f, w, d, e, 5.0, over=0.5, end=0.4)
    # The porch over the doors.
    f.box("wood", (0, 0, d / 2 + 0.7), (4.4, 4.6, 1.8), shade=0.95)
    f.box("dark", (0, 0.0, d / 2 + 1.62), (3.2, 3.9, 0.05))
    for s in (-1, 1):
        q = [(s * 2.7, 4.3, 5.9), (s * 2.7, 4.3, 0.8), (0, 6.6, 0.8), (0, 6.6, 5.9)]
        f.flat("roof", q if s > 0 else q[::-1])
    f.flat("wood", [(-2.2, 4.6, 5.61), (2.2, 4.6, 5.61), (0, 6.5, 5.61)], 0.9)
    return f.parts


def vosges_farm():
    """A farm of the high Vosges: stone below, boards above, one great low roof. 17 m by 12, ridge along x."""
    f = Far(104)
    w, d, e = 17, 12, 3.4
    holes = [(-7.2, -6.0, 1.0, 2.3), (-4.8, -3.6, 1.0, 2.3), (6.2, 7.4, 1.0, 2.3)]
    door, cart = (-2.6, -1.4, 0.05, 2.3), (1.0, 4.4, 0.05, 3.0)
    for s in (-1, 1):
        cut = [window(o) for o in holes] + ([window(door), window(cart, "round")] if s > 0 else [])
        with f.at(0, 0, 0, yaw=0 if s > 0 else math.pi):
            f.panel("wall", [(-w / 2, -1.4), (w / 2, -1.4), (w / 2, e), (-w / 2, e)], cut, 0.35, (0, 0, d / 2), back=False, foot=0.12, rim=False)
            z = d / 2 - 0.3
            for a, b, lo, hi in holes:
                f.flat("dark", [(a, lo, z), (b, lo, z), (b, hi, z), (a, hi, z)])
                f.box("trim", ((a + b) / 2, hi, d / 2), (b - a + 0.4, 0.22, 0.1))
                for k in (-1, 1):
                    f.box("paint", ((a + b) / 2 + k * 0.9, lo, d / 2 + 0.03), (0.55, hi - lo, 0.08))
            if s > 0:
                for (a, b, lo, hi), role in ((door, "paint"), (cart, "wood")):
                    f.flat(role, [(a, lo, z), (b, lo, z), (b, hi, z), (a, hi, z)], 0.9)
    for s in (-1, 1):
        with f.at(s * w / 2, 0, 0, yaw=s * math.pi / 2):
            f.panel("wall", [(-d / 2, -1.4), (d / 2, -1.4), (d / 2, e), (-d / 2, e)], [], 0.3, back=False, foot=0.12, rim=False)
            f.panel("wood", [(-d / 2, e), (d / 2, e), (1.5, e + 3.4), (-1.5, e + 3.4)], [window((-0.7, 0.7, e + 0.8, e + 2.0))], 0.15, (0, 0, 0.08), back=False, rim=False)
            f.flat("dark", [(-0.8, e + 0.7, 0), (0.8, e + 0.7, 0), (0.8, e + 2.1, 0), (-0.8, e + 2.1, 0)])
    # The roof, its ends clipped back at the top.
    h, zo, x = e + 4.5, d / 2 + 0.9, w / 2 + 0.7
    low = e - 0.65
    for s in (-1, 1):
        q = [(-x, low, s * zo), (x, low, s * zo), (x, e + 3.3, s * 1.75), (x - 1.8, h, 0), (-x + 1.8, h, 0), (-x, e + 3.3, s * 1.75)]
        q = q if s > 0 else q[::-1]
        f.emit("roof", q, [tuple(range(6))], [[0.84 if p[1] < e else 1 for p in q]])
        f.flat("roof", q[::-1], 0.4)
        t = [(s * x, e + 3.3, 1.75), (s * x, e + 3.3, -1.75), (s * (x - 1.8), h, 0)]
        f.flat("roof", t if s > 0 else t[::-1], 0.92)
    stack(f, -4.0, -0.8, e + 3, h + 1.1, 1)
    # Its winter's wood stacked under the eaves.
    for k in range(3):
        f.box("heart", (-0.2 + 0.0 * k, k * 0.4 - 0.1, d / 2 + 0.45), (1.9, 0.4, 0.7), shade=0.8 + 0.08 * k)
    return f.parts


def chapel():
    """A hill chapel with an open bell-cote: 9 m along x."""
    f = Far(105)
    slope(f, 9, 5, 3.6, 3.0)
    for s in (-1, 1):
        with f.at(0, 0, 0, yaw=0 if s > 0 else math.pi):
            f.panel("wall", [(-4.5, -1), (4.5, -1), (4.5, 3.6), (-4.5, 3.6)], [window((u - 0.45, u + 0.45, 1.3, 2.9), "round") for u in (-2.5, 0.2, 2.8)], 0.35, (0, 0, 2.5), back=False, foot=0.12, rim=False)
            f.flat("dark", [(-4, 1.1, 2.2), (4, 1.1, 2.2), (4, 3.1, 2.2), (-4, 3.1, 2.2)])
        f.panel("wall", [(-2.5, -1), (2.5, -1), (2.5, 3.6), (0, 6.7), (-2.5, 3.6)], [window((-0.7, 0.7, 0, 2.6), "round")] if s < 0 else [], 0.4, (s * 4.6, 0, 0), s * math.pi / 2, foot=0.12, rim=False)
    f.flat("wood", [(-4.3, 0, -0.7), (-4.3, 0, 0.7), (-4.3, 2.6, 0.7), (-4.3, 2.6, -0.7)])
    f.box("wall", (-3.7, 5.6, 0), (1.5, 1.9, 1.5))
    for k in range(4):
        with f.at(-3.7, 7.5, 0, yaw=k * math.pi / 2 + math.pi / 4):
            f.box("trim", (0.85, 0, 0), (0.24, 1.5, 0.24))
    f.lathe("brass", [(0, 0.34), (0.5, 0.2)], 7, (-3.7, 7.9, 0))
    f.lathe("roof", [(9.0, 1.35, 0.85), (9.7, 0.8, 0.95), (12.2, 0.03, 1)], 8, (-3.7, 0, 0), cap=False)
    f.beam("metal", (-3.7, 12.1, 0), (-3.7, 13.2, 0), 0.07)
    f.box("metal", (-3.7, 12.75, 0), (0.5, 0.08, 0.06))
    return f.parts


def haystack():
    f = Far(106)
    f.lathe("cloth", [(-0.2, 1.7, 0.7), (0.4, 1.95, 0.85), (1.9, 2.05, 0.95), (2.3, 2.2, 0.75), (3.5, 1.2, 1), (4.5, 0.06, 1)], 10, cap=False, ruffle=0.12)
    f.beam("wood", (0, 4.3, 0), (0, 5.1, 0), 0.1)
    return f.parts


def logs():
    """Felled spruce stacked by a track, ends to +z and -z: 5 m long."""
    f = Far(107)
    k = 0
    for row, n in enumerate((6, 5, 4, 2)):
        for i in range(n):
            x, r = (i - (n - 1) / 2) * 0.66, 0.3 + 0.05 * f.r.random()
            long = 2.4 + 0.25 * f.r.random()
            with f.at(x, 0.3 + row * 0.56, 0, tip=math.pi / 2):
                f.lathe("wood", [(-long, r), (long, r)], 7, cap=False, shade=0.9 + 0.1 * f.r.random())
            for s in (-1, 1):
                ring = [(x + math.cos(a) * r, 0.3 + row * 0.56 + math.sin(a) * r, s * (long if s > 0 else long)) for a in [6.2832 * j / 7 for j in range(7)]]
                f.flat("heart", ring if s > 0 else ring[::-1], 0.85 + 0.15 * f.r.random())
            k += 1
    for s in (-1, 1):
        f.beam("wood", (s * 2.1, -0.4, 1.4), (s * 2.25, 1.3, 1.4), 0.14)
        f.beam("wood", (s * 2.1, -0.4, -1.4), (s * 2.25, 1.3, -1.4), 0.14)
    return f.parts


def build():
    return {
        "parish_church": parish_church(), "thatched": thatched(), "tithe_barn": tithe_barn(),
        "brick_house": house(108, 9, 7, 2, (-3, 0, 3), 0, (-3, 3), rise=3.6, high=2.7),
        "vosges_farm": vosges_farm(), "chapel": chapel(), "haystack": haystack(), "logs": logs(),
    }  # fmt: skip
