"""Shared by art/skyline_*.py. What stands on the horizon of the great battlefields, each on its own map:
the wreck of the Cloth Hall at Ypres, the roofless basilica of Saint-Quentin,
Mons on its hill, and Fort Douaumont. src/skylines.ts says where.

They are drawn past the end of the fog in one colour a step darker than the
sky, with no light falling on them. So all that tells a tower from the wall
behind it is painted here: how light each part is, and its outline. A front
looks along +z; x runs along it. Feet go 6 m down, for the hill."""
import math

from far_kit import Far, rough, window

FOOT = -6


def tracery(f, o, z, shade=0.8):
    """Two lights and a ring in a tall pointed window, seen against the sky."""
    a, b, low, high = o
    mid, half = (a + b) / 2, (b - a) / 2
    spring = high - half * 1.732
    f.box("wall", (mid, low, z), (0.42, spring - low + half * 0.3, 0.5), shade=shade)
    n = 8
    r = half * 0.5
    y = spring + half * 0.62
    for k in range(n):
        p, q = 6.2832 * k / n, 6.2832 * (k + 1) / n
        f.beam("wall", (mid + math.cos(p) * r, y + math.sin(p) * r, z), (mid + math.cos(q) * r, y + math.sin(q) * r, z), 0.34, shade=shade, ends=False)


def pinnacle(f, x, y, z, w=1.4, h=5.0, shade=0.95):
    f.box("wall", (x, y, z), (w, h * 0.45, w), shade=shade)
    f.lathe("wall", [(h * 0.45, w * 0.62, 0.8 * shade), (h, 0.05, shade)], 4, (x, y, z), cap=False, yaw=math.pi / 4)


