"""The shelled country behind the lines, past a battlefield's edge: farmhouses
and cottages knocked open, a village church, a château, a windmill, telegraph
poles, splintered trees and what was left on the roads. src/beyond-front.ts
stands them about.

Each lies about its own middle on y 0; a house's long side runs along x."""
import math

from far_kit import Far, finish, rough, window  # noqa: F401  finish() is the model's own


def shell_walls(f, w, d, eaves, rise, ruin, holes_front, holes_back, holes_end=(), kind="square", thick=0.5, step=0.8):
    """Four walls with their gables, broken as `ruin(side, u)` says: 1 stands to its full height, 0 is down."""
    tops = {}
    for side, (long, yaw, at, holes) in {
        "front": (w, 0, (0, 0, d / 2), holes_front),
        "back": (w, math.pi, (0, 0, -d / 2), holes_back),
        "right": (d - 2 * thick, math.pi / 2, (w / 2, 0, 0), holes_end),
        "left": (d - 2 * thick, -math.pi / 2, (-w / 2, 0, 0), holes_end),
    }.items():
        gable = side in ("right", "left")

        def height(u, side=side, gable=gable, long=long):
            full = eaves + (rise * max(0.0, 1 - abs(u) / (long / 2 + thick)) if gable else 0)
            k = ruin(side, u / (long / 2))
            return full * k if k < 0.999 else full

        if gable and all(ruin(side, t / 4) >= 0.999 for t in range(-4, 5)):
            # A gable still up keeps its straight edges, but for a bite out of one of them.
            whole, half, full = holes, long / 2, eaves + rise * (long / 2) / (long / 2 + thick)
            low = eaves + rise * thick / (long / 2 + thick)
            t = 0.42 + 0.2 * f.r.random()
            y = low + (full - low) * (1 - t)
            top = [(half, low), (half * t + 0.25, y - 0.15), (half * t + 0.2, y - 0.75), (half * t - 0.45, y - 0.6), (half * t - 0.4, y + 0.3), (0, full), (-half, low)]
        else:
            top, whole = f.crumble(-long / 2, long / 2, height, holes, step=step)
        tops[side] = whole
        f.panel("wall", [(-long / 2, 0), (long / 2, 0), *top], [window(o, kind) for o in whole], thick, at, yaw, foot=0.22)
        for a, b, sill, head in whole:
            # A pale sill and lintel, that carry across a field.
            if kind == "square":
                with f.at(*at, yaw=yaw):
                    f.box("trim", ((a + b) / 2, sill - 0.16, 0.02), (b - a + 0.3, 0.16, 0.2))
                    f.box("trim", ((a + b) / 2, head, 0.0), (b - a + 0.34, 0.26, 0.12))
    return tops


def rafters(f, w, d, eaves, rise, places, broken=()):
    """The bones of a roof: pairs of rafters where it burnt, some fallen in."""
    for k, x in enumerate(places):
        for s in (1, -1):
            if (k, s) in broken:
                continue
            f.beam("wood", (x, eaves - 0.1, s * (d / 2 + 0.2)), (x, eaves + rise, 0), 0.16, 0.2, ends=False)
    if places:
        f.beam("wood", (places[0] - 0.3, eaves + rise, 0), (places[-1] + 0.3, eaves + rise, 0), 0.18, 0.22)


