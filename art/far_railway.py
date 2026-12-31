"""What a soldier sees over the walls of the Railhead goods yard: the railway's
own buildings and the trains that never left. src/railhead-backdrop.ts sets
them out. Long things lie along z, as the line does; each stands on y 0."""
import math

from far_kit import Far, finish, window  # noqa: F401


def wheels(f, zs, r=0.46, gauge=0.72, spokes=False):
    for z in zs:
        for s in (-1, 1):
            f.lathe("metal", [(-0.06, r, 0.9), (0.06, r, 0.9)], 9, (s * gauge, r + 0.2, z), roll=s * -math.pi / 2, shade=0.8)


def van(burnt=False):
    """A covered goods van, or what a fire left of one."""
    f = Far(81 + burnt)
    long, half = 6.5, 3.25
    wheels(f, (-1.9, 1.9))
    f.box("metal", (0, 0.72, 0), (2.1, 0.26, long - 0.1), bottom=True, shade=0.9)
    for z in (-half - 0.15, half + 0.15):
        for x in (-0.6, 0.6):
            f.lathe("metal", [(-0.2, 0.1), (0.1, 0.16)], 6, (x, 0.9, z), tip=math.copysign(math.pi / 2, z))
    if burnt:
        for z in [-half + 0.1 + k * 0.9 for k in range(8)]:
            for s in (-1, 1):
                tall = 2.2 if f.r.random() > 0.4 else 0.6 + f.r.random()
                f.beam("metal", (s * 1.18, 0.95, z), (s * (1.18 - 0.1 * f.r.random()), 0.95 + tall, z), 0.1)
        for z in (-2.3, -0.5, 1.3):
            f.beam("metal", (-1.18, 3.1, z), (0, 3.4, z), 0.08)
            f.beam("metal", (0, 3.4, z), (1.18, 3.1 - 0.7 * f.r.random(), z), 0.08)
        f.beam("metal", (-1.18, 3.12, -half), (-1.18, 3.05, 1.6), 0.1)
        f.heap("coal", (0.1, 0.95, 0.3), (2.0, 0.55, 5.4), sides=9)
        return f.parts
    f.box("paint", (0, 0.96, 0), (2.44, 2.15, long))
    # Its boards, door and iron straps, as light and shade.
    for s in (-1, 1):
        for z in (-3.1, -1.55, -0.85, 0.85, 1.55, 3.1):
            f.box("metal", (s * 1.23, 0.96, z), (0.07, 2.15, 0.1), shade=0.9)
        f.box("paint", (s * 1.26, 1.02, 0.0), (0.06, 1.95, 1.55), shade=0.82)
        f.box("dark", (s * 1.25, 2.55, 2.3), (0.05, 0.32, 0.8))
        f.box("metal", (s * 1.28, 2.95, 0.4), (0.06, 0.1, 3.0))
    # A low arched roof with an overhang.
    n = 4
    arc = [(-1.36 + 2.72 * k / n, 3.08 + 0.34 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    v = [(x, y, z) for z in (-half - 0.12, half + 0.12) for x, y in arc]
    f.emit("roof", v, [(k + n + 1, k + n + 2, k + 1, k) for k in range(n)], [0.88, 1, 1, 0.88])
    for e, z in ((-1, -half - 0.12), (1, half + 0.12)):
        q = [(x, y, z) for x, y in arc]
        f.flat("paint", q[::-1] if e > 0 else q, 0.8)
    return f.parts


def engine():
    """A 0-6-0 goods engine off the rails, chimney toward -z."""
    f = Far(83)
    wheels(f, (-2.4, -0.5, 1.4), 0.74, 0.98)
    for s in (-1, 1):
        f.beam("metal", (s * 1.12, 0.78, -2.4), (s * 1.12, 0.78, 1.4), 0.1, 0.16)
        f.box("paint", (s * 1.0, 1.3, -0.5), (0.35, 0.75, 4.6), shade=0.85)
    f.box("metal", (0, 0.55, 0), (1.5, 0.75, 9.0), bottom=True)
    f.box("metal", (0, 1.24, -0.1), (2.4, 0.1, 9.2), bottom=True, shade=0.95)
    f.box("paint", (0, 0.6, -4.65), (2.4, 0.55, 0.2))
    for x in (-0.85, 0.85):
        f.lathe("metal", [(0, 0.12), (0.35, 0.2)], 7, (x, 0.9, -4.7), tip=-math.pi / 2)
    # Boiler, smokebox and its door, chimney, dome, valves.
    f.lathe("paint", [(0, 0.8), (4.0, 0.8)], 12, (0, 2.2, 1.9), tip=-math.pi / 2, cap=False)
    f.lathe("metal", [(0, 0.86), (1.25, 0.86), (1.3, 0.7), (1.42, 0.3)], 12, (0, 2.2, -2.1), tip=-math.pi / 2)
    for z in (-1.0, 0.2, 1.3):
        f.lathe("metal", [(0, 0.83), (0.09, 0.83)], 12, (0, 2.2, z), tip=-math.pi / 2, cap=False)
    f.lathe("metal", [(0, 0.34), (0.15, 0.24), (0.85, 0.24), (0.9, 0.34), (1.05, 0.34)], 9, (0, 2.95, -2.7))
    f.lathe("brass", [(0, 0.36), (0.45, 0.33), (0.65, 0.18)], 9, (0, 2.92, -0.4))
    f.lathe("brass", [(0, 0.1), (0.5, 0.08)], 6, (0, 2.95, 1.5))
    # The cab: open behind, two round lights in front.
    for s in (-1, 1):
        f.panel("paint", [(-1.0, 1.3), (1.0, 1.3), (1.0, 2.2), (0.35, 2.4), (0.35, 3.5), (-1.0, 3.7)], [], 0.08, (s * 1.18, 0, 2.9), s * math.pi / 2 if s > 0 else -math.pi / 2)
    f.panel("paint", [(-1.18, 1.3), (1.18, 1.3), (1.18, 3.6), (0, 3.85), (-1.18, 3.6)], [window((-0.95, -0.4, 2.85, 3.4), "round"), window((0.4, 0.95, 2.85, 3.4), "round")], 0.08, (0, 0, 1.9), math.pi)
    for s in (-1, 1):
        q = [(s * 1.35, 3.62, 1.7), (0, 3.92, 1.7), (0, 3.92, 4.0), (s * 1.35, 3.62, 4.0)]
        f.flat("metal", q if s > 0 else q[::-1], 1.0)
        f.flat("metal", q[::-1] if s > 0 else q, 0.5)
    f.box("coal", (0, 1.3, 4.05), (2.2, 1.0, 0.9))
    return f.parts


def gable_roof(f, w, d, eaves, rise, over=0.35, role="roof", bare=(), foot=0.0):
    """Two slopes over walls `w` across and `d` long, the ridge along z; from z in `bare` only rafters are left."""
    lo, hi = -d / 2 - over, d / 2 + over
    half, drop = w / 2 + over, rise * over / (w / 2)
    cut = bare[0] if bare else hi
    for s in (-1, 1):
        q = [(s * half, eaves - drop, cut), (s * half, eaves - drop, lo), (0, eaves + rise, lo), (0, eaves + rise, cut)]
        q = q if s > 0 else q[::-1]
        f.emit(role, q, [(0, 1, 2, 3)], [[0.84, 0.84, 1, 1] if s > 0 else [1, 1, 0.84, 0.84]])
        f.flat(role, q[::-1], 0.42)
        if bare:
            z = cut + 0.5
            while z < hi:
                if f.r.random() > 0.16:
                    f.beam("wood", (s * half, eaves - drop, z), (0, eaves + rise, z), 0.18, ends=False)
                z += 1.9
            f.beam("wood", (s * w / 4, eaves + rise / 2 + 0.1, cut), (s * w / 4, eaves + rise / 2 + 0.1, hi), 0.16, ends=False)
    f.beam("trim", (0, eaves + rise, lo), (0, eaves + rise, cut), 0.3, 0.16, shade=0.8)
    if bare:
        f.beam("wood", (0, eaves + rise, cut), (0, eaves + rise, hi - 1.5), 0.2)


def warehouse():
    """A long goods warehouse, its roof burnt off over one half: 16 m by 52."""
    f = Far(84)
    w, d, h = 16, 52, 8.0
    for s in (-1, 1):
        holes, us = [], [-22 + 6.3 * k for k in range(8)]
        for u in us:
            holes.append(window((u - 1.4, u + 1.4, 0.05 if s > 0 else 3.2, 3.6 if s > 0 else 5.6), "round"))
        f.panel("wall", [(-d / 2, 0), (d / 2, 0), (d / 2, h), (-d / 2, h)], holes, 0.5, (s * w / 2, 0, 0), s * math.pi / 2, foot=0.15, rim=False)
        for k in range(9):
            f.box("wall", (s * (w / 2 + 0.12), 0, -25.4 + 6.35 * k), (0.4, h - 0.5, 0.8), shade=0.95)
        f.box("trim", (s * (w / 2 + 0.1), h - 0.5, 0), (0.45, 0.4, d))
        for u in us:
            f.box("trim", (s * (w / 2 + 0.05), 6.0, -s * u), (0.2, 0.22, 3.3))
    for s in (-1, 1):
        edge = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, h + 3.6), (-w / 2, h)]
        f.panel("wall", edge, [window((-1.6, 1.6, 0.05, 4.4), "round"), window((-0.9, 0.9, 7.6, 9.4), "round")], 0.5, (0, 0, s * d / 2), 0 if s > 0 else math.pi, foot=0.15, rim=False)
    gable_roof(f, w, d, h, 3.6, bare=(1.5,))
    f.box("dark", (0, 0.1, 0), (w - 1.2, 0.1, d - 1.2))
    f.rubble((-2, 0, 16), (9, 2.4, 14), 7)
    return f.parts