def cloth_hall():
    f = Far(131)
    # The long front, its upper wall going down to the left where the shells came from.
    for x0, x1 in ((-46, -6.6), (6.6, 46)):
        n = 8
        step = (x1 - x0) / n
        holes = []
        for k in range(n):
            c = x0 + step * (k + 0.5)
            holes += [(c - 1.35, c + 1.35, 1.0, 6.8), (c - 1.35, c + 1.35, 9.2, 13.6)]

        def height(u):
            wreck = min(1, max(0, (-u - 12) / 26))
            return 17.6 - wreck * 7.5 - 3.4 * abs(rough(u * 0.21, 2, 5))

        top, whole = f.crumble(x0, x1, height, holes, step=1.7, jag=1.6, course=0.5)
        f.panel("wall", [(x0, FOOT), (x1, FOOT), *top], [window(o, "pointed") for o in whole], 1.6, foot=0.1)
        for o in whole:
            if o[2] > 5 and f.r.random() > 0.35:
                f.box("wall", ((o[0] + o[1]) / 2, o[2], -0.8), (0.3, o[3] - o[2] - 0.9, 0.4), shade=0.75)
        for k in range(n + 1):
            x = x0 + step * k
            f.box("trim", (x, FOOT, 0.4), (0.8, 6 + min(8.3, height(x) - 0.6), 0.9), shade=0.92)
        # The back wall, seen through the front's windows here and there.
        back, _ = f.crumble(x0, x1, lambda u: 6 + 5.5 * abs(rough(u * 0.16, 9, 5)), (), step=2.2, jag=1.5, course=0.5)
        f.panel("roof", [(x0, FOOT), (x1, FOOT), *back], [], 1, (0, 0, -13), shade=0.95)
    # A turret still up at the right-hand corner.
    f.lathe("wall", [(FOOT, 2.0, 0.85), (17.5, 2.0, 0.9), (17.8, 2.5, 1), (19, 2.5, 1), (19, 2.1, 0.85), (22, 2.0, 0.9)], 8, (47, 0, -1))
    for k in range(3):
        f.box("wall", (46.1 + k * 0.9, 21.8, -0.4 - k * 0.5), (0.9, (2.8, 1.6, 0.7)[k], 0.8), shade=0.95)
    # The belfry: its top torn open, two corners standing.
    w = 7.2
    for k, tall in ((0, (39, 34, 47)), (1, (47, 38, 42)), (2, (42, 33, 36)), (3, (36, 35, 39))):
        with f.at(0, 0, -6, yaw=k * math.pi / 2):
            holes = [(-4.2, -1.1, 19, 30), (1.1, 4.2, 19, 30)]

            def crown(u, a=tall):
                t = (u + w) / (2 * w)
                return (a[0] if t < 0.24 else a[1] + 2.5 * rough(u, k, 3) if t < 0.76 else a[2])

            top, whole = f.crumble(-w, w, crown, holes, step=1.5, jag=1.4, course=0.6)
            f.panel("wall", [(-w, FOOT), (w, FOOT), *top], [window(o, "pointed") for o in whole], 1.8, (0, 0, w), shade=(1.0, 0.78, 0.8, 0.82)[k], rim=True)
            if k in (0, 1, 3):
                for o in whole:
                    tracery(f, o, w - 0.9)
                for y in (8.5, 17.2, 32.3):
                    f.box("trim", (0, y, w), (2 * w + 0.9, 0.7, 0.9), shade=0.98)
            f.box("trim", (w, FOOT, w), (1.9, 34, 1.9), shade=0.94)
    f.rubble((-22, 0, 4), (16, 3.4, 7), 7)
    f.rubble((12, 0, 5), (12, 2.6, 6), 5)
    # St Martin's behind: a gable with its great window, and the stump of the tower.
    with f.at(-69, 0, -15):
        top, _ = f.crumble(-9.5, 9.5, lambda u: 25.5 - abs(u) * 1.25 if u > -4 else 13, (), step=1.3, jag=0.9, course=0.5)
        f.panel("roof", [(-9.5, FOOT), (9.5, FOOT), *top], [window((-3.7, 3.7, 4.5, 17.4), "pointed")], 1.6, shade=1.05)
        f.beam("roof", (0, 4.5, -0.8), (0, 12.2, -0.8), 0.4, shade=0.95)
        for s in (-1, 1):
            f.box("roof", (s * 7.4, FOOT, 0.8), (1.7, 19 if s > 0 else 14, 2.2), shade=0.98)
        top, _ = f.crumble(-1, 26, lambda u: 11 - u * 0.12, (), step=2.4, jag=2.4)
        f.panel("roof", [(-1, FOOT), (26, FOOT), *top], [window((u - 1.2, u + 1.2, 2.5, 8), "pointed") for u in (12, 17)], 1.2, (0, 0, -3), shade=0.95)
    with f.at(-53, 0, -15):
        for k in range(4):
            with f.at(0, 0, 0, yaw=k * math.pi / 2):
                top, _ = f.crumble(-6, 6, lambda u: 25 + 5 * rough(u * 0.3, k * 3, 8) + (3 if u > 3 else 0), (), step=1.7, jag=2)
                f.panel("roof", [(-6, FOOT), (6, FOOT), *top], [window((-3.4, -0.8, 13, 21), "pointed"), window((0.8, 3.4, 13, 21), "pointed")], 1.6, (0, 0, 6), shade=1.02 - 0.12 * (k % 2))
                f.box("roof", (6, FOOT, 6), (1.8, 26, 1.8), shade=0.96)
    return f.parts