def roof_piece(f, x0, x1, d, eaves, rise, side, ragged=0.5):
    """A stretch of tiles still on, its edges gone in bites."""
    r, half = f.r, d / 2 + 0.35
    n = 4
    left = [(x0 + ragged * r.random() * (1 if k % 2 else 0.2), k / n) for k in range(n + 1)]
    right = [(x1 - ragged * r.random() * (1 if k % 2 else 0.2), k / n) for k in range(n + 1)]

    def at(x, t, lift):
        return (x, eaves - 0.18 + rise * t * 1.03 + lift, side * half * (1 - t))

    line = [*right, *reversed(left)]
    m = len(line)
    v = [at(x, t, 0.12) for x, t in line] + [at(x, t, 0) for x, t in line]
    top, under = [], []
    for k in range(n):
        q = (k, k + 1, m - 2 - k, m - 1 - k)
        q = q if side > 0 else tuple(reversed(q))
        top.append(q)
        under.append(tuple(m + i for i in reversed(q)))
    rim = [(i, m + i, m + (i + 1) % m, (i + 1) % m) for i in range(m)]
    rim = rim if side > 0 else [tuple(reversed(q)) for q in rim]
    f.emit("roof", v, [*top, *under, *rim], [*[0.9 + 0.1 * (k % 2) for k in range(n)], *[0.5] * n, *[0.7] * m])


def chimney(f, x, z, foot, top, wide=0.9):
    f.box("wall", (x, foot, z), (wide, top - foot, 0.75), shade=0.92)
    f.box("wall", (x, top, z), (wide + 0.2, 0.22, 0.95), shade=1.0)


def cottage():
    """One gable and half its roof still up; the other end blown out."""
    f = Far(11)
    w, d, eaves, rise = 9.0, 6.0, 3.2, 3.2
    front = [(-3.5, -2.5, 1.0, 2.3), (-1.3, -0.3, 0.02, 2.2), (1.2, 2.2, 1.0, 2.3), (3.0, 3.8, 1.0, 2.3)]
    back = [(-2.8, -1.8, 1.0, 2.3), (0.4, 1.4, 1.0, 2.3)]

    def ruin(side, t):
        if side == "left":
            return 1
        if side == "right":
            return 0.34 + 0.2 * abs(t)
        x = t if side == "front" else -t
        return 1 if x < 0.15 else 1 - (x - 0.15) * (1.0 if side == "front" else 0.75)

    shell_walls(f, w, d, eaves, rise, ruin, front, back, [(-0.5, 0.5, 3.7, 4.7)])
    chimney(f, -w / 2 + 0.6, 0, 3, eaves + rise + 1.1)
    roof_piece(f, -w / 2 - 0.3, -0.6, d, eaves, rise, 1, 1.2)
    roof_piece(f, -w / 2 - 0.3, -2.2, d, eaves, rise, -1, 1.4)
    rafters(f, w, d, eaves, rise, [-0.9, -0.2, 0.6, 1.4], {(2, 1), (3, -1)})
    f.rubble((3.4, 0, 0.6), (4.6, 1.5, 5.2), 6)
    f.rubble((3.0, 0, 3.6), (3.4, 0.8, 2.2), 3, timbers=1)
    return f.parts


def farmhouse():
    """Two floors of brick, roofless, a shell hole through its front."""
    f = Far(12)
    w, d, eaves, rise = 11.0, 7.0, 5.8, 3.6
    front = [(x, x + 1.0, y, y + 1.5) for y in (0.9, 3.7) for x in (-4.6, -2.3, 1.5, 3.7)] + [(-0.55, 0.55, 0.02, 2.4)]
    back = [(x, x + 1.0, y, y + 1.5) for y in (0.9, 3.7) for x in (-4.0, -0.5, 2.9)]

    def ruin(side, t):
        if side == "front":
            return 1 - 0.62 * math.exp(-(((t - 0.52) / 0.24) ** 2)) - 0.1 * (t > 0.8)
        if side == "back":
            return 0.86 + 0.14 * math.cos(t * 5) - 0.3 * (t < -0.7)
        return 1 if side == "left" else 0.93 - 0.28 * max(0, t)

    shell_walls(f, w, d, eaves, rise, ruin, front, back, [(-0.5, 0.5, 3.7, 5.0), (-0.45, 0.45, 6.4, 7.4)], step=0.7)
    chimney(f, -w / 2 + 0.7, 0.2, 5, eaves + rise + 1.4, 1.1)
    # Joists of the upper floor, some hanging.
    for k, x in enumerate((-4.2, -3.0, -1.8, -0.6, 0.6, 1.8)):
        drop = 0 if k < 4 else 1.6 + 0.6 * (k - 4)
        f.beam("wood", (x, 3.1, -d / 2 + 0.4), (x + 0.1 * k, 3.1 - drop, d / 2 - 0.5), 0.16, 0.24, ends=False)
    rafters(f, w, d, eaves, rise, [-4.6, -3.7, -2.8], {(2, 1)})
    f.rubble((2.8, 0, d / 2 + 0.7), (5.0, 1.3, 3.0), 6)
    f.rubble((0.5, 0, 0), (7, 1.5, 4.4), 3)
    return f.parts