def engine_shed():
    """Three roads under one roof, smoke vents along the ridge; its doors look to -z. 22 m by 30."""
    f = Far(85)
    w, d, h = 22, 30, 9.0
    arches = [window((x - 2.2, x + 2.2, 0.02, 6.6), "round") for x in (-6.7, 0, 6.7)]
    f.panel("wall", [(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, h + 4), (-w / 2, h)], [*arches, window((-1, 1, 8.6, 10.8), "round")], 0.6, (0, 0, -d / 2), math.pi, foot=0.15, rim=False)
    f.panel("wall", [(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, h + 4), (-w / 2, h)], [window((x - 1, x + 1, 3, 6.4), "round") for x in (-7, -2.4, 2.4, 7)], 0.6, (0, 0, d / 2), 0, foot=0.15, rim=False)
    for x in (-6.7, 0, 6.7):
        for z in (-d / 2 - 0.05,):
            f.box("trim", (x, 6.7, z), (0.7, 0.9, 0.2))
    for s in (-1, 1):
        f.panel("wall", [(-d / 2, 0), (d / 2, 0), (d / 2, h), (-d / 2, h)], [window((u - 1.1, u + 1.1, 2.6, 6.4), "round") for u in (-11.5, -5.8, 0, 5.8, 11.5)], 0.6, (s * w / 2, 0, 0), s * math.pi / 2, foot=0.15, rim=False)
        f.box("trim", (s * (w / 2 + 0.1), h - 0.45, 0), (0.5, 0.4, d))
    gable_roof(f, w, d, h, 4)
    for k in range(5):
        z = -12 + 6 * k
        f.box("wood", (0, h + 3.4, z), (1.9, 1.7, 2.6))
        for s in (-1, 1):
            f.box("dark", (s * 0.96, h + 4.2, z), (0.05, 0.6, 2.2))
            q = [(s * 1.4, h + 5.0, z + 1.6), (s * 1.4, h + 5.0, z - 1.6), (0, h + 5.7, z - 1.6), (0, h + 5.7, z + 1.6)]
            f.flat("roof", q if s > 0 else q[::-1])
    return f.parts


