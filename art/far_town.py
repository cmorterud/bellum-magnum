"""The edge of Mons in August 1914, whole: brick terraces under slate and tile,
corner houses, and the collieries behind them. src/beyond-town.ts lays the streets.

A house's front looks along +z from z = depth / 2; its foot is 1.2 m down, for
the slope it may stand on."""
import math

from far_kit import Far, finish, window  # noqa: F401

FOOT = -1.2


def light(f, o, thick=0.28, shutters=False, bars=True):
    """A window in its opening: glass, its cross, a stone lintel and sill, and perhaps shutters."""
    a, b, low, high = o
    w, h, x, y = b - a, high - low, (a + b) / 2, (low + high) / 2
    f.flat("dark", [(a, low, -thick), (b, low, -thick), (b, high, -thick), (a, high, -thick)], 1.0)
    if bars:
        for c in ([(x - 0.05, low), (x + 0.05, low), (x + 0.05, high), (x - 0.05, high)], [(a, y + 0.18), (b, y + 0.18), (b, y + 0.3), (a, y + 0.3)]):
            f.flat("trim", [(u, v, -thick + 0.05) for u, v in c], 0.95)
    f.box("trim", (x, low - 0.16, 0.04), (w + 0.3, 0.16, 0.2))
    f.box("trim", (x, high, 0.0), (w + 0.3, 0.24, 0.1))
    if shutters:
        for s in (-1, 1):
            f.box("paint", (x + s * (w / 2 + 0.27), low, 0.03), (0.5, h, 0.08))


def slope(f, w, d, eaves, rise, over=0.25, end=0.15, role="roof"):
    """Two slopes with a little thickness, and the ridge."""
    half = d / 2 + over
    drop = rise * over / (d / 2)
    x = w / 2 + end
    for s in (1, -1):
        q = [(-x, eaves - drop, s * half), (x, eaves - drop, s * half), (x, eaves + rise, 0), (-x, eaves + rise, 0)]
        q = q if s > 0 else q[::-1]
        f.emit(role, q, [(0, 1, 2, 3)], [[0.86, 0.86, 1, 1] if s > 0 else [1, 1, 0.86, 0.86]])
        # The gutter's edge, and the verge at each end.
        g = [(-x, eaves - drop - 0.2, s * half), (x, eaves - drop - 0.2, s * half), (x, eaves - drop, s * half), (-x, eaves - drop, s * half)]
        f.flat("trim", g if s > 0 else g[::-1], 0.8)
        u = [(-x, eaves - drop - 0.2, s * half), (-x, eaves - 0.2, s * d / 2), (x, eaves - 0.2, s * d / 2), (x, eaves - drop - 0.2, s * half)]
        f.flat("trim", u if s > 0 else u[::-1], 0.5)
    f.beam("trim", (-x, eaves + rise + 0.02, 0), (x, eaves + rise + 0.02, 0), 0.26, 0.14, shade=0.8)


def stack(f, x, z, foot, top, pots=2):
    f.box("wall", (x, foot, z), (0.62, top - foot, 0.9), shade=0.95)
    f.box("trim", (x, top, z), (0.8, 0.14, 1.06))
    for k in range(pots):
        f.lathe("roof", [(0, 0.13), (0.5, 0.1)], 5, (x, top + 0.14, z + (k - (pots - 1) / 2) * 0.45))