def barn():
    """A long brick barn: roof beams bare against the sky, one end down."""
    f = Far(13)
    w, d, eaves, rise = 15.0, 7.4, 4.0, 4.0
    front = [(-6.3, -5.6, 1.6, 2.6), (-3.9, -1.0, 0.02, 3.3), (1.0, 1.7, 1.6, 2.6), (3.3, 4.0, 1.6, 2.6), (5.6, 6.3, 1.6, 2.6)]

    def ruin(side, t):
        x = -t if side == "back" else t
        if side == "right":
            return 0.3 + 0.12 * math.cos(t * 7)
        if side == "left":
            return 1
        return 1 if x < 0.35 else max(0.3, 1 - (x - 0.35) * 1.3)

    shell_walls(f, w, d, eaves, rise, ruin, front, [o for o in front if o[1] - o[0] < 1], [(-0.4, 0.4, 5.2, 6.1)])
    rafters(f, w, d, eaves, rise, [-6.6, -5.4, -4.2, -3.0, -1.8, -0.6, 0.6, 1.8], {(5, 1), (7, 1), (7, -1), (3, -1)})
    roof_piece(f, -w / 2 - 0.3, -3.4, d, eaves, rise, -1, 1.6)
    roof_piece(f, -w / 2 - 0.3, -5.2, d, eaves, rise, 1, 1.0)
    f.rubble((5.6, 0, 0), (5.4, 1.5, 6.6), 7, timbers=4)
    return f.parts


def stump_wall():
    """All that a direct hit leaves: two corners and a chimney over a heap."""
    f = Far(14)
    w, d = 8.0, 6.0
    holes = [(-3.0, -2.0, 0.9, 2.2), (1.4, 2.4, 0.9, 2.2)]

    def ruin(side, t):
        x = t if side == "front" else -t
        if side == "front":
            return 0.9 * max(0.16, abs(x) ** 1.5 if x < 0 else 0.42 * x)
        if side == "back":
            return max(0.2, 0.85 * x**2 if x > 0 else 0.3)
        return 0.62 - 0.3 * t if side == "left" else 0.55 + 0.35 * t

    shell_walls(f, w, d, 4.6, 0.0, ruin, holes, holes)
    chimney(f, 0.8, -d / 2 + 0.7, 0, 6.4, 1.3)
    f.box("dark", (0.8, 0.1, -d / 2 + 1.09), (0.8, 1.0, 0.04), top=0.4)
    f.rubble((0.2, 0, 0.4), (7.4, 1.5, 5.6), 8, timbers=4)
    return f.parts