def basilica():
    f = Far(132)
    nave = lambda u: 35.5 - 1.2 * abs(rough(u * 0.3, 1, 4)) - (max(0, u - 30) * 0.45)  # noqa: E731
    n, x0, step = 14, -38.0, 6.15
    # Two walls, one behind the other, open to the sky from end to end.
    for z, shade, role, thin in ((0, 1.0, "wall", False), (-15, 0.98, "roof", True)):
        for a, b in ((0, 6), (8, n)):
            ua, ub = x0 + a * step, x0 + b * step
            holes = []
            for k in range(a, b):
                c = x0 + step * (k + 0.5)
                holes += [(c - 1.9, c + 1.9, 4.5, 17.2), (c - 1.9, c + 1.9, 21.5, 31.6)]
            top, whole = f.crumble(ua, ub, nave, holes, step=2.0, jag=1.0, course=0.5)
            f.panel(role, [(ua, FOOT), (ub, FOOT), *top], [window(o, "pointed") for o in whole], 1.5, (0, 0, z), shade=shade)
            for o in whole:
                if not thin and f.r.random() > 0.25:
                    tracery(f, o, z - 0.7)
        if not thin:
            f.box("trim", (x0 + 3 * step, 19.2, 0.1), (6 * step, 0.7, 0.8))
            f.box("trim", (x0 + 11 * step, 19.2, 0.1), (6 * step, 0.7, 0.8))
    # Buttresses standing clear of the wall, a flying arch to each, a pinnacle on each.
    for k in range(n + 1):
        if k in (7,):
            continue
        x = x0 + step * k
        out = 5.6
        f.box("wall", (x, FOOT, out), (1.5, 6 + 19, 2.6), shade=0.86)
        f.box("trim", (x, 19, out), (1.8, 0.6, 2.9))
        if not (k in (10, 13)):
            pinnacle(f, x, 19.5, out, 1.4, 6.5)
        f.beam("wall", (x, 22, out - 0.6), (x, 28.5, 0.2), 0.8, 1.2, shade=0.8, ends=False)
        if nave(x) > 32:
            pinnacle(f, x, 34.0, 0, 1.5, 6.0, 0.9)
    # The transept: a tall gable between two turrets, the rose shot out of it.
    with f.at(x0 + 7 * step, 0, 6.6):
        ring = [(4.1 * math.cos(-t * 6.2832 / 16), 29 + 4.1 * math.sin(-t * 6.2832 / 16)) for t in range(16)]
        lights = [window((c - 1.35, c + 1.35, 5, 20), "pointed") for c in (-2.3, 2.3)]
        gable = [(6.6, FOOT), (6.6, 35), (4.2, 39.2), (3.6, 38.2), (2.6, 42), (0, 47), (-6.6, 35), (-6.6, FOOT)]
        f.panel("wall", gable, [ring, *lights], 1.8, shade=1.06)
        for k in range(8):
            if k in (1, 2, 6):
                continue
            a = k * 6.2832 / 8 + 0.2
            f.beam("wall", (math.cos(a) * 1.0, 29 + math.sin(a) * 1.0, -0.9), (math.cos(a) * 4.2, 29 + math.sin(a) * 4.2, -0.9), 0.3, shade=0.8, ends=False)
        for s in (-1, 1):
            f.lathe("wall", [(FOOT, 1.7, 0.84), (37, 1.6, 0.94), (37.3, 2.0, 1), (38, 2.0, 1), (38, 1.5, 0.84), (45 if s < 0 else 40.5, 0.1 if s < 0 else 1.2, 1)], 8, (s * 7.4, 0, -0.4))
            f.panel("wall", [(-6.6, FOOT), (0, FOOT), (0, 34), (-6.6, 34.6)] if s > 0 else [(0, FOOT), (6.6, FOOT), (6.6, 34), (0, 34.6)], [], 1.2, (s * 7.0, 0, 0 if s > 0 else 0), s * math.pi / 2, shade=0.78)
        f.box("trim", (0, 22.4, 0.3), (13, 0.7, 0.7))
    # The west tower, square and blunt, two of its corners torn.
    with f.at(-46.5, 0, -7):
        w = 8.0
        for k, ends in ((0, (59, 53)), (1, (53, 58)), (2, (58, 56)), (3, (56, 59))):
            with f.at(0, 0, 0, yaw=k * math.pi / 2):
                holes = [(-5, -1.5, 33, 47), (1.5, 5, 33, 47)]
                top, whole = f.crumble(-w, w, lambda u, e=ends: (e[0] if u < -5 else e[1] if u > 5 else 51.5 + 1.5 * rough(u, 3, 2)), holes, step=1.8, jag=1.3, course=0.6)
                f.panel("wall", [(-w, FOOT), (w, FOOT), *top], [window(o, "pointed") for o in whole] + ([window((-2.6, 2.6, 12, 26), "pointed")] if k == 0 else []), 1.9, (0, 0, w), shade=(1.0, 0.76, 0.8, 0.8)[k])
                for o in whole:
                    tracery(f, o, w - 1)
                for y in (10, 29.5, 49):
                    f.box("trim", (0, y, w + 0.1), (2 * w + 0.8, 0.8, 0.9))
                f.box("trim", (w, FOOT, w), (2.6, 46, 2.6), shade=0.93)
    # The choir's round end, and the town at its feet.
    f.lathe("wall", [(FOOT, 8.2, 0.8), (18, 8.2, 0.92), (18.6, 8.7, 1), (19, 8.2, 0.9), (24, 8.0, 0.95)], 12, (49, 0, -7.4), ruffle=0.03)
    for k in range(27):
        x = -112 + k * 8.6 + 4 * rough(k * 2.3, 1, 6)
        long, h, z = 5.5 + 4 * f.r.random(), 5 + 4.5 * f.r.random(), 11 + 9 * f.r.random()
        small_house(f, x, z, long, h, f.r.random() < 0.55, "roof", 0.9)
    return f.parts


