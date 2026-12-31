"""The Mauser C96 with its broomhandle grip and the magazine ahead of the
trigger, filled from above by a ten-round clip. 1.15 times life."""
from gun_parts import *
from kit import *

B = 0.044
SIGHT = 0.0660
MUZZLE = -0.214
VIEWS = {
    "hip": ((-0.18, 0.25, 0.45), (-0.02, 0.0, -0.10), 38),
    "sights": ((0, SIGHT, 0.32), (0, SIGHT, -1), 40),
    "action": ((-0.20, 0.16, 0.22), (0, 0.01, 0.01), 50),
    "right": ((0.24, 0.10, 0.12), (0, 0.0, -0.01), 60),
    "nose": ((-0.18, 0.14, -0.36), (0, 0.03, -0.10), 40),
    "clip": ((-0.10, 0.03, -0.14), (0, 0.01, -0.01), 50),
}


def frame():
    out = []
    top = B - 0.0075
    grip_front = curve([(0.0520, -0.0150), (0.0570, -0.0350), (0.0630, -0.0680), (0.0660, -0.1010)])
    grip_back = curve([(0.0980, -0.1040), (0.0980, -0.0800), (0.0920, -0.0480), (0.0890, -0.0200), (0.0930, 0.0010), (0.1010, 0.0120)])
    f = plate("frame", [(-0.0690, top), (-0.0690, -0.0380), (-0.0650, -0.0465), (-0.0190, -0.0500), (-0.0150, -0.0440), (-0.0150, -0.0120), (0.0440, -0.0110)] + grip_front + grip_back + [(0.1080, 0.0170), (0.1100, 0.0280), (0.1040, top)], -0.0102, 0.0102, "steel")
    # The milled panels that make it look like the inside of a watch.
    for s in (-1, 1):
        lo, hi = sorted((s * 0.0088, s * 0.03))
        for z0, y0, z1, y1 in ((-0.0620, -0.0380, -0.0220, 0.0060), (-0.0620, 0.0110, -0.0080, 0.0300), (-0.0030, -0.0030, 0.0400, 0.0300), (0.0450, -0.0030, 0.0880, 0.0300)):
            c = block("panel", (lo, y0, z0), (hi, y1, z1), "steel")
            cut(f, c)
    bevel(f, 0.0010, 1, 40)
    out.append(f)
    # Walnut, round as a broom's handle and grooved across.
    core = curve([(0.0555, -0.0230), (0.0580, -0.0400), (0.0620, -0.0680), (0.0650, -0.1000)]) + curve([(0.0990, -0.1025), (0.0980, -0.0780), (0.0925, -0.0480), (0.0885, -0.0240), (0.0780, -0.0170), (0.0640, -0.0170), (0.0555, -0.0230)])[:-1]
    g = plate("grip", core, 0.0050, 0.0190, "walnut")
    bevel(g, 0.0100, 3, 40)
    out += [g, mirror_x(g)]
    for s in (-1, 1):
        out.append(screw((s * 0.0182, -0.0610, 0.0780), s, 0.0042))
    out.append(guard(-0.0125, -0.0060, 0.0460, 0.0310, 0.0044, 0.0015))
    out.append(trigger(-0.0110, 0.0220, 0.0240, 0.0034))
    floor = plate("magazine floor", [(-0.0640, -0.0455), (-0.0640, -0.0490), (-0.0200, -0.0525), (-0.0190, -0.0490)], -0.0085, 0.0085, "edge")
    bevel(floor, 0.0010, 1, 40)
    out.append(floor)
    # The hammer with a hole through it, low enough to see over.
    h = turned("hammer", [(-0.0042, 0.0082), (-0.0034, 0.0092), (0.0034, 0.0092), (0.0042, 0.0082)], "edge", at=(0, B + 0.0090, 0.1130), axis="x", sides=20)
    cut(h, turned("hammer hole", [(-0.01, 0.0044), (0.01, 0.0044)], "dark", at=(0, B + 0.0090, 0.1130), axis="x", sides=14))
    neck = plate("hammer neck", [(0.0990, 0.0280), (0.1050, B + 0.0040), (0.1100, B + 0.0025), (0.1130, B + 0.0005), (0.1090, 0.0260)], -0.0038, 0.0038, "edge")
    out += [h, neck]
    lever = plate("safety", [(0.0960, 0.0200), (0.0940, 0.0360), (0.0990, 0.0460), (0.1040, 0.0440), (0.1020, 0.0200)], -0.0135, -0.0100, "edge")
    bevel(lever, 0.0010, 1, 40)
    out.append(lever)
    return out