def church():
    """A village church: roofless nave with its pointed lights, the choir's gable, and a tower torn open."""
    f = Far(15)
    w, d, eaves, rise = 17.0, 8.6, 6.4, 5.0
    lights = [(-7.2 + k * 3.3, -5.6 + k * 3.3, 1.9, 5.3) for k in range(5)]

    def ruin(side, t):
        x = t if side == "front" else -t
        if side == "right":
            return 1
        if side == "left":
            return 0.5
        return 1 - 0.5 * math.exp(-(((x + 0.2) / 0.22) ** 2)) if side == "front" else 0.96 - 0.35 * max(0, -x)

    shell_walls(f, w, d, eaves, rise, ruin, lights, lights, [(-1.5, 1.5, 2.6, 8.6)], kind="pointed", thick=0.7, step=0.9)
    for s in (1, -1):
        for k in range(6):
            x = -8.1 + k * 3.24
            if s > 0 and k in (2,):
                continue
            f.box("wall", (x, 0, s * (d / 2 + 0.45)), (0.8, 4.4, 1.0), shade=0.9)
            f.flat("trim", [(x - 0.4, 4.4, s * (d / 2 + 0.95)), (x + 0.4, 4.4, s * (d / 2 + 0.95)), (x + 0.4, 5.4, s * d / 2), (x - 0.4, 5.4, s * d / 2)][:: s], 1.0)
    # The tower at the west end. Two of its corners stand to the height of the bells.
    side, high = 5.4, 17.5
    x0 = -w / 2 - side / 2 + 0.3
    for k, (yaw, ends) in enumerate(((0, (0.55, 1.0)), (math.pi / 2, (1.0, 0.8)), (math.pi, (0.8, 0.35)), (-math.pi / 2, (0.35, 0.55)))):

        # Two walls run through at the corners, the other two stand between them.
        half = side / 2 - (0.7 if k % 2 else 0)

        def height(u, ends=ends):
            t = u / side + 0.5
            sag = 0.32 * math.sin(math.pi * t) ** 0.8
            return high * (ends[0] * (1 - t) + ends[1] * t) * (1 - sag)

        openings = [(-0.6, 0.6, 2.4 if k else 0.02, 5.0 if k else 3.8), (-0.75, 0.75, 7.0, 10.0)]
        top, whole = f.crumble(-half, half, height, openings, step=0.7, jag=0.9)
        n = (math.sin(yaw), math.cos(yaw))
        f.panel("wall", [(-half, 0), (half, 0), *top], [window(o, "pointed") for o in whole], 0.7, (x0 + n[0] * side / 2, 0, n[1] * side / 2), yaw, foot=0.18)
        with f.at(x0, 0, 0, yaw=yaw):
            f.box("trim", (0, 6.0, side / 2 + 0.06), (side + 0.3, 0.3, 0.2))
    f.rubble((-3.2, 0, d / 2 + 1.2), (6.0, 1.7, 3.6), 7, timbers=1)
    f.rubble((x0 - 1.6, 0, 3.2), (5.4, 2.0, 4.6), 7, timbers=1)
    f.rubble((0, 0, 0), (14, 1.5, 6), 4, timbers=4)
    return f.parts


