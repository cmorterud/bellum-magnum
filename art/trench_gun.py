"""The Winchester 1897 trench gun: a perforated shield over the barrel so that
a hand can hold it hot, a wooden slide to work it, a hammer in the open."""
from gun_parts import *
from kit import *

B = 0.0360
T = 0.0060  # the magazine tube's middle
SIGHT = 0.0680
PUMP = -0.3000
VIEWS = {
    "action": ((-0.30, 0.34, 0.36), (0, 0.02, 0.0), 46),
    "right": ((0.44, 0.18, 0.40), (0, -0.01, 0.0), 50),
    "nose": ((-0.32, 0.24, -0.88), (0, 0.02, -0.50), 40),
    "clip": ((0.10, 0.05, 0.06), (0, 0.0, -0.02), 46),
}


def barrel():
    m = -0.6700
    out = []
    b = turned("barrel", [(m, 0.0104), (m + 0.0010, 0.0124), (-0.2000, 0.0130), (-0.1160, 0.0145), (-0.1000, 0.0150)], "steel", at=(0, B, 0), sides=26)
    cut(b, turned("bore", [(m - 0.01, 0.0098), (m + 0.040, 0.0098)], "dark", at=(0, B, 0), sides=20))
    out.append(b)
    # The shield: a half pipe standing off the barrel, with rows of holes.
    ring = [(0.0215 * math.cos(a), B + 0.0030 + 0.0215 * math.sin(a)) for a in [math.radians(-15 + 210 * i / 16) for i in range(17)]]
    inner = [(0.0193 * math.cos(a), B + 0.0030 + 0.0193 * math.sin(a)) for a in [math.radians(195 - 210 * i / 16) for i in range(17)]]
    shield = cross("heat shield", ring + inner, -0.5650, -0.2150, "steel")
    for i in range(8):
        z = -0.5400 + i * 0.0430
        for a in (30, 90, 150):
            hole = turned("hole", [(0.0150, 0.0078), (0.0300, 0.0078)], "dark", at=(0, 0, z + (0.0 if a == 90 else 0.0215 if i < 7 else 0.0)), axis="x", sides=10)
            turn(hole, a, "z", (0, 0, 0))
            cut(shield, moved([hole], (0, B + 0.0030, 0))[0])
    out.append(shield)
    for z in (-0.5500, -0.2350):
        out.append(cross("shield band", [(p[0] * 1.06, B + 0.0030 + (p[1] - B - 0.0030) * 1.06) for p in ring] + inner, z - 0.0070, z + 0.0070, "steel"))
    # The tube of shells, its cap, and the iron that carries the bayonet.
    out.append(turned("magazine tube", [(-0.6150, 0.0080), (-0.6140, 0.0118), (-0.6060, 0.0128), (-0.5880, 0.0128), (-0.5870, 0.0116), (-0.1000, 0.0116)], "steel", at=(0, T, 0), sides=22))
    hold = plate("bayonet mount", [(-0.6000, T - 0.0160), (-0.6000, B + 0.0150), (-0.5700, B + 0.0150), (-0.5640, T - 0.0160)], -0.0150, 0.0150, "steel")
    bevel(hold, 0.0070, 3, 40)
    stud = block("bayonet stud", (-0.0060, T - 0.0260, -0.6350), (0.0060, T - 0.0130, -0.5780), "steel")
    bevel(stud, 0.0016, 1, 40)
    out += [hold, stud, *swivel(T - 0.0160, -0.5400, 0.0170, 0.0200)]
    bead = turned("bead", [(B + 0.0110, 0.0030), (SIGHT - 0.0060, 0.0026)], "dark", at=(0, 0, m + 0.0160), axis="y", sides=10)
    out += [bead, ball("bead top", (0, SIGHT - 0.0024, m + 0.0160), 0.0034, "edge", sides=10, steps=6)]
    return out


