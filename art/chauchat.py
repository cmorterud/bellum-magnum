"""The Chauchat: tubes and plates, two grips, and a half-moon of twenty rounds
open on one side so that a man could count them."""
from gun_parts import *
from kit import *

B = 0.028
SIGHT = 0.1000
HALF = (0.0, -0.0620, -0.1050)  # the middle of the half-moon
VIEWS = {
    "action": ((-0.36, 0.38, 0.40), (0, -0.01, -0.02), 48),
    "right": ((0.50, 0.24, 0.42), (0, -0.03, -0.04), 52),
    "nose": ((-0.36, 0.26, -1.05), (0, 0.02, -0.62), 40),
    "clip": ((0.34, -0.02, 0.05), (0, -0.11, -0.105), 44),
}


def tubes():
    out = []
    # The long casing the whole barrel runs back in.
    casing = turned("casing", [(-0.2050, 0.0240), (-0.2040, 0.0262), (-0.1900, 0.0262), (-0.1890, 0.0246), (0.2260, 0.0246), (0.2270, 0.0258), (0.2560, 0.0258), (0.2580, 0.0240), (0.2600, 0.0150)], "steel", at=(0, B, 0), sides=32)
    cut(casing, block("handle slot", (0.0150, B + 0.0080, 0.0150), (0.1, B + 0.0170, 0.1350), "dark"))
    cut(casing, block("ejection port", (0.0120, B - 0.0060, -0.0950), (0.1, B + 0.0130, -0.0150), "dark"))
    out.append(casing)
    # The jacket, with windows that show the fins of the radiator.
    jacket = turned("jacket", [(-0.6150, 0.0190), (-0.6140, 0.0225), (-0.6080, 0.0238), (-0.2040, 0.0238)], "steel", at=(0, B, 0), sides=28)
    inner = turned("jacket hollow", [(-0.6050, 0.0218), (-0.2000, 0.0218)], "dark", at=(0, B, 0), sides=28)
    cut(jacket, inner)
    for i in range(5):
        z = -0.5750 + i * 0.0720
        slot = plate("window", [(z, B - 0.0070), (z + 0.0060, B - 0.0110), (z + 0.0480, B - 0.0110), (z + 0.0540, B - 0.0070), (z + 0.0540, B + 0.0070), (z + 0.0480, B + 0.0110), (z + 0.0060, B + 0.0110), (z, B + 0.0070)], -0.1, 0.1, "steel")
        cut(jacket, slot)
        slot = block("top window", (-0.0075, B, z + 0.0040), (0.0075, 0.2, z + 0.0500), "steel")
        cut(jacket, slot)
    out.append(jacket)
    fins = [(-0.6040, 0.0100)]
    for i in range(24):
        z = -0.5900 + i * 0.0160
        fins += [(z, 0.0110), (z + 0.0002, 0.0200), (z + 0.0040, 0.0200), (z + 0.0042, 0.0110)]
    out.append(turned("radiator", fins + [(-0.2020, 0.0110)], "edge", at=(0, B, 0), sides=12))
    b = turned("barrel", [(-0.7640, 0.0100), (-0.7000, 0.0105), (-0.6140, 0.0112), (-0.6100, 0.0150)], "steel", at=(0, B, 0), sides=20)
    cone = turned("flash hider", [(-0.8300, 0.0190), (-0.8295, 0.0208), (-0.8240, 0.0210), (-0.7700, 0.0135), (-0.7500, 0.0128), (-0.7480, 0.0110)], "steel", at=(0, B, 0), sides=26)
    cut(cone, turned("cone hole", [(-0.8400, 0.0195), (-0.7850, 0.0070)], "dark", at=(0, B, 0), sides=22))
    out += [b, cone]
    return out