def chateau():
    """A country house burnt out: two floors of tall windows, a corner tower with half its cap, chimneys over nothing."""
    f = Far(16)
    w, d, eaves = 26.0, 9.0, 8.4
    cols = [-11.6 + k * 2.9 for k in range(9)]
    front = [(x - 0.65, x + 0.65, y, y + h) for y, h in ((1.0, 2.5), (4.9, 2.3)) for x in cols if not (y < 2 and abs(x) < 0.2)] + [(-1.0, 1.0, 0.02, 3.5)]

    def ruin(side, t):
        x = t if side == "front" else -t
        if side in ("front", "back"):
            return 1 - 0.55 * math.exp(-(((x - (0.42 if side == "front" else 0.1)) / 0.13) ** 2)) - 0.12 * math.exp(-(((x + 0.35) / 0.08) ** 2))
        return 1 if side == "right" else 0.7

    shell_walls(f, w, d, eaves, 3.4, ruin, front, [o for o in front if o[3] - o[2] < 3], (), step=0.9)
    for s in (1, -1):
        for a, b in ((-13.1, 2.4), (8.2, 13.1)):
            f.box("trim", ((a + b) / 2, 4.1, s * (d / 2 + 0.06)), (b - a, 0.28, 0.2))
    # The middle bay's own gable over the door.
    f.panel("wall", [(-2.4, 8.0), (2.4, 8.0), (2.4, 9.2), (1.2, 10.6), (0.3, 11.3), (-0.6, 10.7), (-1.0, 10.9), (-2.4, 9.2)], [window((-0.5, 0.5, 8.9, 10.0), "round")], 0.5, (0, 0, d / 2 + 0.1))
    for x, top in ((-9.6, 12.6), (-4.4, 11.4), (4.8, 12.9), (10.4, 12.0)):
        chimney(f, x, 0.4 if x > 0 else -0.8, 6.0, top, 1.5)
    # What is left of a slate roof at the good end.
    roof_piece(f, 8.6, 13.3, d, eaves, 3.6, 1, 1.4)
    roof_piece(f, 6.8, 13.3, d, eaves, 3.6, -1, 1.8)
    rafters(f, w, d, eaves, 3.6, [-12, -10.6, -9.2, -7.8, 5.6, 7.0, 8.4], {(2, 1), (3, 1), (4, 1), (0, -1)})
    # The round tower on the corner.
    rings = [(0, 2.7, 0.8), (1.5, 2.6, 1), (8.8, 2.6, 1), (8.8, 2.9, 1), (9.3, 2.9, 1)]
    f.lathe("wall", rings, 10, (-w / 2 - 0.4, 0, d / 2 - 0.4), cap=False)
    with f.at(-w / 2 - 0.4, 9.3, d / 2 - 0.4):
        v = [(math.cos(k * 0.6283) * 3.1, 0, math.sin(k * 0.6283) * 3.1) for k in range(10)] + [(0.0, 5.6, 0.0)]
        keep = [k for k in range(10) if k not in (1, 2, 3)]
        f.emit("roof", v, [(k, 10, (k + 1) % 10) for k in keep], [0.95] * 7)
        f.emit("roof", v, [((k + 1) % 10, 10, k) for k in keep], [0.45] * 7)
        for k in (2, 3):
            f.beam("wood", v[k], (0, 5.6, 0), 0.2, ends=False)
    for y in (2.0, 5.6):
        for a in (0.9, 2.0, 3.1):
            f.box("dark", (-w / 2 - 0.4 + math.cos(a) * 2.6, y, d / 2 - 0.4 + math.sin(a) * 2.6), (0.7, 1.7, 0.12), yaw=math.pi / 2 - a)
    f.rubble((5.6, 0, d / 2 + 1.2), (6.0, 1.8, 3.6), 8)
    f.rubble((0, 0, 0), (20, 1.8, 6), 4, timbers=5)
    return f.parts