def house(seed, w, d, floors, cols, door, back, shutters=False, dormers=(), stepped=False, rise=3.3, high=3.0):
    """A brick house: `cols` are its windows' middles, `door` the one that is a door below."""
    f = Far(seed)
    eaves = 0.5 + floors * high
    half = 0.5
    for yaw, middles, way in ((0, cols, door), (math.pi, back, None)):
        holes = []
        with f.at(0, 0, 0, yaw=yaw):
            for n in range(floors):
                for u in middles:
                    low = 0.5 + n * high
                    if n == 0 and u == way:
                        continue
                    holes.append((u - half, u + half, low + 0.75, low + 2.25 - 0.15 * (n == floors - 1 and floors > 2)))
            doors = [(way - 0.55, way + 0.55, 0.2, 2.75)] if way is not None else []
            with f.at(0, 0, d / 2):
                f.panel("wall", [(-w / 2, FOOT), (w / 2, FOOT), (w / 2, eaves), (-w / 2, eaves)], [window(o) for o in (*holes, *doors)], 0.28, back=False, foot=0.12, rim=False)
                for o in holes:
                    light(f, o, shutters=shutters and yaw == 0, bars=yaw == 0)
                for a, b, low, top in doors:
                    f.flat("paint", [(a, low, -0.24), (b, low, -0.24), (b, 2.2, -0.24), (a, 2.2, -0.24)], 0.8)
                    f.flat("dark", [(a, 2.3, -0.24), (b, 2.3, -0.24), (b, top, -0.24), (a, top, -0.24)])
                    f.box("trim", ((a + b) / 2, top, 0), (b - a + 0.4, 0.26, 0.16))
                    f.box("trim", ((a + b) / 2, FOOT, 0.3), (b - a + 0.5, 0.2 - FOOT, 0.7), shade=0.9)
                if yaw == 0:
                    f.box("trim", (0, FOOT, 0.02), (w, 1.55, 0.1), shade=0.72)
                    for n in range(1, floors):
                        f.box("trim", (0, 0.36 + n * high, 0.0), (w, 0.16, 0.12))
    for s in (-1, 1):
        lift = 0.55 if stepped else 0.0
        side = [(-d / 2, FOOT), (d / 2, FOOT), (d / 2, eaves)]
        if stepped:
            # A Flemish gable, going up in steps to its flat top.
            n = 5
            for k in range(n):
                z = d / 2 * (1 - k / n)
                side += [(z, eaves + rise * k / n + lift + 0.35), (z - d / 2 / n, eaves + rise * k / n + lift + 0.35)]
            side = side[:-1] + [(d / 2 / n * 0.99, side[-1][1])]
            side += [(-u, v) for u, v in reversed(side[3:])]
        else:
            side += [(0, eaves + rise)]
        side += [(-d / 2, eaves)]
        f.panel("wall", side, [], 0.35 if stepped else 0.1, (s * (w / 2 + (0.35 if stepped else 0.1)), 0, 0), s * math.pi / 2, back=stepped, foot=0.12, shade=0.97, rim=stepped)
        if stepped:
            with f.at(s * (w / 2 + 0.35), 0, 0, yaw=s * math.pi / 2):
                for u, y in ((-1.4, eaves - 2.2), (1.4, eaves - 2.2), (0, eaves + 0.6)):
                    f.box("dark", (u, y, 0), (0.85, 1.4, 0.06))
                    f.box("trim", (u, y - 0.14, 0.03), (1.1, 0.14, 0.14))
    slope(f, w, d, eaves, rise, end=0 if stepped else 0.22)
    stack(f, w / 2 - 0.6, -0.5, eaves + rise * 0.6, eaves + rise + 0.95)
    if floors > 1:
        stack(f, -w / 2 + 0.6, 0.6, eaves + rise * 0.6, eaves + rise + 0.7, 1)
    for u in dormers:
        z, y = d / 2 * 0.62, eaves + rise * 0.3
        f.box("trim", (u, y, z - 0.6), (1.15, 1.15, 1.4))
        f.flat("dark", [(u - 0.38, y + 0.25, z + 0.11), (u + 0.38, y + 0.25, z + 0.11), (u + 0.38, y + 1.0, z + 0.11), (u - 0.38, y + 1.0, z + 0.11)])
        with f.at(u, y + 1.15, z - 0.7, yaw=math.pi / 2):
            for s in (1, -1):
                q = [(-0.95, 0, s * 0.72), (1.0, 0, s * 0.72), (1.0, 0.62, 0), (-0.95, 0.62, 0)]
                f.flat("roof", q if s > 0 else q[::-1], 0.95)
        f.flat("wall", [(u - 0.6, y + 1.15, z + 0.12), (u + 0.6, y + 1.15, z + 0.12), (u, y + 1.7, z + 0.12)], 0.9)
    return f.parts


