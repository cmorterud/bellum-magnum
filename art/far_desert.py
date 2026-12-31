"""Beersheba past where a rider can go: mud houses with their parapets, domes
and roof rooms, and the Ottoman railway station. src/beersheba-town.ts sets
them out. A house is 10 m square, its door to +x, to be stretched a little."""
import math

from far_kit import Far, finish, window  # noqa: F401


def openings(f, holes, door, x, thick=0.3):
    """Dark in the holes of a wall that looks along +x."""
    for a, b, lo, hi in [*holes, *door]:
        f.flat("wood" if (a, b, lo, hi) in door else "dark", [(x - thick, lo, -a), (x - thick, lo, -b), (x - thick, hi, -b), (x - thick, hi, -a)], 0.8)


def mud(seed, w, d, h, holes, door, room=None, dome=None, foot=-0.8, vault=False):
    """Walls that lean in as they rise, a parapet worn down between its corners, the ends of the roof poles."""
    f = Far(seed)
    lean = 0.05

    def block(w, d, y0, h, holes, door, foot):
        for k in range(4):
            wide, deep = (d, w) if k % 2 == 0 else (w, d)
            with f.at(0, y0, 0, yaw=k * math.pi / 2):
                q, top = wide / 2, []
                n = 5
                for i in range(n + 1):
                    u = q - wide * i / n
                    top.append((u * (1 - lean * 0.6), h + (0.42 if i in (0, n) else 0.16 * f.r.random())))
                front = k == 0
                # Door side is +x: yaw 0 looks along +z, so front is turned below.
                with f.at(0, 0, deep / 2, tip=-lean * 0.5):
                    f.panel("wall", [(-q, foot), (q, foot), *top], [], 0.3, back=True, foot=0.16, inside=0.75, shade=(1.0, 0.94, 0.97, 0.94)[k])

    block(w, d, 0, h, holes, door, foot)
    f.box("wall", (0, h - 0.4, 0), (w - 0.8, 0.12, d - 0.8), shade=0.82)
    # The front: door, windows and lintels set on the wall's face.
    x = w / 2 - 0.02
    for a, b, lo, hi in holes:
        f.box("dark", (x, lo, (a + b) / 2), (0.1, hi - lo, b - a))
        f.box("wood", (x + 0.02, hi, (a + b) / 2), (0.16, 0.16, b - a + 0.4))
        f.box("trim", (x + 0.03, lo - 0.14, (a + b) / 2), (0.16, 0.14, b - a + 0.2))
    for a, b, lo, hi in door:
        f.box("wood", (x, lo, (a + b) / 2), (0.12, hi - lo, b - a), shade=0.7)
        f.box("trim", (x + 0.02, hi, (a + b) / 2), (0.2, 0.24, b - a + 0.5))
        for s in (-1, 1):
            f.box("trim", (x + 0.02, lo, (a + b) / 2 + s * ((b - a) / 2 + 0.12)), (0.16, hi - lo, 0.2))
    for z in [-d / 2 + 0.8 + 1.4 * k for k in range(int((d - 1.2) / 1.4) + 1)]:
        f.beam("wood", (x - 0.3, h - 0.75, z), (x + 0.45, h - 0.78, z), 0.15)
    if room:
        rw, rd, rh, rx, rz = room
        with f.at(rx, h - 0.35, rz):
            block(rw, rd, 0, rh, [], [], 0)
            f.box("wall", (0, rh - 0.3, 0), (rw - 0.5, 0.1, rd - 0.5), shade=0.82)
            f.box("dark", (rw / 2 - 0.02, 0.4, 0), (0.1, 1.6, 0.8))
    if dome:
        r, dx, dz = dome
        f.lathe("trim", [(0, r * 1.06, 0.85), (0.5, r * 1.04, 0.9), (0.55, r, 0.9), (0.55 + r * 0.38, r * 0.92, 0.95), (0.55 + r * 0.7, r * 0.66, 1), (0.55 + r * 0.9, r * 0.32, 1), (0.55 + r * 0.95, 0.02, 1)], 12, (dx, h - 0.4, dz), cap=False)
        f.beam("brass", (dx, h + r * 0.9, dz), (dx, h + r * 0.95 + 0.9, dz), 0.07)
    # An outside stair up to the roof.
    if vault:
        for k in range(6):
            f.box("wall", (-w / 2 + 1.2 + k * 0.62, foot, d / 2 + 0.55), (0.62, h * (k + 1) / 7 - foot, 1.0), shade=0.95)
    return f.parts