def mill():
    """A Flemish tower mill, burnt: cap askew, two sails whole and two broken off."""
    f = Far(17)
    f.lathe("wall", [(0, 3.1, 0.75), (1.6, 2.95, 1), (6.0, 2.45, 1), (10.4, 2.0, 1), (10.4, 2.25, 1), (10.8, 2.25, 1)], 12, ruffle=0.02)
    for y, a in ((0, 1.57), (3.6, 1.2), (3.6, 2.9), (6.6, 1.57), (6.6, 0.2)):
        r = 3.05 - y * 0.11
        f.box("dark", (math.cos(a) * r, y, math.sin(a) * r), (1.2 if y == 0 else 0.75, 2.3 if y == 0 else 1.2, 0.2), yaw=math.pi / 2 - a, tip=-0.1)
    # The hole a shell made on its way through.
    f.lathe("dark", [(0, 1.0), (0.12, 0.8)], 7, (-2.1, 8.2, 1.1), ruffle=0.5, tip=1.5, yaw=-1.1)
    f.lathe("roof", [(0, 2.35, 0.8), (1.0, 2.1, 0.95), (2.1, 1.1, 1), (2.5, 0.1, 1)], 10, (0.15, 10.75, 0.1), tip=0.1, roll=-0.12)
    hub = (0.1, 11.6, 2.9)
    f.beam("wood", (0.1, 11.7, 0.5), hub, 0.45)
    for k, (long, cloth) in enumerate(((9.2, True), (3.6, False), (8.6, False), (5.2, True))):
        a = 0.62 + k * math.pi / 2
        out, side = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))

        def on(t, s, out=out, side=side):
            return (hub[0] + out[0] * t + side[0] * s, hub[1] + out[1] * t + side[1] * s, hub[2] + 0.12)

        f.beam("wood", on(0.2, 0), on(long, 0), 0.28, ends=False)
        for s in (0.8, 1.6):
            f.beam("wood", on(1.8, s), on(long - (0.2 if long > 8 else 1.1 * s), s), 0.1, ends=False)
        n = int((long - 1.8) / 0.9)
        for j in range(n + 1):
            f.beam("wood", on(1.8 + j * 0.9, 0), on(1.8 + j * 0.9, 1.6 if long > 8 or j < n - 1 else 0.7), 0.09, ends=False)
        if cloth:
            tear = [(2.0, 0.1), (long * 0.62, 0.1), (long * 0.55, 0.9), (long * 0.7, 1.55), (2.0, 1.5)]
            v = [on(*p) for p in tear]
            f.emit("cloth", v, [tuple(range(5))], [0.95])
            f.emit("cloth", v, [tuple(reversed(range(5)))], [0.75])
    f.beam("wood", (0.4, 10.9, -1.9), (0.9, 1.4, -5.8), 0.26)
    f.rubble((-3.0, 0, 1.6), (4.4, 1.3, 3.8), 5)
    return f.parts


def pole(broken):
    """A telegraph pole: two arms with their white pots, or snapped and hanging in its wires."""
    f = Far(18 + broken)
    top = 6.6
    if broken:
        f.beam("wood", (0, -0.3, 0), (0.12, 2.9, 0.05), 0.24)
        a, b = (0.3, 2.9, 0.1), (3.4, 0.5, 0.7)
        f.beam("wood", a, b, 0.2)
        for t in (0.72, 0.88):
            c = [a[k] + (b[k] - a[k]) * t for k in range(3)]
            f.beam("wood", (c[0], c[1], c[2] - 0.8), (c[0], c[1] + 0.1, c[2] + 0.8), 0.13)
        return f.parts
    f.lathe("wood", [(-0.3, 0.15), (top, 0.1)], 6)
    for y, long in ((5.42, 0.8), (4.85, 0.8)):
        f.beam("wood", (0.12, y, -long), (0.12, y, long), 0.12, 0.14)
        for z in (-0.65, -0.28, 0.28, 0.65):
            f.lathe("trim", [(0, 0.05), (0.2, 0.06)], 4, (0.12, y + 0.07, z))
    f.beam("wood", (0.08, 4.2, 0), (0.12, 4.85, 0.55), 0.07, ends=False)
    f.beam("wood", (0.08, 4.2, 0), (0.12, 4.85, -0.55), 0.07, ends=False)
    return f.parts