def small_house(f, x, z, long, h, ruined, role="roof", shade=1.0, foot=FOOT, stackd=True):
    """A roofline of a town, end on or side on: the cheapest house that still has a gable, a chimney and lights."""
    d = 6
    if f.r.random() < 0.5:
        peak = h + long * 0.55
        line = [(-long / 2, foot), (long / 2, foot), (long / 2, h), (0.0, peak), (-long / 2, h)]
        if ruined:
            line = [(-long / 2, foot), (long / 2, foot), (long / 2, h * 0.7), (long * 0.2, h * 0.75), (long * 0.12, peak * 0.93), (-long * 0.1, peak * 0.9), (-long / 2, h)]
        f.panel(role, line, [], d, (x, 0, z), shade=shade * 0.94, back=False)
        lights = ((-long / 4, h * 0.55), (long / 4, h * 0.55), (0, h))
    else:
        f.panel(role, [(-long / 2, foot), (long / 2, foot), (long / 2, h), (-long / 2, h)], [], d, (x, 0, z), shade=shade * 0.94, back=False)
        if ruined:
            for u in (-long * 0.38, long * 0.2):
                f.beam(role, (x + u, h, z - 0.3), (x + u + 0.2, h + 3, z - d / 2), 0.35, shade=shade * 0.7, ends=False)
        else:
            q = [(x - long / 2 - 0.2, h - 0.2, z + 0.3), (x + long / 2 + 0.2, h - 0.2, z + 0.3), (x + long / 2 + 0.2, h + 3.4, z - d / 2), (x - long / 2 - 0.2, h + 3.4, z - d / 2)]
            f.flat("dark", q, shade)
        lights = ((-long / 4, h * 0.6), (long / 4, h * 0.6))
    for u, y in lights:
        f.flat("dark", [(x + u - 0.45, y - 0.7, z + 0.05), (x + u + 0.45, y - 0.7, z + 0.05), (x + u + 0.45, y + 0.8, z + 0.05), (x + u - 0.45, y + 0.8, z + 0.05)], 0.72 * shade)
    if stackd and f.r.random() < 0.6:
        f.box(role, (x + long * 0.3, h, z - d / 2), (0.9, 5 + f.r.random(), 1), shade=shade * 0.85)