def upper():
    out = []
    m = MUZZLE
    b = turned("barrel", [(m, 0.0056), (m + 0.0010, 0.0072), (m + 0.0030, 0.0076), (-0.0960, 0.0088), (-0.0880, 0.0104), (-0.0760, 0.0114), (-0.0700, 0.0118), (-0.0640, 0.0118)], "steel", at=(0, B, 0), sides=24)
    cut(b, turned("bore", [(m - 0.01, 0.0044), (m + 0.022, 0.0044)], "dark", at=(0, B, 0), sides=16))
    out.append(b)
    ext = loft("barrel extension", [oval(z, w, B + t, B - 0.0095, 5.0, sides=28) for z, w, t in ((-0.0680, 0.0108, 0.0110), (-0.0665, 0.0118, 0.0122), (0.0800, 0.0118, 0.0122), (0.0815, 0.0108, 0.0110))], "steel")
    # Open above the magazine: the clip goes in here and the cases fly out.
    cut(ext, block("breech", (-0.0082, B - 0.0040, -0.0480), (0.0082, 0.2, 0.0010), "dark"))
    cut(ext, block("breech sides", (-0.1, B + 0.0030, -0.0480), (0.1, 0.2, 0.0010), "steel"))
    cut(ext, block("bolt way", (-0.0070, B - 0.0055, -0.02), (0.0070, B + 0.0075, 0.2), "dark"))
    # Where the clip stands.
    cut(ext, block("clip guide", (-0.0072, B + 0.0020, -0.0020), (0.0072, 0.2, 0.0034), "dark"))
    bevel(ext, 0.0008, 1, 40)
    out.append(ext)
    # A tangent sight on the bridge behind the opening.
    leaf = plate("sight leaf", [(0.0080, B + 0.0115), (0.0080, B + 0.0165), (0.0600, B + 0.0185), (0.0680, B + 0.0185), (0.0680, B + 0.0115)], -0.0066, 0.0066, "steel")
    bevel(leaf, 0.0008, 1, 40)
    slide = block("sight slide", (-0.0096, B + 0.0130, 0.0330), (0.0096, B + 0.0196, 0.0440), "edge")
    bevel(slide, 0.0010, 1, 40)
    v = [(-0.0070, B + 0.0150), (0.0070, B + 0.0150), (0.0070, SIGHT), (0.0022, SIGHT), (0, SIGHT - 0.0036), (-0.0022, SIGHT), (-0.0070, SIGHT)]
    out += [leaf, slide, cross("rear notch", v, 0.0610, 0.0680, "dark")]
    base = plate("front sight base", [(m + 0.0040, B + 0.0050), (m + 0.0060, B + 0.0112), (m + 0.0180, B + 0.0112), (m + 0.0260, B + 0.0050)], -0.0036, 0.0036, "steel")
    bevel(base, 0.0008, 1, 40)
    out += [base, plate("front sight", [(m + 0.0060, B + 0.0100), (m + 0.0095, SIGHT), (m + 0.0120, SIGHT), (m + 0.0180, B + 0.0100)], -0.0013, 0.0013, "dark")]
    out.append(block("follower", (-0.0065, B - 0.0100, -0.0470), (0.0065, B - 0.0065, 0.0000), "edge"))
    return out


def bolt():
    b = block("bolt", (-0.0066, B - 0.0050, -0.0160), (0.0066, B + 0.0070, 0.0900), "edge")
    bevel(b, 0.0010, 1, 40)
    out = [b]
    # The two ears behind, ribbed for the fingers.
    ear = cross("bolt ears", [(-0.0140, B - 0.0050), (0.0140, B - 0.0050), (0.0140, B + 0.0095), (0.0060, B + 0.0125), (-0.0060, B + 0.0125), (-0.0140, B + 0.0095)], 0.0840, 0.0990, "edge")
    for i in range(3):
        for s in (-1, 1):
            z = 0.0868 + i * 0.0038
            lo, hi = sorted((s * 0.0128, s * 0.02))
            cut(ear, block("ear groove", (lo, 0, z), (hi, 0.2, z + 0.0016), "edge"))
    bevel(ear, 0.0008, 1, 40)
    cut(ear, block("hammer way", (-0.0048, B - 0.01, 0.0930), (0.0048, 0.2, 0.2), "dark"))
    out.append(ear)
    return out


def loader():
    """The clip stands on end behind ten rounds that lie along the gun."""
    pitch, low = 0.0114, -0.0400
    back = 0.0170
    rounds = []
    for i in range(10):
        rounds += cartridge("763", (0.0016 * (-1) ** i, low + i * pitch, back - 0.0012), axis="z", way=-1, sides=10, scale=1.15)
    y0, y1 = low - pitch * 0.5, low + pitch * 9.6
    strip = cross("clip", [(-0.0068, y0), (0.0068, y0), (0.0068, y1), (-0.0068, y1)], back - 0.0002, back + 0.0012, "edge")
    lips = [cross("clip lip", [(s * 0.0068, y0), (s * 0.0056, y0), (s * 0.0056, y1), (s * 0.0068, y1)], back - 0.0038, back, "edge") for s in (-1, 1)]
    return [strip, *lips], rounds


def build():
    strip, rounds = loader()
    return {"body": frame() + upper(), "bolt": bolt(), "loader": strip, "rounds": rounds}