def station():
    """The Ottoman station: a long stone house under red tiles, its arcade to +x. 12 m by 26."""
    f = Far(121)
    w, d, h = 12, 26, 7
    for s in (-1, 1):
        low = [window((u - 0.95, u + 0.95, 0.05 if s > 0 else 1.0, 3.0), "round") for u in (-10, -6, -2, 2, 6, 10)]
        high = [window((u - 0.6, u + 0.6, 4.2, 5.9), "round") for u in (-10, -6, -2, 2, 6, 10)]
        with f.at(0, 0, 0, yaw=s * math.pi / 2):
            f.panel("wall", [(-d / 2, -1), (d / 2, -1), (d / 2, h), (-d / 2, h)], [*low, *high], 0.45, (0, 0, w / 2), back=False, foot=0.12, rim=False)
            f.flat("dark", [(-d / 2 + 1, 0, w / 2 - 0.4), (d / 2 - 1, 0, w / 2 - 0.4), (d / 2 - 1, 6.2, w / 2 - 0.4), (-d / 2 + 1, 6.2, w / 2 - 0.4)])
            f.box("trim", (0, 3.55, w / 2), (d + 0.2, 0.25, 0.22))
            f.box("trim", (0, h - 0.3, w / 2), (d + 0.3, 0.3, 0.3))
        f.panel("wall", [(-w / 2, -1), (w / 2, -1), (w / 2, h), (0, h + 3), (-w / 2, h)], [window((u - 0.6, u + 0.6, 4.2, 5.9), "round") for u in (-3.4, 0, 3.4)], 0.45, (0, 0, s * d / 2), 0 if s > 0 else math.pi, back=False, foot=0.12, rim=False)
        f.flat("dark", [(-5, 4, s * (d / 2 - 0.4)), (5, 4, s * (d / 2 - 0.4)), (5, 6.1, s * (d / 2 - 0.4)), (-5, 6.1, s * (d / 2 - 0.4))][:: 1 if s > 0 else -1])
    for s in (-1, 1):
        q = [(s * 6.6, h - 0.3, 13.6), (s * 6.6, h - 0.3, -13.6), (0, h + 3, -13.6), (0, h + 3, 13.6)]
        q = q if s > 0 else q[::-1]
        f.emit("roof", q, [(0, 1, 2, 3)], [[0.86, 0.86, 1, 1] if s > 0 else [1, 1, 0.86, 0.86]])
        f.flat("roof", q[::-1], 0.45)
    f.beam("roof", (0, h + 3, -13.6), (0, h + 3, 13.6), 0.35, 0.2, shade=0.85)
    for z in (-7, 5):
        f.box("wall", (-2, h + 1.4, z), (0.9, 2.4, 0.9))
        f.box("trim", (-2, h + 3.8, z), (1.1, 0.2, 1.1))
    # The platform and its awning.
    f.box("trim", (w / 2 + 2.2, -1, 0), (4.4, 1.5, 34), shade=0.9)
    for z in (-9, -3, 3, 9):
        f.beam("wood", (w / 2 + 3, 0.5, z), (w / 2 + 3, 3.4, z), 0.16)
    q = [(w / 2 + 3.6, 3.3, 10.5), (w / 2 + 3.6, 3.3, -10.5), (w / 2, 3.95, -10.5), (w / 2, 3.95, 10.5)]
    f.flat("roof", q, 0.95)
    f.flat("roof", q[::-1], 0.4)
    return f.parts


def tower():
    """The station's water tower: round, of stone, with an iron tank."""
    f = Far(122)
    f.lathe("wall", [(-1, 3.1, 0.82), (1, 3.0, 0.95), (6.6, 2.8, 1), (6.7, 3.1, 1), (7.0, 3.1, 1)], 14)
    for a in (0.3, 2.4, 4.5):
        with f.at(0, 0, 0, yaw=a):
            f.box("dark", (0, 2.6, 2.86), (0.8, 1.6, 0.3))
            f.box("trim", (0, 4.2, 2.9), (1.2, 0.25, 0.3))
    f.lathe("metal", [(7.0, 3.35, 0.8), (9.9, 3.35, 1), (10.0, 3.5, 1), (10.15, 3.5, 1), (10.9, 0.3, 1.0)], 14)
    for k in range(7):
        a = k * 6.2832 / 7
        f.beam("metal", (math.cos(a) * 3.38, 7.0, math.sin(a) * 3.38), (math.cos(a) * 3.38, 10, math.sin(a) * 3.38), 0.12)
    f.beam("metal", (0, 7, 3.1), (0, 5, 5.2), 0.3)
    return f.parts


def build():
    row = lambda *us: [(u - 0.35, u + 0.35, 1.9, 2.8) for u in us]  # noqa: E731
    return {
        "mud_0": mud(111, 10, 10, 4.4, row(-3.2, 3.2), [(-0.5, 0.5, 0.0, 2.1)]),
        "mud_1": mud(112, 10, 10, 4.2, row(-0.6, 3.0), [(-3.4, -2.4, 0.0, 2.1)], room=(5, 5, 2.7, -1.6, -1.8)),
        "mud_2": mud(113, 10, 10, 4.6, row(-3.4, -1.2), [(2.0, 3.0, 0.0, 2.1)], vault=True),
        "mud_dome": mud(114, 10, 10, 4.4, row(-3.3, 3.3), [(-0.6, 0.6, 0.0, 2.3)], dome=(2.9, -0.4, 0)),
        "station": station(),
        "tower": tower(),
    }