def sights():
    out = []
    z = -0.6300
    ring = turned("front sight band", [(z - 0.0130, 0.0118), (z - 0.0120, 0.0140), (z + 0.0120, 0.0140), (z + 0.0130, 0.0118)], "steel", at=(0, B, 0), sides=20)
    foot = plate("front sight foot", [(z - 0.0110, B + 0.0100), (z - 0.0050, SIGHT - 0.0150), (z + 0.0060, SIGHT - 0.0150), (z + 0.0160, B + 0.0100)], -0.0042, 0.0042, "steel")
    bevel(foot, 0.0010, 1, 40)
    out += [ring, foot, plate("front sight", [(z - 0.0045, SIGHT - 0.0170), (z - 0.0015, SIGHT), (z + 0.0025, SIGHT), (z + 0.0055, SIGHT - 0.0170)], -0.0012, 0.0012, "dark")]
    r = 0.0600
    bed = plate("rear sight bed", [(r - 0.0600, B + 0.0200), (r - 0.0560, B + 0.0300), (r + 0.0140, B + 0.0300), (r + 0.0180, B + 0.0200)], -0.0120, 0.0120, "steel")
    bevel(bed, 0.0014, 1, 40)
    leaf = plate("sight leaf", [(r - 0.0500, B + 0.0290), (r - 0.0500, B + 0.0340), (r - 0.0060, SIGHT - 0.0050), (r + 0.0060, SIGHT - 0.0050), (r + 0.0060, SIGHT - 0.0110), (r - 0.0040, SIGHT - 0.0110)], -0.0080, 0.0080, "steel")
    bevel(leaf, 0.0008, 1, 40)
    prop = plate("sight cam", [(r - 0.0150, B + 0.0280), (r - 0.0150, SIGHT - 0.0170), (r + 0.0050, SIGHT - 0.0090), (r + 0.0100, B + 0.0280)], -0.0040, 0.0040, "steel")
    out += [bed, leaf, prop, v_notch(r + 0.0010, 0.0098, line=SIGHT)]
    return out


def lower():
    out = []
    # The box under the casing, which holds the trigger's works and the magazine's mouth.
    low = -0.0420
    box = plate("trigger box", [(-0.0860, B - 0.0100), (-0.0860, low + 0.0060), (-0.0820, low), (0.0280, low), (0.0360, low + 0.0070), (0.1640, low + 0.0070), (0.1760, low + 0.0140), (0.1760, B - 0.0100)], -0.0165, 0.0165, "steel")
    bevel(box, 0.0018, 1, 40)
    out.append(box)
    side = plate("side plate", [(0.0060, B - 0.0170), (0.0060, low + 0.0120), (0.0400, low + 0.0120), (0.1560, low + 0.0140), (0.1560, B - 0.0170)], -0.0184, -0.0150, "steel")
    bevel(side, 0.0008, 1, 40)
    out += [side, mirror_x(side)]
    for s in (-1, 1):
        for z, y in ((0.0180, -0.0180), (0.1440, -0.0120), (-0.0740, -0.0020)):
            out.append(screw((s * 0.0180 if z > 0 else s * 0.0163, y, z), s, 0.0046))
    y = low + 0.0070
    grip = plate("pistol grip", curve([(0.1140, y + 0.004), (0.1140, y - 0.0200), (0.1210, y - 0.0520), (0.1280, y - 0.0900)]) + curve([(0.1690, y - 0.0900), (0.1660, y - 0.0640), (0.1580, y - 0.0340), (0.1570, y - 0.0140), (0.1620, y + 0.004)]), -0.0175, 0.0175, "walnut")
    bevel(grip, 0.0082, 3, 40)
    out.append(grip)
    out += [guard(y, 0.0560, 0.1140, 0.0340, 0.0060, 0.0016), trigger(y + 0.001, 0.0900, 0.0280, 0.0038)]
    # The grip for the other hand, ahead of the half-moon.
    collar = turned("fore grip collar", [(-0.2920, 0.0240), (-0.2910, 0.0262), (-0.2590, 0.0262), (-0.2580, 0.0240)], "steel", at=(0, B, 0), sides=28)
    fore = turned("fore grip", [(-0.1360, 0.0120), (-0.1340, 0.0170), (-0.1240, 0.0200), (-0.0900, 0.0205), (-0.0500, 0.0180), (-0.0200, 0.0165), (-0.0050, 0.0180)], "walnut", at=(0, 0, -0.2750), axis="y", sides=20)
    ferrule = turned("fore grip ferrule", [(-0.0080, 0.0182), (-0.0070, 0.0196), (0.0040, 0.0196)], "steel", at=(0, 0, -0.2750), axis="y", sides=20)
    out += [collar, fore, ferrule]
    # A short butt slung under the casing.
    butt = [(0.1700, 0.0165, -0.0020, -0.0380, 3.0), (0.2100, 0.0180, 0.0010, -0.0440, 2.8), (0.2700, 0.0210, 0.0020, -0.0620, 2.7), (0.3000, 0.0220, 0.0160, -0.0700, 2.7), (0.3500, 0.0230, 0.0180, -0.0820, 2.7), (0.4500, 0.0245, 0.0100, -0.1060, 2.9)]
    stock = loft("butt", smooth_rings(butt, 3, sides=24), "walnut")
    bevel(stock, 0.002, 1, 40)
    out += [stock, butt_plate(0.4495, 0.0252, 0.0110, -0.1075)]
    # The bipod folds back under the jacket.
    zb = -0.5950
    clamp = turned("bipod clamp", [(zb - 0.0090, 0.0236), (zb - 0.0080, 0.0256), (zb + 0.0080, 0.0256), (zb + 0.0090, 0.0236)], "steel", at=(0, B, 0), sides=28)
    lug = block("bipod lug", (-0.0120, B - 0.0400, zb - 0.0070), (0.0120, B - 0.0220, zb + 0.0070), "steel")
    bevel(lug, 0.0020, 1, 40)
    out += [clamp, lug]
    for s in (-1, 1):
        out.append(rod("bipod leg", [(s * 0.0090, B - 0.0340, zb), (s * 0.0200, B - 0.0330, zb + 0.0250), (s * 0.0240, B - 0.0310, zb + 0.1200), (s * 0.0260, B - 0.0310, zb + 0.2450)], 0.0046, "steel", sides=8, resolution=2))
        shoe = block("bipod foot", (s * 0.0260 - 0.0080, B - 0.0420, zb + 0.2430), (s * 0.0260 + 0.0080, B - 0.0180, zb + 0.2480), "steel")
        bevel(shoe, 0.0010, 1, 40)
        out.append(shoe)
    return out