def chimney():
    """A factory's stack with its head shot off, and a shell hole through it."""
    f = Far(86)
    f.box("wall", (0, 0, 0), (4.2, 3.6, 4.2))
    f.box("trim", (0, 3.6, 0), (4.5, 0.3, 4.5))
    f.lathe("wall", [(3.9, 1.6, 0.85), (12, 1.4, 0.95), (12.1, 1.52), (12.5, 1.52), (12.6, 1.38), (22, 1.12, 1)], 10, cap=False)
    for k in range(7):
        a = k * 0.9
        tall = (3.6, 2.9, 2.2, 0.8, 0.5, 1.2, 2.6)[k]
        f.box("wall", (math.cos(a) * 0.93, 21.9, math.sin(a) * 0.93), (0.42, tall, 0.98), yaw=-a)
    f.heap("wall", (2.6, 0, 2.4), (5, 1.5, 4), sides=8)
    return f.parts


def factory():
    """A works with a saw-toothed roof: 18 m by 12."""
    f = Far(87)
    w, d, h, n = 18, 12, 6.5, 3
    step = w / n
    top = [(w / 2, h)]
    for k in range(n):
        x = w / 2 - step * k
        top += [(x - 0.01, h + 2.6), (x - step, h)]
    for s in (-1, 1):
        edge = [(-w / 2, 0), (w / 2, 0), *top] if s > 0 else [(-w / 2, 0), (w / 2, 0), *[(-x, y) for x, y in reversed(top)]]
        f.panel("wall", edge, [window((x - 1.1, x + 1.1, 1.8, 4.8), "round") for x in (-6, 0, 6)], 0.4, (0, 0, s * d / 2), 0 if s > 0 else math.pi, foot=0.15, rim=False)
    f.panel("wall", [(-d / 2, 0), (d / 2, 0), (d / 2, h + 2.6), (-d / 2, h + 2.6)], [], 0.4, (w / 2, 0, 0), math.pi / 2, foot=0.15, rim=False)
    f.panel("wall", [(-d / 2, 0), (d / 2, 0), (d / 2, h), (-d / 2, h)], [], 0.4, (-w / 2, 0, 0), -math.pi / 2, foot=0.15, rim=False)
    for k in range(n):
        x = -w / 2 + step * k
        z = d / 2 + 0.15
        f.flat("roof", [(x, h, z), (x + step, h + 2.6, z), (x + step, h + 2.6, -z), (x, h, -z)])
        if k < n - 1:
            f.flat("dark", [(x + step, h, z - 0.3), (x + step, h, -z + 0.3), (x + step, h + 2.5, -z + 0.3), (x + step, h + 2.5, z - 0.3)])
    return f.parts