def headframe():
    """A pit's winding tower: four raking legs, their bracing, two wheels, and the shed at its foot."""
    f = Far(61)
    top = 17.0
    feet = [(-2.4, 2.2), (2.4, 2.2), (2.4, -2.2), (-2.4, -2.2)]
    heads = [(-1.1, 1.0), (1.1, 1.0), (1.1, -1.0), (-1.1, -1.0)]

    def leg(k, t):
        a, b = feet[k % 4], heads[k % 4]
        return (a[0] + (b[0] - a[0]) * t, FOOT + (top - FOOT) * t, a[1] + (b[1] - a[1]) * t)

    for k in range(4):
        f.beam("metal", leg(k, 0), leg(k, 1), 0.42)
        for j in range(4):
            a, b = j / 4 + 0.02, (j + 1) / 4 + 0.02
            f.beam("metal", leg(k, a), leg(k + 1, a), 0.2, ends=False)
            f.beam("metal", leg(k + (j % 2), a), leg(k + 1 - (j % 2), min(b, 1)), 0.14, ends=False)
    # The raking struts toward the winding house, that take the pull of the rope.
    for z in (-1.0, 1.0):
        f.beam("metal", (1.1, top - 0.4, z), (9.0, FOOT, z * 1.7), 0.4)
        f.beam("metal", (5.0, top / 2 - 0.4, z * 1.35), (1.9, 6.2, z * 1.7), 0.18, ends=False)
    f.box("metal", (0.2, top, 0), (4.6, 0.35, 3.0), bottom=True)
    for z in (-0.65, 0.65):
        with f.at(0.2, top + 1.75, z):
            n = 14
            for r0, r1, wide in ((1.65, 1.42, 0.16),):
                v, q, s = [], [], []
                for k in range(n):
                    a = 6.283185 * k / n
                    for r, zz in ((r0, wide), (r0, -wide), (r1, -wide), (r1, wide)):
                        v.append((math.cos(a) * r, math.sin(a) * r, zz))
                for k in range(n):
                    a, b = 4 * k, 4 * ((k + 1) % n)
                    for i in range(4):
                        q.append((a + i, a + (i + 1) % 4, b + (i + 1) % 4, b + i))
                        s.append(0.9)
                f.emit("metal", v, q, s)
            for k in range(3):
                a = math.pi * k / 3
                f.beam("metal", (-math.cos(a) * 1.5, -math.sin(a) * 1.5, 0), (math.cos(a) * 1.5, math.sin(a) * 1.5, 0), 0.12, ends=False)
        f.beam("metal", (1.6, top + 2.5, z), (13.5, 5.0, z * 0.5), 0.07, ends=False)
    f.beam("metal", (-1.6, top + 0.3, -1.3), (0.2, top + 3.9, 0), 0.2, ends=False)
    f.beam("metal", (-1.6, top + 0.3, 1.3), (0.2, top + 3.9, 0), 0.2, ends=False)
    f.beam("metal", (2.0, top + 0.3, -1.3), (0.2, top + 3.9, 0), 0.2, ends=False)
    f.beam("metal", (2.0, top + 0.3, 1.3), (0.2, top + 3.9, 0), 0.2, ends=False)
    # The bank over the shaft, on its iron legs, where tubs of coal are pushed out.
    f.box("wood", (0, 4.2, 0), (7.4, 2.8, 6.2), bottom=True)
    slope_box(f, 7.6, 6.4, 7.0, 1.5)
    for x in (-3.4, 3.4):
        for z in (-2.8, 2.8):
            f.box("metal", (x, FOOT, z), (0.3, 5.5, 0.3))
    for k in range(3):
        f.box("dark", (-2.2 + 2.2 * k, 5.0, 3.12), (1.2, 1.1, 0.04))
    return f.parts


def slope_box(f, w, d, eaves, rise, role="roof"):
    """A plain gabled lid."""
    x, z = w / 2, d / 2
    f.flat(role, [(-x, eaves, z), (x, eaves, z), (x, eaves + rise, 0), (-x, eaves + rise, 0)], 0.95)
    f.flat(role, [(x, eaves, -z), (-x, eaves, -z), (-x, eaves + rise, 0), (x, eaves + rise, 0)], 0.95)
    f.flat("wall", [(x, eaves, z), (x, eaves, -z), (x, eaves + rise, 0)], 0.9)
    f.flat("wall", [(-x, eaves, -z), (-x, eaves, z), (-x, eaves + rise, 0)], 0.9)


