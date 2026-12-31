"""The batteries behind each side's lines, that fire what falls on the field: a
field howitzer after the British 4.5-inch, its pit, and the shells and boxes
round it. src/battery-render.ts sets them up; -z is toward the enemy.

The carriage stands on y 0 with the barrel's trunnions at (0, TRUNNION, 0);
the barrel is made about those, its muzzle BARREL in front."""
import math

from far_kit import Far, finish  # noqa: F401
from far_ruins import wheel

TRUNNION, BARREL = 1.15, 2.4  # batteryRules in src/artillery-battery.ts


def carriage():
    f = Far(71)
    axle = 0.66
    for s in (-1, 1):
        wheel(f, (s * 0.8, axle, 0.2), 0.68, math.pi / 2, 0, spokes=12)
    f.lathe("paint", [(-0.8, 0.07), (0.8, 0.07)], 6, (0, axle, 0.2), roll=math.pi / 2)
    # The trail: two box girders closing on the spade, open between them.
    for s in (-1, 1):
        f.beam("paint", (s * 0.3, axle + 0.18, 0.0), (s * 0.14, 0.2, 3.1), 0.1, 0.28)
        f.box("paint", (s * 0.33, axle - 0.05, -0.05), (0.1, TRUNNION - axle + 0.12, 0.5))
    for t in (0.3, 0.6, 0.9):
        f.beam("paint", (-0.2, axle + 0.18 - 0.62 * t, 3.1 * t), (0.2, axle + 0.18 - 0.62 * t, 3.1 * t), 0.2, 0.12, ends=False)
    f.box("metal", (0, -0.05, 3.15), (0.7, 0.42, 0.1), tip=-0.2)
    f.beam("metal", (0, 0.3, 3.0), (0, 0.42, 3.7), 0.09)
    # The shield, in two leaves round the barrel's slot and turned back at the top.
    z = -0.32
    for s in (-1, 1):
        for a, b, y0, y1 in ((0.17, 0.88, 0.55, 1.65), (0.17, 0.6, 0.3, 0.55)):
            q = [(s * a, y0, z), (s * b, y0, z), (s * b, y1, z + 0.12 * (y1 > 1)), (s * a, y1, z + 0.12 * (y1 > 1))]
            f.flat("paint", q if s < 0 else q[::-1], 1.0)
            f.flat("paint", q[::-1] if s < 0 else q, 0.62)
        f.beam("paint", (s * 0.75, 0.62, z + 0.02), (s * 0.3, 0.5, 0.5), 0.05, ends=False)
    q = [(-0.17, 1.35, z + 0.08), (0.17, 1.35, z + 0.08), (0.17, 1.65, z + 0.12), (-0.17, 1.65, z + 0.12)]
    f.flat("paint", q[::-1], 1.0)
    f.flat("paint", q, 0.62)
    # Elevating wheel and the layer's seat.
    with f.at(-0.42, 0.98, 0.42, yaw=math.pi / 2):
        f.lathe("metal", [(-0.02, 0.16), (0.02, 0.16)], 8, tip=math.pi / 2)
    f.box("wood", (-0.5, 0.62, 1.15), (0.3, 0.05, 0.3))
    f.beam("metal", (-0.2, 0.55, 1.15), (-0.5, 0.62, 1.15), 0.05, ends=False)
    return f.parts


def barrel():
    f = Far(72)
    with f.at(0, 0, 0, tip=-math.pi / 2):
        # Now up is toward the muzzle.
        f.lathe("metal", [(-0.62, 0.15, 0.8), (-0.6, 0.17), (-0.1, 0.17), (0.0, 0.145), (BARREL - 0.24, 0.105), (BARREL - 0.22, 0.135), (BARREL, 0.13)], 10, cap=False)
        f.lathe("dark", [(BARREL - 0.01, 0.13), (BARREL - 0.02, 0.0)], 10, cap=False)
        # Cradle and recuperator above and under the tube.
        f.lathe("paint", [(-0.45, 0.1), (1.05, 0.1), (1.12, 0.06)], 8, (0, 0, 0.21))
    f.box("paint", (0, -0.3, -0.25), (0.3, 0.2, 1.5), bottom=True)
    f.box("metal", (0, -0.17, 0.62), (0.36, 0.34, 0.28), bottom=True)
    f.beam("metal", (0.2, 0.05, 0.7), (0.34, 0.12, 0.82), 0.05)
    f.lathe("metal", [(-0.38, 0.08), (0.38, 0.08)], 7, (0, 0, 0), roll=math.pi / 2)
    return f.parts


def pit():
    """The low wall of earth and bags round the gun, its duckboards, boxes and shells."""
    f = Far(73)
    r = f.r
    n = 11
    v, q, s = [], [], []
    for k in range(n + 1):
        a = -1.75 + 3.5 * k / n
        for j, (reach, y) in enumerate(((2.35, 0.0), (2.55, 0.62), (2.95, 0.7), (4.0, -0.12))):
            y += 0.1 * r.random() if 0 < j < 3 else 0
            y *= 1 - 0.35 * abs(a / 1.75) ** 4 if j in (1, 2) else 1
            v.append((math.sin(a) * reach, y, -math.cos(a) * reach + 0.5))
    for k in range(n):
        for j in range(3):
            a = k * 4 + j
            q.append((a, a + 4, a + 5, a + 1))
            s.append((0.7, 1.0, 0.86)[j] + 0.06 * r.random())
    f.emit("earth", v, q, s)
    for k in range(13):
        a = -1.62 + 3.24 * k / 12
        with f.at(math.sin(a) * 2.68, 0.72 - 0.22 * abs(a / 1.75) ** 4, -math.cos(a) * 2.68 + 0.5, yaw=-a + 0.2 * (r.random() - 0.5)):
            f.lathe("cloth", [(-0.36, 0.1, 0.75), (-0.2, 0.18, 0.95), (0.2, 0.18, 1), (0.36, 0.1, 0.8)], 6, roll=math.pi / 2, cap=False)
    # Boxes stacked behind the wall, one open, and shells stood ready in rows.
    for x, y, z, turn in ((-1.75, 0, 1.6, 0.1), (-1.72, 0.36, 1.62, -0.06), (-1.8, 0, 2.5, 0.3), (1.9, 0, 2.2, -0.2)):
        f.box("wood", (x, y, z), (0.72, 0.34, 0.5), yaw=turn)
        f.box("trim", (x, y + 0.12, z), (0.74, 0.06, 0.52), yaw=turn, shade=0.6)
    for i in range(4):
        for j in range(2):
            f.lathe("brass" if j else "metal", [(0, 0.075), (0.3, 0.075), (0.46, 0.02)], 6, (1.55 + i * 0.19, 0, 1.15 + j * 0.2), cap=False)
    # Fired cases thrown out behind.
    for x, z, a in ((-0.9, 3.3, 0.4), (-1.2, 3.0, 2.0), (-0.75, 2.8, 1.1), (1.0, 3.2, 2.6)):
        with f.at(x, 0.08, z, yaw=a):
            f.lathe("brass", [(-0.17, 0.08), (0.17, 0.08)], 6, tip=math.pi / 2)
    return f.parts


def build():
    return {"carriage": carriage(), "barrel": barrel(), "pit": pit()}