def mons():
    """The town whole in 1914: belfry, Sainte-Waudru, slate roofs down both slopes."""
    f = Far(133)
    hill = lambda u: 13 * math.exp(-((u / 62) ** 2))  # noqa: E731
    # Pit heaps and works chimneys of the Borinage.
    for at, h in ((128, 27), (92, 19), (-116, 31), (-158, 21)):
        f.lathe("trim", [(-4, h * 1.55, 0.86), (h * 0.5, h * 0.74, 0.93), (h * 0.92, h * 0.13, 0.98), (h, 0.6, 1)], 11, (at, 0, -34), ruffle=0.07)
    for x, h in ((104, 24), (74, 21), (-83, 26), (-92, 19), (-138, 23)):
        f.lathe("trim", [(-4, 1.5, 0.8), (h, 0.85, 0.92), (h, 1.15, 1), (h + 1.6, 1.15, 1)], 8, (x, 0, -20))
        f.box("trim", (x + 7, -4, -20), (12, 9, 6), shade=0.92)
    # Street behind street, the farther ones lighter.
    for row, (z, role, shade) in enumerate(((-9, "trim", 0.98), (0, "wall", 0.96), (9, "roof", 0.98))):
        for k in range(23):
            x = -92 + k * 8.1 + 4 * rough(k * 1.9, row, 7)
            long = 6.4 + 4 * f.r.random()
            base = hill(x) * (1 - row * 0.3)
            small_house(f, x, z, long, base + 5.5 + 3 * f.r.random(), False, role, shade, foot=-4)
    # Sainte-Waudru: a long high slate roof over buttressed aisles, a flèche, and the tower it never got.
    c = -38
    base = hill(c) + 1
    with f.at(c, base, -6):
        for s in (1,):
            f.panel("wall", [(-22, -16), (22, -16), (22, 14), (-22, 14)], [window((u - 1.3, u + 1.3, 5, 12.4), "pointed") for u in [-19.2 + 5.5 * k for k in range(8)]], 1.0, (0, 0, 5), back=False)
            f.flat("dark", [(-21, 4, 3.8), (21, 4, 3.8), (21, 13, 3.8), (-21, 13, 3.8)], 0.8)
        for k in range(9):
            u = -22 + 5.5 * k
            f.box("trim", (u, -16, 6.4), (1.1, 27, 2.6), shade=0.94)
            pinnacle(f, u, 11, 6.6, 1.0, 5.2, 1.0)
        q = [(-22.5, 14, 5.4), (22.5, 14, 5.4), (20, 24.6, 0), (-22.5, 24.6, 0)]
        f.flat("dark", q, 1.0)
        f.flat("dark", [(22.5, 14, 5.4), (22.5, 14, -5.4), (20, 24.6, 0)], 0.86)
        for k in range(14):
            f.box("trim", (-21.5 + 3.2 * k, 24.5, 0), (0.3, 0.8, 0.3))
        f.lathe("dark", [(24, 1.5, 0.85), (27, 1.3, 0.9), (27.2, 1.8, 1), (36, 0.05, 1)], 8, (-3, 0, 0), cap=False)
        f.box("wall", (26, -16, 0), (9, 39, 10), shade=0.94)
        for y in (6, 14, 22.6):
            f.box("trim", (26, y, 0), (9.8, 0.7, 10.8))
        for u in (24, 28):
            f.panel("dark", window((u - 1, u + 1, 15.4, 21.6), "pointed"), [], 0.1, (0, 0, 5.06), shade=0.75, back=False)
    # The belfry: a plain shaft, the bell stage, four bulbs at its corners and the great one.
    base = hill(0)
    with f.at(0, base, 2):
        f.box("wall", (0, -14, 0), (10, 45, 10), shade=1.0)
        for s in (-1, 1):
            f.box("trim", (s * 4.7, -14, 4.7), (1.3, 45, 1.3))
        for y in (8, 19, 31):
            f.box("trim", (0, y, 0), (11.2 if y == 31 else 10.6, 1.0, 11.2 if y == 31 else 10.6))
        for y in (11, 22):
            f.panel("dark", window((-0.8, 0.8, y, y + 4.6), "round"), [], 0.1, (0, 0, 5.06), shade=0.75, back=False)
        for k in range(4):
            with f.at(0, 0, 0, yaw=k * math.pi / 2):
                f.panel("wall", [(-4.7, 32), (4.7, 32), (4.7, 46), (-4.7, 46)], [window((-3, -1, 34.4, 43), "round"), window((1, 3, 34.4, 43), "round")], 1.2, (0, 0, 4.7), shade=1.0 if k == 0 else 0.8)
                f.box("trim", (4.6, 32, 4.6), (1.5, 14, 1.5))
        f.box("trim", (0, 46, 0), (11.4, 1.2, 11.4))

        def bulb(x, y, z, r):
            f.lathe("dark", [(0, r * 0.72, 0.9), (r * 1.1, r * 0.72, 1), (r * 1.25, r * 1.0, 0.8), (r * 1.7, r * 1.2, 0.95), (r * 2.2, r * 1.05, 1), (r * 2.8, r * 0.6, 1), (r * 3.4, r * 0.24, 1), (r * 5.0, 0.04, 1)], 10, (x, y, z), cap=False)

        for x in (-4.3, 4.3):
            for z in (-4.3, 4.3):
                bulb(x, 47, z, 1.25)
        f.lathe("wall", [(47, 3.0, 0.9), (50.5, 3.0, 1)], 8)
        bulb(0, 50, 0, 3.1)
        f.lathe("trim", [(57.4, 1.0, 0.85), (60, 1.0, 1)], 8, cap=False)
        bulb(0, 59.4, 0, 1.35)
    return f.parts