def trunk(i):
    """A tree after a barrage: one metre tall in the game's hands, to be stretched. Torn off aslant, with the stubs of its boughs."""
    f = Far(30 + i)
    r = f.r
    sides, lean, split = 7, r.random() * 6.28, r.random() * 6.28
    girth = 0.034
    levels = [(-0.03, 1.5), (0.03, 1.12), (0.3, 0.92), (0.6, 0.74), (0.84, 0.6)]

    def middle(t):
        b = 0.05 * math.sin(t * 3 + i)
        return math.cos(lean) * b, math.sin(lean) * b

    v, faces, s = [], [], []
    for t, k in levels:
        cx, cz = middle(t)
        for j in range(sides):
            a = 6.283185 * j / sides
            q = girth * k * (1 + 0.16 * rough(j * 1.7, t * 5, i))
            v.append((cx + math.cos(a) * q, t, cz + math.sin(a) * q))
    cx, cz = middle(1)
    for j in range(sides):
        a = 6.283185 * j / sides
        tall = 0.86 + 0.16 * max(0, math.cos(a - split)) ** 1.4 + 0.03 * (j % 2)
        v.append((cx + math.cos(a) * girth * 0.42, tall, cz + math.sin(a) * girth * 0.42))
    for k in range(len(levels)):
        for j in range(sides):
            a, b = k * sides + j, k * sides + (j + 1) % sides
            faces.append((a, a + sides, b + sides, b))
            s.append(0.7 + 0.06 * k + 0.12 * rough(j * 2.1, k, i))
    f.emit("wood", v, faces, s)
    last = len(levels) * sides
    f.emit("heart", [v[last + j] for j in range(sides)] + [(cx, 0.84, cz)], [(j, sides, (j + 1) % sides) for j in range(sides)], [0.9] * sides)
    for k in range((3, 4, 5, 2)[i]):
        a = k * 2.4 + i
        y = 0.38 + 0.44 * k / 4 + 0.05 * r.random()
        cx, cz = middle(y)
        long = (0.1 + 0.13 * r.random()) * (1.2 - y * 0.5)
        out = (math.cos(a), math.sin(a))
        elbow = (cx + out[0] * long * 0.6, y + long * 0.25, cz + out[1] * long * 0.6)
        f.beam("wood", (cx, y, cz), elbow, 0.022, ends=False, shade=0.9)
        f.beam("wood", elbow, (elbow[0] + out[0] * long * 0.3, elbow[1] + long * (0.5 + 0.5 * r.random()), elbow[2] + out[1] * long * 0.3), 0.013, ends=False, shade=0.9)
    return f.parts


def wagon():
    """A supply wagon caught on the road: one wheel off, its load spilt."""
    f = Far(41)
    with f.at(0, 0.0, 0, roll=0.16, tip=-0.05):
        f.box("wood", (0, 0.75, 0), (1.7, 0.18, 3.6), bottom=True)
        for x in (-0.85, 0.85):
            f.box("wood", (x, 0.9, 0), (0.08, 0.55, 3.6))
        f.box("wood", (0, 0.9, 1.78), (1.7, 0.55, 0.08))
        for z in (-1.3, 1.1):
            f.beam("wood", (-1.0, 0.62, z), (1.0, 0.62, z), 0.14)
        for z in (-1.4, -0.45, 0.5, 1.4):
            for x in (-0.87, 0.87):
                f.beam("wood", (x, 1.4, z), (x * 0.95, 2.2, z), 0.06, ends=False)
            f.beam("wood", (-0.83, 2.2, z), (0.83, 2.2, z), 0.06, ends=False)
        f.flat("cloth", [(-0.9, 2.2, 0.4), (-0.9, 2.2, 1.6), (0.0, 2.36, 1.5), (0.0, 2.3, 0.5)][::-1], 0.95)
        f.flat("cloth", [(-0.93, 1.3, 0.5), (-0.93, 1.45, 1.6), (-0.9, 2.2, 1.6), (-0.9, 2.2, 0.4)], 0.8)
        f.beam("wood", (0, 0.6, -1.8), (0.3, 0.15, -4.4), 0.13)
    wheel(f, (-1.02, 0.6, -1.3), 0.6, math.pi / 2, 0.1)
    wheel(f, (-1.05, 0.66, 1.1), 0.7, math.pi / 2, 0.1)
    wheel(f, (1.0, 0.55, -1.3), 0.6, math.pi / 2, 0.2)
    wheel(f, (2.3, 0.1, 1.5), 0.7, 0.3, 1.45)
    for x, z, y in ((1.8, 0.2, 0.3), (2.4, -0.5, 1.2), (1.6, -0.9, 2.0)):
        f.box("trim", (x, 0, z), (0.7, 0.45, 0.5), yaw=y, tip=0.1)
    return f.parts