def signal_box():
    """Brick below, glass all round above, and its stair: 3.6 m by 5.2."""
    f = Far(88)
    f.box("wall", (0, 0, 0), (3.5, 3, 5))
    f.box("trim", (0, 2.95, 0), (3.8, 0.16, 5.3), bottom=True)
    f.box("paint", (0, 3.1, 0), (3.6, 0.9, 5.1))
    f.box("dark", (0, 4.0, 0), (3.4, 1.25, 4.9))
    for z in (-2.5, -1.25, 0, 1.25, 2.5):
        for x in (-1.75, 1.75):
            f.box("trim", (x, 4.0, z), (0.12, 1.25, 0.12))
    for x in (-0.6, 0.6):
        for z in (-2.5, 2.5):
            f.box("trim", (x, 4.0, z), (0.12, 1.25, 0.12))
    with f.at(0, 0, 0):
        gable_roof(f, 3.6, 5.1, 5.25, 1.2, 0.45)
    for z, s in ((-2.55, math.pi), (2.55, 0)):
        with f.at(0, 0, z, yaw=s):
            f.flat("paint", [(-1.8, 5.25, 0), (1.8, 5.25, 0), (0, 6.4, 0)], 0.9)
    f.beam("wood", (1.0, 0.1, 6.0), (1.0, 3.1, 2.7), 0.12, 0.3)
    f.beam("wood", (1.0, 1.1, 6.0), (1.0, 4.1, 2.7), 0.08)
    f.box("wall", (-1.2, 5.3, -1.4), (0.5, 1.9, 0.5))
    return f.parts


def water_tower():
    """An iron tank on brick legs, 9.5 m to its rim."""
    f = Far(89)
    for x in (-1.6, 1.6):
        for z in (-1.6, 1.6):
            f.box("wall", (x, 0, z), (0.62, 6.6, 0.62), shade=0.95)
    for a in (-1.6, 1.6):
        f.beam("metal", (-1.6, 2.4, a), (1.6, 5.6, a), 0.12, ends=False)
        f.beam("metal", (a, 5.6, -1.6), (a, 2.4, 1.6), 0.12, ends=False)
    f.box("wall", (0, 6.5, 0), (4.2, 0.5, 4.2), bottom=True)
    f.box("paint", (0, 7.0, 0), (4.4, 2.35, 4.4), top=0.5)
    for k in range(4):
        with f.at(0, 7.0, 0, yaw=k * math.pi / 2):
            for x in (-2.2, -1.1, 0, 1.1):
                f.box("metal", (x, 0, 2.22), (0.1, 2.35, 0.08))
            f.box("metal", (0, 2.25, 2.24), (4.6, 0.14, 0.14))
            f.box("metal", (0, 1.1, 2.23), (4.5, 0.09, 0.08))
    f.beam("metal", (1.9, 6.9, 1.9), (1.9, 1.0, 2.1), 0.26)
    f.beam("metal", (-2.3, 0, 0.3), (-2.3, 9.6, 0.3), 0.07)
    f.beam("metal", (-2.3, 0, -0.3), (-2.3, 9.6, -0.3), 0.07)
    return f.parts


