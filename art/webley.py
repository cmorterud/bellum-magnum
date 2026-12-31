"""The Webley Mk VI: tips open at the hinge, six rounds from a Prideaux
loader. 1.15 times life, so that it fits the game's hands."""
from gun_parts import *
from kit import *

B = 0.040  # the bore, level with the top chamber
C = 0.023  # the cylinder's own middle
R = 0.0257
SIGHT = 0.0655
HINGE = (0, -0.0105, -0.020)
VIEWS = {
    "hip": ((-0.18, 0.25, 0.45), (-0.02, 0.0, -0.10), 34),
    "sights": ((0, SIGHT, 0.32), (0, SIGHT, -1), 40),
    "action": ((-0.20, 0.13, 0.20), (0, 0.005, 0.03), 44),
    "right": ((0.24, 0.10, 0.12), (0, 0.0, 0.0), 50),
    "nose": ((-0.16, 0.14, -0.30), (0, 0.03, -0.06), 40),
    "clip": ((0.05, 0.05, -0.11), (0, 0, -0.01), 40),
}


def frame():
    out = []
    side = [(-0.030, -0.0045), (-0.027, -0.0175), (-0.010, -0.0205), (0.012, -0.0175)]
    side += curve([(0.046, -0.0190), (0.058, -0.0260), (0.0645, -0.0420), (0.0690, -0.0700), (0.0730, -0.0960), (0.0715, -0.1120)])
    side += curve([(0.1235, -0.1120), (0.1190, -0.0900), (0.1095, -0.0600), (0.1010, -0.0320), (0.1000, -0.0130), (0.1035, 0.0020), (0.0990, 0.0170), (0.0870, 0.0320), (0.0760, 0.0430), (0.0660, 0.0470)])
    side += [(0.0515, 0.0470), (0.0515, -0.0045)]
    f = plate("frame", side, -0.0085, 0.0085, "steel")
    bevel(f, 0.0024, 2, 40)
    out.append(f)
    shield = turned("recoil shield", [(0.0505, 0.0235), (0.0512, 0.0250), (0.0565, 0.0250), (0.0620, 0.0170), (0.0640, 0.0100)], "steel", at=(0, C, 0), sides=28)
    cut(shield, block("shield top", (-0.1, B + 0.0075, 0), (0.1, 0.2, 0.2), "steel"))
    out.append(shield)
    # Black rubber grips, cut in a net.
    side = curve([(0.0690, -0.0330), (0.0720, -0.0560), (0.0760, -0.0860), (0.0770, -0.1075)]) + curve([(0.1185, -0.1075), (0.1140, -0.0880), (0.1050, -0.0600), (0.0965, -0.0350), (0.0930, -0.0220), (0.0830, -0.0170), (0.0730, -0.0215), (0.0690, -0.0330)])[:-1]
    g = plate("grip", side, 0.0060, 0.0178, "dark")
    bevel(g, 0.0062, 3, 40)
    out += [g, mirror_x(g)]
    for s in (-1, 1):
        out.append(screw((s * 0.0166, -0.0640, 0.0905), s, 0.0042))
        out.append(screw((s * 0.0082, 0.0060, 0.0790), s, 0.0040))
    out.append(turned("hinge", [(-0.0138, 0.0062), (-0.0130, 0.0072), (0.0130, 0.0072), (0.0138, 0.0062)], "steel", at=HINGE, axis="x", sides=20))
    for s in (-1, 1):
        out.append(screw((s * 0.0136, HINGE[1], HINGE[2]), s, 0.0052))
    out.append(guard(-0.0170, 0.0100, 0.0600, 0.0300, 0.0046, 0.0015))
    out.append(trigger(-0.0170, 0.0360, 0.0260, 0.0036))
    # The hammer and its spur, low enough to see over.
    h = plate("hammer", [(0.0660, 0.0420), (0.0655, 0.0530), (0.0700, 0.0560), (0.0780, 0.0555), (0.0890, 0.0600), (0.0910, 0.0575), (0.0840, 0.0480), (0.0860, 0.0300), (0.0760, 0.0280)], -0.0040, 0.0040, "edge")
    bevel(h, 0.0011, 2, 40)
    out.append(h)
    spur = loft("spur", [oval(z, w, y + 0.0014, y - 0.0014, 2.6, sides=12) for z, w, y in ((0.0790, 0.0042, 0.0552), (0.0850, 0.0066, 0.0580), (0.0905, 0.0066, 0.0592), (0.0920, 0.0050, 0.0590))], "edge")
    out.append(spur)
    # The stirrup that holds it shut: over the top and down both sides, its thumb piece on the left.
    arch = [(-0.0130, 0.0060), (-0.0148, 0.0300), (-0.0135, 0.0500), (-0.0085, 0.0605), (0.0085, 0.0605), (0.0135, 0.0500), (0.0148, 0.0300), (0.0130, 0.0060), (0.0102, 0.0060), (0.0115, 0.0300), (0.0105, 0.0475), (0.0075, 0.0550), (-0.0075, 0.0550), (-0.0105, 0.0475), (-0.0115, 0.0300), (-0.0102, 0.0060)]
    a = cross("stirrup", arch, 0.0535, 0.0625, "steel")
    bevel(a, 0.0010, 1, 40)
    out.append(a)
    thumb = plate("latch thumb piece", [(0.0560, 0.0060), (0.0550, 0.0240), (0.0620, 0.0300), (0.0720, 0.0310), (0.0735, 0.0270), (0.0650, 0.0220), (0.0640, 0.0060)], -0.0180, -0.0132, "edge")
    bevel(thumb, 0.0014, 2, 40)
    out.append(thumb)
    v = [(-0.0085, 0.0590), (0.0085, 0.0590), (0.0085, SIGHT), (0.0022, SIGHT), (0, SIGHT - 0.0034), (-0.0022, SIGHT), (-0.0085, SIGHT)]
    out.append(cross("rear notch", v, 0.0545, 0.0600, "dark"))
    out.append(turned("lanyard lug", [(-0.1190, 0.0042), (-0.1110, 0.0048)], "steel", at=(0, 0, 0.1015), axis="y", sides=12))
    ring = [(0.0085 * math.cos(a), -0.1265 + 0.0085 * math.sin(a), 0.1015) for a in [2 * math.pi * i / 10 + math.pi / 2 for i in range(11)]]
    out.append(rod("lanyard ring", ring, 0.0013, "edge", sides=6, resolution=1))
    return out


