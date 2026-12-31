"""The bayonets, each about the end of its rifle's barrel: the bore is at
(0, 0) and the muzzle at z 0. A script of its own for each army."""
from gun_parts import *
from kit import *

VIEWS = {
    "action": ((-0.26, 0.20, 0.36), (0, -0.03, -0.06), 40),
    "right": ((0.34, 0.12, 0.20), (0, -0.03, -0.08), 60),
    "nose": ((-0.20, 0.12, -0.50), (0, -0.03, -0.14), 40),
}


def blade(y, tall, thick, tip, belly=0.0, fuller=True):
    """A single edge, its back thick and level, tapering to the point."""
    h = tall / 2
    rings = []
    for z, k, t in ((0.010, 1.0, 1.0), (-0.050, 1.0, 1.0), (tip * 0.62, 1.0 + belly * 0.6, 0.9), (tip * 0.82, 1.0 + belly, 0.85), (tip * 0.93, 0.70, 0.7), (tip, 0.06, 0.2)):
        top = y + h - (0.0 if k > 0.5 else h * 0.9)
        low = top - 2 * h * k
        w = thick / 2 * t
        rings.append([(-w, top, z), (w, top, z), (w, (top + low) / 2, z), (w * 0.15, low, z), (-w * 0.15, low, z), (-w, (top + low) / 2, z)])
    b = loft("blade", rings, "edge")
    if fuller:
        for s in (-1, 1):
            lo, hi = sorted((s * thick * 0.28, s * thick))
            cut(b, plate("fuller", [(tip * 0.70, y + h * 0.42), (tip * 0.68, y + h * 0.62), (-0.012, y + h * 0.66), (-0.010, y + h * 0.10), (tip * 0.68, y + h * 0.10)], lo, hi, "edge"))
    return b


def hilt(y, z0, z1, half, tall, up):
    """Two wooden scales on a steel tang, with a steel pommel behind."""
    h = tall / 2
    tang = plate("tang", [(z0, y - h * 0.86), (z0, y + h), (z1, y + h), (z1, y - h * 0.86)], -half * 0.42, half * 0.42, "steel")
    out = [tang]
    for s in (-1, 1):
        lo, hi = sorted((s * half * 0.40, s * half))
        g = plate("grip scale", curve([(z0 + 0.0040, y + h * 0.80), (z0 + (z1 - z0) * 0.5, y + h * 0.84), (z1 - 0.0020, y + h * 0.80)]) + curve([(z1 - 0.0020, y - h * 0.98), (z0 + (z1 - z0) * 0.55, y - h * 0.80), (z0 + 0.0040, y - h * 0.94)]), lo, hi, "walnut")
        bevel(g, half * 0.42, 2, 40)
        out.append(g)
        for z in (z0 + (z1 - z0) * 0.3, z0 + (z1 - z0) * 0.7):
            out.append(screw((s * half * 0.94, y, z), s, 0.0038))
    pommel = plate("pommel", [(z1 - 0.0040, y - h * 1.12), (z1 - 0.0040, y + h * 1.02), (z1 + 0.0180, y + h * 1.02), (z1 + 0.0200, y - h * 0.40), (z1 + 0.0140, y - h * 1.30)], -half * 0.90, half * 0.90, "steel")
    bevel(pommel, 0.0024, 2, 40)
    out.append(pommel)
    return out


def british():
    y = -0.0420
    cross_ = cross("crossguard", curve([(-0.0062, y - 0.0220), (-0.0080, y - 0.0050), (-0.0120, -0.0260), (-0.0100, -0.0140)]) + curve([(0.0100, -0.0140), (0.0120, -0.0260), (0.0080, y - 0.0050), (0.0062, y - 0.0220)]), 0.0060, 0.0130, "steel")
    bevel(cross_, 0.0014, 1, 40)
    return {"body": [blade(y, 0.0215, 0.0062, -0.3000), cross_, *hilt(y, 0.0120, 0.1080, 0.0118, 0.0230, 0)]}


def german():
    y = -0.0300
    cross_ = cross("crossguard", [(-0.0070, y - 0.0240), (0.0070, y - 0.0240), (0.0082, y - 0.0040), (0.0125, y + 0.0140), (0.0125, y + 0.0215), (0.0080, y + 0.0215), (0.0070, y + 0.0150), (-0.0070, y + 0.0150), (-0.0080, y + 0.0215), (-0.0125, y + 0.0215), (-0.0125, y + 0.0140), (-0.0082, y - 0.0040)], 0.0060, 0.0130, "steel")
    bevel(cross_, 0.0014, 1, 40)
    # The "butcher's blade": broader towards its point.
    return {"body": [blade(y, 0.0210, 0.0062, -0.3000, 0.36), cross_, *hilt(y, 0.0120, 0.1060, 0.0115, 0.0225, 0)]}


def french():
    y = -0.0215
    spike = []
    n = 12
    for z, r in ((0.0060, 0.0072), (-0.0300, 0.0072), (-0.1800, 0.0056), (-0.2900, 0.0036), (-0.3080, 0.0004)):
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n + math.pi / 4
            q = r * (1.0 if i % 3 == 0 else 0.50)
            ring.append((q * math.cos(a), y + q * math.sin(a), z))
        spike.append(ring)
    needle = loft("needle blade", spike, "edge")
    ring_ = turned("muzzle ring", [(0.0030, 0.0100), (0.0040, 0.0126), (0.0120, 0.0126), (0.0130, 0.0100)], "edge", sides=22)
    guard_ = cross("crossguard", curve([(-0.0068, 0.0000), (-0.0086, y), (-0.0062, y - 0.0140), (-0.0050, y - 0.0250)]) + curve([(0.0050, y - 0.0250), (0.0062, y - 0.0140), (0.0086, y), (0.0068, 0.0000)]), 0.0040, 0.0110, "edge")
    bevel(guard_, 0.0012, 1, 40)
    grip = turned("grip", [(0.0100, 0.0096), (0.0140, 0.0104), (0.0500, 0.0114), (0.0850, 0.0104), (0.0960, 0.0098), (0.1000, 0.0108), (0.1060, 0.0108), (0.1080, 0.0090)], "edge", at=(0, y, 0), sides=18)
    return {"body": [needle, ring_, guard_, grip]}