def signals():
    """A gantry of three signals over the line, 6.4 m across; arms look along z."""
    f = Far(90)
    for s in (-1, 1):
        for z in (-0.35, 0.35):
            f.beam("metal", (s * 3, 0, z * 1.6), (s * 3, 7.3, z), 0.13)
        for k in range(4):
            f.beam("metal", (s * 3, 0.5 + k * 1.7, -0.4 if k % 2 else 0.4), (s * 3, 2.2 + k * 1.7, 0.4 if k % 2 else -0.4), 0.08, ends=False)
    for y in (6.6, 7.4):
        f.beam("metal", (-3.2, y, 0), (3.2, y, 0), 0.14)
    for k in range(6):
        f.beam("metal", (-3 + k, 6.6, 0), (-2 + k, 7.4, 0) if k % 2 else (-3 + k + 0.5, 7.4, 0), 0.07, ends=False)
    for x, fall in ((-1.6, 0.0), (0.1, 0.65), (1.8, 0.0)):
        f.box("trim", (x, 7.4, 0), (0.16, 2.1, 0.16))
        f.lathe("metal", [(0, 0.06), (0.35, 0.02)], 6, (x, 9.5, 0))
        with f.at(x, 9.1, 0.14, roll=-fall):
            f.box("paint", (0.65, -0.14, 0), (1.3, 0.28, 0.05))
            f.box("trim", (0.95, -0.14, 0.03), (0.14, 0.28, 0.03))
        f.box("metal", (x - 0.1, 8.5, 0.14), (0.26, 0.34, 0.2))
    return f.parts


def store():
    """A goods shed, ridge along x: 12 m by 7, its doors to +z."""
    f = Far(91)
    with f.at(0, 0, 0, yaw=math.pi / 2):
        w, d, h = 7, 12, 5
        f.panel("wall", [(-d / 2, 0), (d / 2, 0), (d / 2, h), (-d / 2, h)], [[(-4.3, 0.02), (-1.5, 0.02), (-1.5, 3.3), (-4.3, 3.3)], [(1.4, 1.4), (2.6, 1.4), (2.6, 3), (1.4, 3)], [(3.6, 1.4), (4.8, 1.4), (4.8, 3), (3.6, 3)]], 0.3, (-w / 2, 0, 0), -math.pi / 2, foot=0.15, rim=False)
        f.panel("wall", [(-d / 2, 0), (d / 2, 0), (d / 2, h), (-d / 2, h)], [], 0.3, (w / 2, 0, 0), math.pi / 2, foot=0.15, rim=False)
        for s in (-1, 1):
            f.panel("wall", [(-w / 2, 0), (w / 2, 0), (w / 2, h), (0, h + 2.4), (-w / 2, h)], [window((-0.6, 0.6, 4.2, 5.8), "round")], 0.3, (0, 0, s * d / 2), 0 if s > 0 else math.pi, foot=0.15, rim=False)
        gable_roof(f, w, d, h, 2.4)
    f.box("wood", (-1.0, 0.02, 3.62), (2.9, 3.2, 0.1))
    return f.parts


def crane():
    f = Far(92)
    f.box("wall", (0, 0, 0), (1.8, 0.7, 1.8))
    f.lathe("metal", [(0.7, 0.35), (1.1, 0.22), (8.8, 0.16)], 8)
    f.beam("metal", (-1.6, 8.3, 0), (6.4, 8.9, 0), 0.24, 0.34)
    f.beam("metal", (0, 4.6, 0), (4.4, 8.6, 0), 0.18)
    f.beam("metal", (0, 9.6, 0), (6.2, 9.0, 0), 0.06)
    f.box("metal", (-1.7, 7.4, 0), (1.0, 1.0, 0.9), bottom=True)
    f.beam("metal", (6.0, 8.8, 0), (6.0, 4.6, 0), 0.05)
    f.box("metal", (6.0, 4.1, 0), (0.24, 0.5, 0.16))
    return f.parts


def build():
    return {
        "van": van(), "van_burnt": van(True), "engine": engine(), "warehouse": warehouse(), "engine_shed": engine_shed(),
        "chimney": chimney(), "factory": factory(), "signal_box": signal_box(), "water_tower": water_tower(), "signals": signals(),
        "store": store(), "crane": crane(),
    }  # fmt: skip