def wheel(f, at, r, yaw, tip, spokes=8):
    """A cart's wheel: rim, spokes and hub, its axle along its own z."""
    n = 10
    with f.at(*at, yaw=yaw, tip=tip):
        v, faces, s = [], [], []
        for k in range(n):
            a = 6.283185 * k / n
            for q, z in ((r, 0.05), (r, -0.05), (r - 0.13, -0.05), (r - 0.13, 0.05)):
                v.append((math.cos(a) * q, math.sin(a) * q, z))
        for k in range(n):
            a, b = 4 * k, 4 * ((k + 1) % n)
            for i in range(4):
                j = (i + 1) % 4
                faces.append((a + i, a + j, b + j, b + i))
                s.append(0.85 if i % 2 else 1)
        f.emit("wood", v, faces, s)
        for k in range(spokes // 2):
            a = math.pi * k / (spokes // 2)
            q = r - 0.08
            f.beam("wood", (-math.cos(a) * q, -math.sin(a) * q, 0), (math.cos(a) * q, math.sin(a) * q, 0), 0.07, ends=False)
        f.box("wood", (0, -0.12, 0), (0.24, 0.24, 0.3))


def bank():
    """A stretch of parapet seen from afar: 3.6 m of thrown-up earth along x, bags along its crest."""
    f = Far(42)
    n = 5
    xs = [-1.85 + 3.7 * k / (n - 1) for k in range(n)]
    lines = [(-0.95, -0.15), (-0.4, 0.3), (0.0, 0.42), (0.42, 0.3), (1.0, -0.15)]
    v = [(x, y + (0.07 * rough(k * 1.7, j, 5) if 0 < j < 4 else 0), z + 0.12 * rough(k, j * 1.3, 8)) for k, x in enumerate(xs) for j, (z, y) in enumerate(lines)]
    faces, s = [], []
    for k in range(n - 1):
        for j in range(4):
            a = k * 5 + j
            faces.append((a, a + 1, a + 6, a + 5))
            s.append((0.72, 0.95, 1.0, 0.8)[j] + 0.08 * rough(k * 2.3, j, 3))
    f.emit("earth", v, [tuple(reversed(q)) for q in faces], s)
    for k in range(5):
        x = -1.5 + k * 0.75
        with f.at(x, 0.32 + 0.05 * rough(k, 1, 9), 0.05 * (k % 2), yaw=0.15 * rough(k * 3, 2, 4)):
            f.lathe("cloth", [(-0.36, 0.09, 0.8), (-0.22, 0.17, 0.95), (0.22, 0.17, 1), (0.36, 0.09, 0.8)], 5, roll=math.pi / 2, cap=False)
    return f.parts


def ridge():
    """The same stretch where nobody comes near it: only its crest, uneven against the sky. There are hundreds, so each face counts."""
    f = Far(43)
    n = 4
    v = [
        (-1.85 + 3.7 * k / (n - 1), y + (0.1 * rough(k * 1.7, 1, 5) if j == 1 else 0), z)
        for k in range(n)
        for j, (z, y) in enumerate([(-0.95, -0.15), (0.0, 0.47), (1.0, -0.15)])
    ]
    faces = [(k * 3 + j + 3, k * 3 + j + 4, k * 3 + j + 1, k * 3 + j) for k in range(n - 1) for j in range(2)]
    f.emit("earth", v, faces, [0.78 + 0.14 * j + 0.08 * rough(k * 2.3, j, 3) for k in range(n - 1) for j in range(2)])
    return f.parts


def build():
    out = {"cottage": cottage(), "farmhouse": farmhouse(), "barn": barn(), "stub": stump_wall(), "church": church(), "chateau": chateau(), "mill": mill()}
    out["pole_0"], out["pole_1"] = pole(False), pole(True)
    for i in range(4):
        out[f"trunk_{i}"] = trunk(i)
    out["wagon"], out["bank"], out["ridge"] = wagon(), bank(), ridge()
    return out