def douaumont():
    """The fort on its ridge: earth heaped over concrete, bitten all along by shells, with the steel standing out of it."""
    f = Far(134)
    # Its back, as three long mounds one before the other.
    n = 46
    for z, low, tall, role, shade in ((-14, 0, 1.0, "wall", 0.92), (0, 0, 0.86, "wall", 1.0), (14, 0, 0.44, "trim", 0.98)):
        v, faces, s = [], [], []
        for k in range(n + 1):
            u = -88 + 176 * k / n
            a = abs(u)
            rise = 15.5 if a < 46 else 15.5 - (a - 46) * 0.5 if a < 58 else 9.5 - (a - 58) * 0.42
            y = rise * tall - 1.7 * abs(rough(u * 0.23, z, 4)) - (1.6 if rough(u * 0.5, z + 3, 9) > 0.32 else 0)
            v += [(u, FOOT, z + 13), (u, y * 0.55, z + 7 + 1.5 * rough(u * 0.3, 1, z)), (u, y, z), (u, y - 1.5, z - 6)]
        for k in range(n):
            for j in range(3):
                a = k * 4 + j
                faces.append((a, a + 4, a + 5, a + 1))
                s.append(shade * (0.84, 1.0, 0.9)[j] * (0.96 + 0.1 * rough(k * 0.9, j, 5)))
        f.emit(role, v, faces, s)
    # The gorge casemates: a concrete face with its embrasures, broken at one end.
    with f.at(-3, 0, 17):
        holes = [[(u - 1.9, 5.6), (u + 1.9, 5.6), (u + 1.9, 8.8), (u - 1.9, 8.8)] for u in (-22.5, -13.5, -4.5, 4.5, 13.5)]
        top, _ = f.crumble(-28, 28, lambda u: 12.4 if u < 15 else 9.5 - (u - 15) * 0.3, (), step=2.4, jag=0.7)
        f.panel("trim", [(-28, FOOT), (28, FOOT), *top], holes, 2.5, shade=1.06, reveal=0.6)
        f.box("trim", (-6.5, 12.2, -0.4), (43, 0.8, 2.6))
        for u in (-27, -18, -9, 0, 9, 18):
            f.box("trim", (u, FOOT, 0.7), (1.5, 15, 1.8), shade=0.92)
        f.flat("dark", [(-25, 5, -2.6), (17, 5, -2.6), (17, 9.4, -2.6), (-25, 9.4, -2.6)], 0.8)
    f.rubble((21, 1, 22), (17, 5, 10), 8, role="trim", timbers=0)
    # Its steel: the 155 and the 75 raised in their turrets, and the observers' bells.
    for x, r, h, guns in ((-20, 5.4, 6.4, 2), (17, 3.8, 5.2, 2)):
        f.lathe("trim", [(10, r * 1.7, 0.8), (13.6, r * 1.5, 1), (14.2, r * 1.42, 1)], 14, (x, 0, 2))
        f.lathe("dark", [(13.8, r, 0.8), (13.8 + h * 0.5, r, 1), (13.8 + h * 0.56, r * 1.04, 1), (13.8 + h * 0.8, r * 0.78, 1), (13.8 + h, r * 0.2, 1)], 14, (x, 0, 2))
        for k in range(guns):
            f.beam("dark", (x + (k - 0.5) * 1.8, 13.8 + h * 0.34, 2 + r * 0.8), (x + (k - 0.5) * 1.8, 13.8 + h * 0.4, 2 + r + 2.4), 0.55, shade=0.7)
    for x in (-38, 34, 2):
        f.lathe("dark", [(11.5, 1.8, 0.8), (16.4, 1.7, 0.95), (17.6, 1.2, 1), (18.1, 0.2, 1)], 10, (x, 0, 2))
        f.box("dark", (x, 16.0, 3.7), (1.6, 0.35, 0.2), shade=0.5)
    for k in range(26):
        x = -80 + k * 6.3
        f.beam("dark", (x, 0.5 + 7 * (abs(x) < 50), 15), (x + rough(k, 1, 2), 3 + 7 * (abs(x) < 50), 15), 0.25, shade=0.8)
    return f.parts
