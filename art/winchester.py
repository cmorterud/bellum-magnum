"""The Winchester 1907: a deer rifle in a trench. A deep steel body, a stubby
wooden fore-end over its sliding weight, five or ten big rounds in a box."""
from gun_parts import *
from kit import *
from mondragon import box_magazine

B = 0.060
SIGHT = 0.0950
VIEWS = {
    "action": ((-0.30, 0.34, 0.36), (0, 0.03, 0.02), 44),
    "right": ((0.44, 0.22, 0.40), (0, 0.01, 0.02), 48),
    "nose": ((-0.32, 0.26, -0.78), (0, 0.04, -0.42), 40),
    "clip": ((0.24, 0.10, 0.18), (0, -0.04, -0.05), 34),
}


def wood():
    fore = [
        (-0.3900, 0.0180, B + 0.0040, B - 0.0360, 2.6),
        (-0.3300, 0.0205, B + 0.0060, B - 0.0420, 2.6),
        (-0.2300, 0.0222, B + 0.0070, B - 0.0450, 2.7),
        (-0.1160, 0.0212, B + 0.0070, B - 0.0430, 3.0),
    ]
    f = loft("forend", smooth_rings(fore, 3, sides=26), "walnut")
    cut(f, turned("barrel bed", [(-0.5, 0.0128), (-0.05, 0.0128)], "walnut", at=(0, B, 0), sides=18))
    cut(f, block("barrel way", (-0.0128, B, -0.5), (0.0128, 0.2, 0.0), "walnut"))
    bevel(f, 0.0016, 1, 40)
    butt = [
        (0.1560, 0.0190, B - 0.0010, B - 0.0560, 3.0),
        (0.1850, 0.0190, B - 0.0100, B - 0.0600, 2.5),
        (0.2200, 0.0196, B - 0.0230, B - 0.0790, 2.3),
        (0.2520, 0.0205, B - 0.0300, B - 0.0920, 2.4),
        (0.2950, 0.0215, B - 0.0320, B - 0.0930, 2.5),
        (0.4000, 0.0235, B - 0.0390, B - 0.1180, 2.6),
        (0.5250, 0.0250, B - 0.0480, B - 0.1480, 2.8),
    ]
    stock = loft("butt", smooth_rings(butt, 3, sides=24), "walnut")
    bevel(stock, 0.002, 1, 40)
    return [f, stock, butt_plate(0.5245, 0.0258, B - 0.0470, B - 0.1500)]


def metal():
    m = -0.5800
    out = []
    b = turned("barrel", [(m, 0.0056), (m + 0.0010, 0.0080), (m + 0.0030, 0.0086), (-0.3000, 0.0108), (-0.1300, 0.0125), (-0.1160, 0.0155), (-0.1000, 0.0155)], "steel", at=(0, B, 0), sides=22)
    cut(b, turned("bore", [(m - 0.01, 0.0048), (m + 0.022, 0.0048)], "dark", at=(0, B, 0), sides=14))
    out.append(b)
    tip = loft("fore-end tip", [oval(z, w, B - 0.0060 + t, B - 0.0360 + t, 2.6, sides=24) for z, w, t in ((-0.4020, 0.0150, 0.0), (-0.3990, 0.0178, 0.0), (-0.3880, 0.0186, 0.0))], "steel")
    bevel(tip, 0.0010, 1, 40)
    out.append(tip)
    # Pushing this in with the palm is how the real one is cocked.
    out.append(turned("plunger", [(-0.4480, 0.0060), (-0.4470, 0.0080), (-0.4400, 0.0084), (-0.4380, 0.0062), (-0.4000, 0.0062)], "edge", at=(0, B - 0.0220, 0), sides=16))
    out += front_sight(m + 0.0220, B, line=SIGHT, r=0.0100)
    out += leaf_sight(-0.2200, B + 0.0120, line=SIGHT)
    r = loft("receiver", [oval(z, w, B + t, B - d, n, sides=32) for z, w, t, d, n in ((-0.1180, 0.0196, 0.0180, 0.0450, 3.2), (-0.1150, 0.0212, 0.0202, 0.0480, 3.4), (0.0900, 0.0212, 0.0202, 0.0560, 3.4), (0.1300, 0.0208, 0.0170, 0.0560, 3.2), (0.1600, 0.0200, 0.0020, 0.0560, 3.0), (0.1640, 0.0188, -0.0010, 0.0545, 3.0))], "steel")
    cut(r, block("ejection port", (0.0060, B - 0.0020, -0.0420), (0.1, B + 0.0150, 0.0420), "dark"))
    bevel(r, 0.0010, 1, 40)
    out.append(r)
    out.append(block("bolt face", (0.0050, B - 0.0010, -0.0400), (0.0150, B + 0.0140, 0.0100), "edge"))
    # The line where it comes apart, and the big screw that holds it.
    out.append(turned("takedown screw", [(-0.0230, 0.0090), (-0.0222, 0.0100), (-0.0190, 0.0100)], "edge", at=(0, B - 0.0200, 0.1280), axis="x", sides=18))
    for s in (-1, 1):
        out += [screw((s * 0.0208, B - 0.0380, z), s, 0.0040) for z in (-0.0900, 0.0480, 0.1420)]
    y = B - 0.0560
    under = plate("trigger plate", [(0.0100, y - 0.0016), (0.1840, y - 0.0016), (0.1840, y + 0.0040), (0.0100, y + 0.0040)], -0.0130, 0.0130, "steel")
    bevel(under, 0.0010, 1, 40)
    well = block("magazine well", (-0.0170, y - 0.0050, -0.0980), (0.0170, y + 0.0120, -0.0050), "steel")
    bevel(well, 0.0022, 2, 40)
    out += [under, well, guard(y - 0.0010, 0.0880, 0.1700, 0.0370), trigger(y + 0.0040, 0.1360, 0.0320)]
    return out


def bolt():
    y = 0.0610
    arm = block("handle root", (0.0130, y - 0.0050, 0.0190), (0.0270, y + 0.0060, 0.0400), "edge")
    bevel(arm, 0.0018, 1, 40)
    return [arm, turned("handle stem", [(0.0250, 0.0048), (0.0440, 0.0042)], "edge", at=(0, y, 0.030), axis="x", sides=12), ball("handle knob", (0.0500, y, 0.030), 0.0092, "edge", sides=14)]


def build():
    return {"body": wood() + metal(), "bolt": bolt(), "magazine": box_magazine(0.0060, -0.0760, -0.0900, -0.0130, 0.0140, "9")}
