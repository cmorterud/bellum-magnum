"""The flamethrower's lance: a tube with a valve behind and an igniter under
its mouth, two wooden grips and an armoured hose. The tanks are the soldier's."""
from gun_parts import *
from kit import *

B = 0.0250
VIEWS = {
    "action": ((-0.34, 0.34, 0.42), (0, -0.02, 0.02), 46),
    "right": ((0.46, 0.20, 0.36), (0, -0.03, 0.0), 54),
    "nose": ((-0.32, 0.24, -0.86), (0, 0.0, -0.40), 40),
}


def build():
    out = []
    tube = turned("lance", [(-0.5300, 0.0148), (-0.1300, 0.0150), (-0.1290, 0.0200), (0.0350, 0.0205), (0.0360, 0.0240), (0.0450, 0.0240)], "steel", at=(0, B, 0), sides=26)
    nozzle = turned("nozzle", [(-0.6200, 0.0190), (-0.6190, 0.0215), (-0.6120, 0.0220), (-0.5600, 0.0175), (-0.5440, 0.0170), (-0.5430, 0.0255), (-0.5250, 0.0255), (-0.5240, 0.0170)], "edge", at=(0, B, 0), sides=26)
    cut(nozzle, turned("nozzle hole", [(-0.63, 0.0180), (-0.5750, 0.0070)], "dark", at=(0, B, 0), sides=20))
    out += [tube, nozzle]
    # Holes round the sleeve, which let the front grip stay cool.
    for z in (-0.1100, -0.0700, -0.0300, 0.0100):
        out.append(turned("sleeve rib", [(z - 0.0050, 0.0202), (z - 0.0042, 0.0222), (z + 0.0042, 0.0222), (z + 0.0050, 0.0202)], "steel", at=(0, B, 0), sides=26))
    # The igniter: a box under the mouth, its wick in a cage, its wire running back.
    box = block("igniter box", (-0.0170, -0.0420, -0.5450), (0.0170, 0.0040, -0.4650), "steel")
    out.append(bevel(box, 0.0040, 2, 40))
    out.append(turned("igniter", [(-0.6000, 0.0060), (-0.5990, 0.0085), (-0.5440, 0.0085)], "edge", at=(0, -0.0170, 0), sides=14))
    for s in (-1, 1):
        out.append(rod("igniter cage", [(s * 0.0130, -0.0170, -0.5420), (s * 0.0150, -0.0170, -0.5900), (s * 0.0060, -0.0170, -0.6120), (0, -0.0170, -0.6140)], 0.0022, "steel", sides=6, resolution=2))
        out.append(screw((s * 0.0168, -0.0190, -0.5050), s, 0.0042))
    out.append(rod("igniter wire", [(0.0140, -0.0060, -0.4660), (0.0200, 0.0060, -0.4200), (0.0190, 0.0080, -0.1500), (0.0240, 0.0040, 0.0300)], 0.0024, "brass", sides=6, resolution=3))
    for z in (-0.3900, -0.2900, -0.1700):
        out.append(turned("wire clip", [(z - 0.0040, 0.0152), (z - 0.0034, 0.0176), (z + 0.0034, 0.0176), (z + 0.0040, 0.0152)], "steel", at=(0, B, 0), sides=22))
    # The valve and its wheel.
    valve = loft("valve body", [oval(z, w, B + h, B - h - 0.004, 3.0, sides=24) for z, w, h in ((0.0400, 0.0210, 0.0220), (0.0440, 0.0250, 0.0270), (0.1300, 0.0250, 0.0270), (0.1360, 0.0200, 0.0210), (0.1500, 0.0160, 0.0160))], "steel")
    out.append(bevel(valve, 0.0012, 1, 40))
    c = (0, 0.0420, 0.0900)
    out.append(turned("valve stem", [(0.0230, 0.0090), (0.0300, 0.0090), (0.0310, 0.0050), (0.0520, 0.0050)], "edge", at=c, axis="x", sides=14))
    rim = [(0.0480, c[1] + 0.0260 * math.cos(a), c[2] + 0.0260 * math.sin(a)) for a in [2 * math.pi * i / 16 for i in range(17)]]
    out.append(rod("valve wheel", rim, 0.0046, "edge", sides=8, resolution=1))
    for i in range(2):
        spoke = block("wheel spoke", (0.0460, c[1] - 0.0250, c[2] - 0.0030), (0.0500, c[1] + 0.0250, c[2] + 0.0030), "edge")
        out.append(turn(spoke, 90 * i + 20, "x", c))
    # Grips.
    grip = plate("grip", curve([(0.0270, -0.0050), (0.0300, -0.0500), (0.0380, -0.1100), (0.0440, -0.1550)]) + curve([(0.0920, -0.1550), (0.0840, -0.1000), (0.0760, -0.0500), (0.0800, -0.0050)]), -0.0185, 0.0185, "walnut")
    out.append(bevel(grip, 0.0084, 3, 40))
    out += [guard(-0.0060, -0.0360, 0.0300, 0.0420, 0.0058, 0.0016), trigger(-0.0020, 0.0050, 0.0360, 0.0044)]
    fore = turned("fore grip", [(-0.1080, 0.0130), (-0.1060, 0.0180), (-0.0900, 0.0205), (-0.0500, 0.0200), (-0.0100, 0.0175), (0.0040, 0.0190)], "walnut", at=(0, 0, -0.2200), axis="y", sides=20)
    clamp = turned("fore grip clamp", [(-0.2420, 0.0156), (-0.2410, 0.0184), (-0.1990, 0.0184), (-0.1980, 0.0156)], "steel", at=(0, B, 0), sides=24)
    out += [fore, clamp]
    # The hose drops away to the tanks on his back.
    path = [(0, B, 0.1450), (0, B - 0.0060, 0.1750), (0, B - 0.0400, 0.2100), (0, B - 0.1000, 0.2700), (0, B - 0.1700, 0.3500)]
    out.append(rod("hose", path, 0.0135, "dark", sides=12, resolution=4))
    out.append(turned("hose union", [(0.1420, 0.0150), (0.1430, 0.0190), (0.1600, 0.0190), (0.1610, 0.0150)], "edge", at=(0, B, 0), sides=12))
    for i in range(9):
        t = 0.24 + i * 0.075
        y, z = B - 0.012 - 0.158 * t**1.15, 0.1750 + 0.170 * t
        r = turned("hose ring", [(-0.0030, 0.0140), (-0.0024, 0.0158), (0.0024, 0.0158), (0.0030, 0.0140)], "steel", at=(0, y, z), sides=16)
        out.append(turn(r, 48, "x", (0, y, z)))
    return {"body": out}