def barrel():
    out = []
    m = -0.178
    shape = [(m, 0.0088, B + 0.0092, B - 0.0095, 2.2), (m + 0.0015, 0.0102, B + 0.0106, B - 0.0109, 2.2), (-0.090, 0.0112, B + 0.0112, B - 0.0135, 2.5), (-0.030, 0.0128, B + 0.0120, B - 0.0185, 2.8), (-0.0015, 0.0140, B + 0.0125, B - 0.0215, 3.0)]
    b = loft("barrel", [oval(*r, sides=28) for r in shape], "steel")
    cut(b, turned("bore", [(m - 0.01, 0.0066), (m + 0.03, 0.0066)], "dark", at=(0, B, 0), sides=18))
    out.append(b)
    rib = plate("rib", [(m + 0.002, B + 0.008), (m + 0.004, B + 0.0150), (-0.004, B + 0.0172), (0.0535, B + 0.0172), (0.0535, B + 0.0098), (0.000, B + 0.0098), (-0.004, B + 0.006)], -0.0046, 0.0046, "steel")
    bevel(rib, 0.0010, 1, 40)
    strap = plate("top strap", [(-0.010, B + 0.006), (-0.006, B + 0.0150), (0.0535, B + 0.0150), (0.0535, B + 0.0094), (0.000, B + 0.0094)], -0.0092, 0.0092, "steel")
    bevel(strap, 0.0016, 2, 40)
    out += [rib, strap]
    # Down from the barrel to the hinge.
    knee = plate("hinge arm", [(-0.062, B - 0.012), (-0.036, 0.0040), (-0.032, -0.0100), (-0.026, -0.0180), (-0.014, -0.0180), (-0.0085, -0.0080), (-0.0035, 0.0010), (-0.0015, B - 0.004), (-0.030, B)], -0.0088, 0.0088, "steel")
    bevel(knee, 0.0020, 2, 40)
    out.append(knee)
    # The wings that keep the cylinder's edge off the holster.
    for s in (-1, 1):
        out.append(loft("holster guide", [oval(z, w, C + h, C - h * 0.7, 3, sides=12, x=s * x) for z, x, w, h in ((-0.050, 0.0095, 0.0010, 0.0060), (-0.030, 0.0140, 0.0030, 0.0095), (-0.0045, 0.0215, 0.0034, 0.0110))], "steel"))
    f = plate("front sight", [(m + 0.004, B + 0.013), (m + 0.010, SIGHT - 0.0010), (m + 0.014, SIGHT), (m + 0.017, SIGHT), (m + 0.034, B + 0.0145)], -0.0014, 0.0014, "dark")
    out.append(f)
    # The star that lifts the cases, on its post through the cylinder.
    return out


def cylinder():
    z0, z1 = 0.0015, 0.0490
    c = turned("cylinder", [(z0, R - 0.0028), (z0 + 0.0022, R), (z1 - 0.0010, R), (z1, R - 0.0010)], "steel", at=(0, C, 0), sides=36)
    for i in range(6):
        a = math.pi / 3 * i
        x, y = math.sin(a), math.cos(a)
        # Flutes between the chambers, open to the front.
        cut(c, turned("flute", [(z0 - 0.01, 0.0062), (z1 - 0.0165, 0.0062), (z1 - 0.0110, 0.0030), (z1 - 0.0100, 0.0004)], "dark", at=(x * (R + 0.0022), C + y * (R + 0.0022), 0), sides=12))
        b = a + math.pi / 6
        cut(c, turned("chamber", [(z0 - 0.01, 0.0068), (z1 + 0.01, 0.0068)], "dark", at=(math.sin(b) * 0.0165, C + math.cos(b) * 0.0165, 0), sides=12))
    out = [c]
    out.append(turned("star", [(z1 - 0.002, 0.0070), (z1 + 0.0008, 0.0070), (z1 + 0.0012, 0.0062)], "edge", at=(0, C, 0), sides=12))
    return out


def loader():
    """Six rounds in the ring of a Prideaux loader: along the gun as they go in."""
    rounds = []
    for i in range(6):
        a = math.pi / 3 * (i + 0.5)
        rounds += cartridge("455", (math.sin(a) * 0.0165, math.cos(a) * 0.0165, 0.012), axis="z", way=-1, scale=1.12)
    ring = turned("loader ring", [(0.0085, 0.0215), (0.0095, 0.0232), (0.0150, 0.0232), (0.0160, 0.0220), (0.0165, 0.0120), (0.0225, 0.0112), (0.0235, 0.0100)], "edge", sides=24)
    return rounds + [ring]


def build():
    return {"body": frame(), "bolt": barrel(), "magazine": cylinder(), "loader": loader()}