def receiver():
    out = []
    low = T - 0.0290
    r = plate("receiver", [(-0.1120, low + 0.0060), (-0.1120, B + 0.0160), (-0.1040, B + 0.0210), (0.0900, B + 0.0210), (0.1130, B + 0.0130), (0.1240, B - 0.0020), (0.1420, B - 0.0100), (0.1420, low + 0.0060), (0.0600, low), (-0.1060, low)], -0.0190, 0.0190, "steel")
    bevel(r, 0.0060, 3, 40)
    cut(r, block("ejection port", (0.0100, B - 0.0060, -0.0560), (0.1, B + 0.0120, 0.0340), "dark"))
    cut(r, block("loading gate", (-0.0120, -0.2, -0.0750), (0.0120, low + 0.0080, 0.0480), "dark"))
    out.append(r)
    out.append(block("breech bolt", (0.0060, B - 0.0040, -0.0540), (0.0160, B + 0.0100, 0.0320), "edge"))
    lift = plate("carrier", [(-0.0700, low + 0.0040), (0.0440, low + 0.0020), (0.0440, low + 0.0060), (-0.0700, low + 0.0080)], -0.0105, 0.0105, "edge")
    out.append(lift)
    for s in (-1, 1):
        out += [screw((s * 0.0188, y, z), s, r_) for y, z, r_ in ((low + 0.0120, 0.0560, 0.0044), (low + 0.0140, -0.0900, 0.0036), (B - 0.0140, 0.1040, 0.0050))]
    # Channels milled in the top that keep the light off the sights.
    notch = cross("rear notch", [(-0.0070, B + 0.0190), (0.0070, B + 0.0190), (0.0070, SIGHT), (0.0024, SIGHT), (0, SIGHT - 0.0036), (-0.0024, SIGHT), (-0.0070, SIGHT)], 0.0560, 0.0640, "dark")
    bevel(notch, 0.0006, 1, 40)
    out.append(notch)
    h = plate("hammer", [(0.1140, B - 0.0040), (0.1100, B + 0.0120), (0.1160, B + 0.0180), (0.1280, B + 0.0160), (0.1440, B + 0.0230), (0.1470, B + 0.0190), (0.1360, B + 0.0080), (0.1330, B - 0.0080)], -0.0048, 0.0048, "edge")
    bevel(h, 0.0014, 2, 40)
    spur = loft("hammer spur", [oval(z, w, y + 0.0016, y - 0.0016, 2.6, sides=12) for z, w, y in ((0.1300, 0.0046, B + 0.0172), (0.1390, 0.0072, B + 0.0204), (0.1465, 0.0072, B + 0.0228), (0.1480, 0.0056, B + 0.0226))], "edge")
    out += [h, spur, guard(low + 0.0010, 0.0800, 0.1560, 0.0360, 0.0058), trigger(low + 0.0060, 0.1260, 0.0330, 0.0036)]
    return out


def wood():
    butt = [
        (0.1360, 0.0180, B - 0.0100, T - 0.0240, 2.9),
        (0.1700, 0.0178, B - 0.0160, T - 0.0280, 2.4),
        (0.2100, 0.0188, B - 0.0270, T - 0.0480, 2.3),
        (0.2500, 0.0200, B - 0.0330, T - 0.0600, 2.4),
        (0.3000, 0.0210, B - 0.0350, T - 0.0660, 2.5),
        (0.4000, 0.0230, B - 0.0400, T - 0.0880, 2.6),
        (0.5200, 0.0245, B - 0.0460, T - 0.1160, 2.8),
    ]
    stock = loft("butt", smooth_rings(butt, 3, sides=24), "walnut")
    bevel(stock, 0.002, 1, 40)
    return [stock, butt_plate(0.5195, 0.0253, B - 0.0450, T - 0.1180), *swivel(T - 0.0890, 0.4100)]


def pump():
    z0, z1 = PUMP - 0.0800, PUMP + 0.0800
    slide = turned("pump slide", [(z0, 0.0130), (z0 + 0.0010, 0.0190), (z0 + 0.0060, 0.0208), *ribbed(z0 + 0.0120, z1 - 0.0120, 12, 0.0192, 0.0212), (z1 - 0.0060, 0.0208), (z1 - 0.0010, 0.0190), (z1, 0.0130)], "walnut", at=(0, T, 0), sides=26)
    # Flattened on top to clear the shield.
    cut(slide, block("top", (-0.1, T + 0.0105, z0 - 0.01), (0.1, 0.2, z1 + 0.01), "walnut"))
    bar = block("action bar", (-0.0165, T - 0.0020, z1 - 0.0200), (-0.0135, T + 0.0090, z1 + 0.1500), "edge")
    collar = turned("slide collar", [(z0 - 0.0060, 0.0126), (z0 - 0.0050, 0.0150), (z0 + 0.0010, 0.0150)], "steel", at=(0, T, 0), sides=22)
    return [slide, bar, collar]


def build():
    return {"body": barrel() + receiver() + wood(), "bolt": pump(), "loader": cartridge("12", (0, 0, 0.0450), axis="z", way=-1, sides=16, scale=1.05)}