def engine_house():
    """The winding house: tall round-headed windows between brick piers, a lantern on the ridge, and a tall round chimney."""
    f = Far(62)
    w, d, eaves = 13.0, 8.0, 7.4
    for yaw, long, off in ((0, w, d / 2), (math.pi, w, d / 2), (math.pi / 2, d, w / 2), (-math.pi / 2, d, w / 2)):
        n = round(long / 3.2)
        cols = [(k - (n - 1) / 2) * long / n for k in range(n)]
        with f.at(0, 0, 0, yaw=yaw):
            top = [(long / 2, eaves), (-long / 2, eaves)] if long == w else [(long / 2, eaves), (0, eaves + 3.0), (-long / 2, eaves)]
            holes = [(u - 0.7, u + 0.7, 1.4, 5.4) for u in cols]
            f.panel("wall", [(-long / 2, FOOT), (long / 2, FOOT), *top], [window(o, "round") for o in holes], 0.35, (0, 0, off), back=False, rim=False, foot=0.2)
            for a, b, low, high in holes:
                f.flat("dark", [(a, low, off - 0.3), (b, low, off - 0.3), (b, high, off - 0.3), (a, high, off - 0.3)])
                for t in (0.33, 0.66):
                    y = low + (high - low) * t
                    f.flat("trim", [(a, y, off - 0.26), (b, y, off - 0.26), (b, y + 0.1, off - 0.26), (a, y + 0.1, off - 0.26)], 0.8)
                f.box("trim", ((a + b) / 2, low - 0.2, off + 0.04), (b - a + 0.3, 0.2, 0.2))
            for k in range(n + 1):
                f.box("wall", ((k - n / 2) * long / n * 0.985, FOOT, off + 0.05), (0.5, eaves - FOOT, 0.24), shade=1.04)
            f.box("trim", (0, eaves - 0.45, off + 0.08), (long + 0.4, 0.3, 0.34))
    slope(f, w, d, eaves, 3.0, over=0.4, end=0.3)
    f.box("trim", (0, eaves + 2.7, 0), (6.0, 1.0, 1.7), shade=0.8)
    with f.at(0, eaves + 3.7, 0):
        slope_box(f, 6.4, 2.2, 0, 0.6)
    # A boiler shed leaning on its back wall.
    f.box("wall", (1.0, FOOT, -d / 2 - 2.4), (9.0, 4.6 - FOOT, 4.8), shade=0.9)
    f.flat("roof", [(5.7, 4.5, -d / 2 - 5.1), (-3.7, 4.5, -d / 2 - 5.1), (-3.7, 6.2, -d / 2), (5.7, 6.2, -d / 2)], 0.92)
    # The chimney: a square foot, a round shaft drawn in, bands and a corbelled head.
    at = (-9.5, 0, -4.5)
    f.box("wall", (at[0], FOOT, at[2]), (3.2, 5.0, 3.2), shade=0.95)
    f.box("trim", (at[0], FOOT + 5.0, at[2]), (3.5, 0.35, 3.5))
    f.lathe("wall", [(4.0, 1.3, 0.95), (24.0, 0.82, 0.9), (24.4, 1.1, 1), (25.4, 1.15, 1), (26.2, 0.92, 0.6)], 12, at)
    f.lathe("trim", [(13.6, 1.12), (14.1, 1.11)], 12, at, cap=False)
    return f.parts


def spoil():
    """A spoil heap, one metre tall and wide each way in the game's hands: a cone gullied by rain, slipped on one side, the tip's track up its back."""
    from far_kit import rough

    f = Far(63)
    sides = 22
    v, q, s = [], [], []
    rings = ((0, 0.5), (0.1, 0.43), (0.3, 0.315), (0.55, 0.19), (0.8, 0.085), (0.96, 0.03))
    for k, (y, r) in enumerate(rings):
        for i in range(sides):
            a = 6.283185 * i / sides
            gully = 1 - (0.1 * (i % 2) + 0.12 * (0.5 + 0.5 * rough(i * 1.3, 2, 4))) * (1 if 0 < k < 5 else 0.3)
            slip = 1 + 0.12 * max(0, math.cos(a - 2)) * (1 - y)
            v.append((math.cos(a) * r * gully * slip, y * (1 + 0.03 * rough(i, k, 6)), math.sin(a) * r * gully * slip))
    v.append((0.01, 1.0, 0))
    for k in range(len(rings) - 1):
        for i in range(sides):
            a, b = k * sides + i, k * sides + (i + 1) % sides
            q.append((a, a + sides, b + sides, b))
            s.append(0.84 + 0.12 * (i % 2) + 0.03 * k)
    last = (len(rings) - 1) * sides
    q += [(last + i, len(v) - 1, last + (i + 1) % sides) for i in range(sides)]
    s += [1.0] * sides
    f.emit("coal", v, q, s)
    # Trestle at the very top where tubs are tipped.
    f.beam("wood", (-0.02, 0.985, 0), (0.05, 1.03, 0), 0.02, 0.012)
    f.beam("wood", (0.045, 0.93, 0.008), (0.045, 1.025, 0.008), 0.006, ends=False)
    return f.parts


def build():
    return {
        "terrace_0": house(51, 7.6, 8.0, 2, (-2.6, 0.0, 2.6), 2.6, (-2.2, 2.2), shutters=True),
        "terrace_1": house(52, 7.6, 8.0, 3, (-2.5, 0.0, 2.5), -2.5, (-2.2, 2.2), dormers=(0.0,), high=2.9),
        "terrace_2": house(53, 7.6, 8.0, 2, (-2.5, -0.4, 2.3), -0.4, (-2.2, 2.2), dormers=(-1.6, 1.6), rise=3.9),
        "corner": house(54, 9.0, 8.0, 2, (-3.2, -1.1, 1.1, 3.2), 1.1, (-2.6, 0, 2.6), stepped=True, rise=4.0),
        "low": house(55, 10.0, 7.0, 1, (-3.6, -1.3, 1.0, 3.5), 1.0, (-3, 0, 3), shutters=True, rise=3.6),
        "headframe": headframe(),
        "engine_house": engine_house(),
        "spoil": spoil(),
    }