def magazine():
    _, cy, cz = HALF
    out = []
    on = lambda a, r: (cz + math.cos(a) * r, cy - math.sin(a) * r)
    n = 20
    start, end = -0.10, math.pi + 0.06
    ring = lambda r0, r1, steps=22: [on(start + (end - start) * i / steps, r1) for i in range(steps + 1)] + [on(end - (end - start) * i / steps, r0) for i in range(steps + 1)]
    back = plate("magazine back", ring(0.0260, 0.1180), -0.0130, -0.0110, "steel")
    rim = plate("magazine rim", ring(0.1150, 0.1185), -0.0130, 0.0118, "steel")
    lip = plate("magazine lip", ring(0.1010, 0.1185), 0.0100, 0.0120, "steel")
    inner = plate("magazine inner rim", ring(0.0230, 0.0275, 14), -0.0130, 0.0120, "steel")
    out += [back, rim, lip, inner]
    for a in (start, end):
        z0, y0 = on(a, 0.0)
        cap = block("magazine end", (-0.0130, cy - 0.0016, cz + 0.0240), (0.0120, cy + 0.0016, cz + 0.1180), "steel")
        turn(cap, math.degrees(a), "x", (0, cy, cz))
        out.append(cap)
    step = (end - start - 0.10) / (n - 1)
    for i in range(n):
        a = start + 0.05 + step * i
        for name, prof, m in (
            ("case", [(0.1140, 0.0080), (0.1122, 0.0080), (0.1120, 0.0072), (0.0980, 0.0069), (0.0800, 0.0060), (0.0750, 0.0047), (0.0610, 0.0045)], "brass"),
            ("bullet", [(0.0610, 0.0042), (0.0530, 0.0040), (0.0420, 0.0024), (0.0340, 0.0004)], "edge"),
        ):
            c = turned(name, list(reversed(prof)), m, at=(-0.0010, cy, cz), axis="z", sides=8)
            turn(c, math.degrees(a), "x", (0, cy, cz))
            out.append(c)
    # Pressed ribs on its closed side.
    for i in range(6):
        a = 0.25 + i * (math.pi - 0.5) / 5
        rib = block("magazine rib", (-0.0146, cy - 0.0030, cz + 0.0460), (-0.0126, cy + 0.0030, cz + 0.1060), "steel")
        turn(rib, math.degrees(a), "x", (0, cy, cz))
        out.append(rib)
    return out


def bolt():
    y, z = 0.0405, 0.0300
    return [
        turned("handle stem", [(0.0160, 0.0042), (0.0560, 0.0042)], "edge", at=(0, y, z), axis="x", sides=12),
        turned("handle knob", [(0.0500, 0.0060), (0.0530, 0.0088), (0.0740, 0.0100), (0.0790, 0.0088), (0.0805, 0.0050)], "steel", at=(0, y, z), axis="x", sides=16),
    ]


def build():
    return {"body": tubes() + sights() + lower(), "bolt": bolt(), "magazine": magazine()}
