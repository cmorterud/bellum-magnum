"""The Ruby, France's little Spanish pistol: a plain slab of a slide, a
rubber grip. 1.15 times life, as the pistols are."""
from gun_parts import *
from kit import *

B = 0.036
SIGHT = 0.0555
MUZZLE = -0.084
VIEWS = {
    "hip": ((-0.18, 0.25, 0.45), (-0.02, 0.0, -0.10), 34),
    "sights": ((0, SIGHT, 0.32), (0, SIGHT, -1), 40),
    "action": ((-0.20, 0.13, 0.20), (0, 0.0, 0.02), 46),
    "right": ((0.24, 0.10, 0.12), (0, -0.01, 0.0), 50),
    "nose": ((-0.16, 0.14, -0.26), (0, 0.02, -0.02), 44),
    "clip": ((0.18, -0.10, 0.14), (0, -0.06, 0.07), 50),
}


def slide():
    m = MUZZLE
    s = loft("slide", [oval(z, w, B + t, B - 0.0135, n, sides=28) for z, w, t, n in ((m, 0.0112, 0.0118, 4.0), (m + 0.0015, 0.0126, 0.0132, 4.5), (0.0940, 0.0126, 0.0132, 4.5), (0.0955, 0.0114, 0.0120, 4.0))], "steel")
    cut(s, block("port", (0.0010, B + 0.0010, -0.0240), (0.0300, 0.2, 0.0060), "dark"))
    cut(s, turned("mouth", [(m - 0.01, 0.0078), (m + 0.014, 0.0078)], "dark", at=(0, B, 0), sides=20))
    # The grooves a hand draws it back by.
    for i in range(7):
        z = 0.0640 + i * 0.0038
        for x in (-0.0136, 0.0136):
            cut(s, block("groove", (x - 0.0022, B - 0.0095, z), (x + 0.0022, B + 0.0075, z + 0.0016), "steel"))
    bevel(s, 0.0007, 1, 40)
    out = [s]
    out.append(plate("front sight", [(m + 0.0060, B + 0.0110), (m + 0.0090, SIGHT), (m + 0.0125, SIGHT), (m + 0.0180, B + 0.0110)], -0.0014, 0.0014, "dark"))
    v = [(-0.0066, B + 0.0110), (0.0066, B + 0.0110), (0.0058, SIGHT), (0.0022, SIGHT), (0, SIGHT - 0.0034), (-0.0022, SIGHT), (-0.0058, SIGHT)]
    n = cross("rear notch", v, 0.0800, 0.0870, "dark")
    bevel(n, 0.0006, 1, 40)
    out.append(n)
    # The stud that gave these pistols away.
    out.append(turned("stud", [(-0.0156, 0.0034), (-0.0150, 0.0042), (-0.0120, 0.0042)], "edge", at=(0, B - 0.0020, 0.0540), axis="x", sides=12))
    return out


def body():
    out = []
    m = MUZZLE
    b = turned("barrel", [(m - 0.0020, 0.0050), (m - 0.0012, 0.0068), (0.0060, 0.0070)], "edge", at=(0, B, 0), sides=20)
    cut(b, turned("bore", [(m - 0.01, 0.0044), (m + 0.018, 0.0044)], "dark", at=(0, B, 0), sides=14))
    out.append(b)
    top = B - 0.0120
    front = curve([(0.0360, -0.0060), (0.0380, -0.0280), (0.0430, -0.0620), (0.0480, -0.0980), (0.0485, -0.1080)])
    back = curve([(0.1000, -0.1080), (0.0990, -0.1000), (0.0930, -0.0640), (0.0880, -0.0300), (0.0880, -0.0080), (0.0960, 0.0060), (0.1050, 0.0120)])
    f = plate("frame", [(m + 0.0020, top), (m + 0.0020, 0.0110), (m + 0.0080, 0.0040), (-0.0200, 0.0010), (-0.0120, -0.0060)] + front + back + [(0.1060, 0.0170), (0.0980, top)], -0.0118, 0.0118, "steel")
    bevel(f, 0.0026, 2, 40)
    out.append(f)
    side = curve([(0.0430, -0.0210), (0.0470, -0.0560), (0.0520, -0.0930), (0.0530, -0.1040)]) + curve([(0.0960, -0.1040), (0.0900, -0.0640), (0.0850, -0.0330), (0.0830, -0.0160), (0.0740, -0.0110), (0.0540, -0.0120), (0.0430, -0.0210)])[:-1]
    g = plate("grip", side, 0.0080, 0.0170, "dark")
    bevel(g, 0.0044, 2, 40)
    out += [g, mirror_x(g)]
    for s in (-1, 1):
        for z, y in ((0.0600, -0.0240), (0.0790, -0.0920)):
            out.append(screw((s * 0.0164, y, z), s, 0.0036))
    out.append(guard(-0.0040, -0.0060, 0.0420, 0.0300, 0.0042, 0.0015))
    out.append(trigger(-0.0030, 0.0200, 0.0220, 0.0034))
    safe = plate("safety", [(0.0260, 0.0080), (0.0250, 0.0160), (0.0400, 0.0190), (0.0440, 0.0150), (0.0340, 0.0060)], -0.0150, -0.0110, "edge")
    bevel(safe, 0.0010, 1, 40)
    out.append(safe)
    return out


def magazine():
    slope = 0.14
    at = lambda y, off: (0.0680 + off - slope * (y + 0.05), y)
    box = plate("magazine", [at(0.0160, -0.0150), at(-0.1100, -0.0150), at(-0.1100, 0.0160), at(0.0160, 0.0160)], -0.0078, 0.0078, "steel")
    bevel(box, 0.0022, 2, 40)
    foot = plate("magazine foot", [at(-0.1090, -0.0230), at(-0.1130, -0.0230), at(-0.1130, 0.0200), at(-0.1090, 0.0200)], -0.0112, 0.0112, "edge")
    bevel(foot, 0.0012, 1, 40)
    top = []
    for y in (0.0190, 0.0100):
        top += cartridge("9", (0, y, at(y, 0.0140)[0]), axis="z", way=-1, sides=10, scale=0.98)
    return [box, foot, *top]


def build():
    return {"body": body(), "bolt": slide(), "magazine": magazine()}
