"""The Mauser 98 action and the rifles built on it: Germany's Gewehr 98 and
Karabiner 98AZ, and the Ottoman Model 1903. Each has a script of its own that
calls build() here."""
import bpy
from gun_parts import *
from kit import *

B = 0.076  # the bore's height
SIGHT = 0.1125
AXIS_Z = 0.13  # where the game hangs the bolt
KNOB = 0.082  # the knob's distance from the bolt's own line


class Kind:
    """What sets one apart. Places are along the barrel, the muzzle at the far minus."""

    def __init__(self, muzzle, tip, band, guard, sight, turned_down=False):
        self.muzzle, self.tip, self.band, self.guard, self.sight, self.turned_down = muzzle, tip, band, guard, sight, turned_down


KINDS = {
    "gewehr98": Kind(muzzle=-0.78, tip=-0.665, band=-0.462, guard=(-0.470, -0.232), sight="lange"),
    "kar98az": Kind(muzzle=-0.60, tip=-0.585, band=-0.350, guard=(-0.560, -0.205), sight="tangent", turned_down=True),
    "mauser1903": Kind(muzzle=-0.78, tip=-0.665, band=-0.462, guard=(-0.470, -0.036), sight="tangent"),
}


def furniture(k):
    t = k.tip
    whole = [
        (t, 0.0155, B + 0.0165, B - 0.0265, 2.3),
        (t * 0.72, 0.0175, B + 0.0185, B - 0.0290, 2.3),
        (t * 0.45, 0.0205, B + 0.0205, B - 0.0330, 2.4),
        (t * 0.2, 0.0232, B + 0.0215, B - 0.0420, 2.5),
        (-0.03, 0.0245, B + 0.0215, B - 0.0550, 2.9),
        (0.085, 0.0245, B + 0.0205, B - 0.0590, 3.0),
        (0.168, 0.0205, B + 0.0160, B - 0.0560, 2.7),
    ]
    rings = smooth_rings(whole, 2, sides=28)
    lower = loft("forend", rings, "walnut")
    seam = B - 0.0015
    cut(lower, block("above", (-0.1, seam, -0.9), (0.1, 0.3, 0.3), "walnut"))
    # The well the action lies in, and the wood cut low where the clip goes in.
    cut(lower, block("action well", (-0.0165, B - 0.030, -0.052), (0.0165, 0.3, 0.150), "dark"))
    cut(lower, plate("wrist slope", [(0.112, B - 0.0050), (0.138, B - 0.0085), (0.200, B - 0.0180), (0.200, 0.3), (0.112, 0.3)], -0.1, 0.1, "walnut"))
    cut(lower, block("right lip", (0, B - 0.0095, 0.000), (0.1, 0.3, 0.098), "walnut"))
    # The bolt handle's notch.
    cut(lower, block("handle notch", (0, B - 0.012, 0.122), (0.1, 0.3, 0.148), "walnut"))
    # The long finger groove either side.
    for side in (-1, 1):
        g = turned("groove", [(t * 0.52, 0.0005), (t * 0.50, 0.0050), (-0.075, 0.0062), (-0.055, 0.0005)], "walnut", at=(side * 0.0250, B - 0.0145, 0), sides=12)
        cut(lower, g)
    bevel(lower, 0.0015, 1, 40)
    guard_z = k.guard
    upper = loft("handguard", [oval(z, w, B + top, B - 0.012, 2.2, sides=28) for z, w, top in ((guard_z[0], 0.0162, 0.0172), (guard_z[0] + 0.02, 0.0172, 0.0182), (guard_z[1] - 0.02, 0.0196, 0.0202), (guard_z[1], 0.0196, 0.0202))], "walnut")
    cut(upper, block("below", (-0.1, -0.2, -0.9), (0.1, seam + 0.0012, 0.3), "walnut"))
    bevel(upper, 0.0014, 1, 40)
    butt = [
        (0.160, 0.0205, B - 0.004, B - 0.0560, 2.6),
        (0.186, 0.0196, B - 0.012, B - 0.0640, 2.3),
        (0.212, 0.0196, B - 0.021, B - 0.0820, 2.2),
        (0.234, 0.0198, B - 0.028, B - 0.0970, 2.2),
        (0.252, 0.0200, B - 0.032, B - 0.0990, 2.2),
        (0.272, 0.0204, B - 0.034, B - 0.0890, 2.3),
        (0.305, 0.0212, B - 0.035, B - 0.0930, 2.4),
        (0.400, 0.0232, B - 0.040, B - 0.1160, 2.6),
        (0.536, 0.0245, B - 0.049, B - 0.1530, 2.8),
    ]
    stock = loft("butt", smooth_rings(butt, 3, sides=22), "walnut")
    bevel(stock, 0.002, 1, 40)
    return [lower, upper, stock]


def barrel(k):
    m = k.muzzle
    out = []
    # Stepped, as Mausers are.
    steps = [(m, 0.0052), (m + 0.0008, 0.0080), (m + 0.003, 0.0088), (m * 0.62, 0.0092), (m * 0.62 + 0.003, 0.0104), (-0.215, 0.0110), (-0.212, 0.0128), (-0.052, 0.0150)]
    b = turned("barrel", steps, "steel", at=(0, B, 0), sides=22)
    cut(b, turned("bore", [(m - 0.01, 0.0045), (m + 0.022, 0.0045)], "dark", at=(0, B, 0), sides=14))
    out.append(b)
    # Cap over the stock's end, with the lug the bayonet slides on.
    t = k.tip
    cap = loft("nose cap", [oval(z, w, B + top, B - low, 2.3, sides=28) for z, w, top, low in ((t - 0.012, 0.0145, 0.0145, 0.0235), (t - 0.009, 0.0165, 0.0170, 0.0265), (t + 0.020, 0.0170, 0.0178, 0.0278), (t + 0.022, 0.0165, 0.0172, 0.0272))], "steel")
    bevel(cap, 0.0010, 1, 40)
    out.append(cap)
    if k.turned_down:
        # The carbine's stacking hook reaches out under its short nose.
        out.append(rod("stacking hook", [(0, B - 0.024, t + 0.01), (0, B - 0.031, t - 0.012), (0, B - 0.030, t - 0.040), (0, B - 0.021, t - 0.052), (0, B - 0.017, t - 0.049)], 0.0028, "steel", sides=8, resolution=3))
        lug_z = t - 0.012
    else:
        lug = plate("bayonet lug", [(t - 0.010, B - 0.022), (t - 0.052, B - 0.024), (t - 0.054, B - 0.0335), (t - 0.004, B - 0.0335)], -0.0050, 0.0050, "steel")
        bevel(lug, 0.0010, 1, 40)
        out.append(lug)
        out.append(turned("cleaning rod", [(m + 0.018, 0.0024), (m + 0.0185, 0.0034), (m + 0.034, 0.0034), (m + 0.036, 0.0026), (t, 0.0026)], "steel", at=(0, B - 0.0175, 0), sides=10))
    w, low = 0.0186, 0.0308
    z = k.band
    out.append(band("barrel band", z - 0.009, z + 0.009, w, B + 0.0182, B - low, 2.3))
    out += swivel(B - low - 0.006, z)
    # The spring that holds the band, let into the wood behind it.
    spring = block("band spring", (w - 0.0005, B - 0.0135, z + 0.008), (w + 0.0016, B - 0.0095, z + 0.070), "steel")
    bevel(spring, 0.0007, 1, 40)
    out.append(spring)
    f = m + (0.03 if not k.turned_down else 0.022)
    out += front_sight(f, B)
    if k.turned_down:
        for s in (-1, 1):
            ear = plate("ear", [(f - 0.010, B + 0.012), (f - 0.008, SIGHT + 0.003), (f + 0.008, SIGHT + 0.003), (f + 0.014, B + 0.012)], 0.0066 * s, 0.0086 * s, "steel")
            bevel(ear, 0.0007, 1, 40)
            out.append(ear)
    return out


def rear_sight(k):
    out = []
    if k.sight == "lange":
        # The Lange sight: a sleeve on the barrel and two high curved walls
        # the slide rides on, like a fairground track.
        z0, z1 = -0.222, -0.062
        out.append(turned("sight sleeve", [(z0, 0.0135), (z0 + 0.002, 0.0158), (z1 - 0.002, 0.0168), (z1, 0.0150)], "steel", at=(0, B, 0), sides=24))
        track = [(z0 + 0.012, B + 0.008), (z0 + 0.016, B + 0.021), (z0 + 0.040, B + 0.0235), (z0 + 0.070, B + 0.0285), (z0 + 0.092, B + 0.0318), (z0 + 0.112, B + 0.0305), (z0 + 0.128, B + 0.0255), (z0 + 0.140, B + 0.008)]
        for s in (-1, 1):
            wall = plate("sight wall", track, s * 0.0098, s * 0.0126, "steel")
            bevel(wall, 0.0008, 2, 40)
            out.append(wall)
        leaf = plate("sight leaf", [(z0 + 0.018, B + 0.0205), (z0 + 0.018, B + 0.0240), (z0 + 0.118, SIGHT - 0.0042), (z0 + 0.128, SIGHT - 0.0042), (z0 + 0.128, SIGHT - 0.0085), (z0 + 0.116, SIGHT - 0.0085)], -0.0082, 0.0082, "steel")
        bevel(leaf, 0.0006, 1, 40)
        out.append(leaf)
        slide = block("sight slide", (-0.0168, B + 0.0245, z0 + 0.062), (0.0168, B + 0.0345, z0 + 0.078), "steel")
        cut(slide, block("slide room", (-0.0128, 0, z0), (0.0128, B + 0.0292, z1), "steel"))
        bevel(slide, 0.0010, 1, 40)
        out.append(slide)
        for s in (-1, 1):
            out.append(turned("slide catch", ([(0.0160, 0.0040), (0.0200, 0.0040), (0.0206, 0.0032)] if s > 0 else [(-0.0206, 0.0032), (-0.0200, 0.0040), (-0.0160, 0.0040)]), "edge", at=(0, B + 0.0296, z0 + 0.070), axis="x", sides=12))
        notch_z = z0 + 0.123
    else:
        return leaf_sight(-0.198, B + 0.0225)
    # Shoulders level with the sight line and a V between them.
    out.append(v_notch(notch_z))
    return out


def action():
    out = []
    # The ring over the chamber, then the open middle, then the bridge.
    ring = [(-0.056, 0.0165), (-0.054, 0.0186), (-0.002, 0.0192), (0.094, 0.0186), (0.130, 0.0182), (0.133, 0.0170)]
    body = turned("receiver", ring, "steel", at=(0, B, 0), sides=32)
    cut(body, turned("raceway", [(-0.010, 0.0112), (0.2, 0.0112)], "dark", at=(0, B, 0), sides=24))
    cut(body, block("top opening", (-0.0145, B + 0.001, 0.000), (0.0145, 0.2, 0.091), "dark"))
    cut(body, block("left wall", (-0.1, B + 0.0095, 0.000), (0, 0.2, 0.091), "dark"))
    cut(body, block("right wall", (0, B - 0.0035, 0.000), (0.1, 0.2, 0.091), "dark"))
    # The thumb's cut in the left wall.
    cut(body, turned("thumb cut", [(-0.04, 0.0145), (-0.005, 0.0145)], "dark", at=(0, B + 0.0125, 0.074), axis="x", sides=20))
    # The slot the bolt's handle comes down in, and the clip's guide in the bridge.
    cut(body, block("handle way", (0, B - 0.008, 0.119), (0.1, 0.2, 0.2), "dark"))
    cut(body, block("top way", (-0.0095, B + 0.0105, 0.08), (0.0095, 0.2, 0.101), "dark"))
    bevel(body, 0.0009, 1, 35)
    out.append(body)
    flat = block("receiver flat", (-0.0165, B - 0.031, -0.056), (0.0165, B - 0.010, 0.133), "steel")
    cut(flat, block("mag way", (-0.0125, 0, 0.002), (0.0125, 0.2, 0.093), "dark"))
    out.append(flat)
    # Ears that take the clip on the bridge.
    for s in (-1, 1):
        ear = plate("clip guide", [(0.0885, B + 0.010), (0.0885, B + 0.0245), (0.0925, B + 0.0265), (0.1010, B + 0.0245), (0.1080, B + 0.0160)], s * 0.0095, s * 0.0142, "steel")
        bevel(ear, 0.0010, 1, 40)
        out.append(ear)
    out.append(block("follower", (-0.0105, B - 0.030, 0.003), (0.0105, B - 0.0215, 0.092), "edge"))
    # Bolt stop on the left, hinged at its front.
    stop = plate("bolt stop", [(0.096, B - 0.009), (0.096, B + 0.007), (0.104, B + 0.010), (0.128, B + 0.009), (0.131, B + 0.003), (0.128, B - 0.009)], -0.0268, -0.0178, "steel")
    bevel(stop, 0.0018, 2, 40)
    out.append(stop)
    tang = loft("tang", [oval(z, w, top, B - 0.030, 2.6, sides=20) for z, w, top in ((0.128, 0.0150, B - 0.0110), (0.150, 0.0120, B - 0.0112), (0.188, 0.0085, B - 0.0135), (0.196, 0.0050, B - 0.0170))], "steel")
    bevel(tang, 0.0008, 1, 40)
    out.append(tang)
    return out


def below(k):
    out = []
    y = B - 0.0585
    out.append(guard(y, 0.112, 0.205, 0.040))
    out.append(trigger(y + 0.006, 0.150, 0.034))
    for z in (0.098, 0.216):
        out.append(turned("guard screw", [(-0.003, 0.0052), (-0.0022, 0.0060), (0.004, 0.0060)], "edge", at=(0, y - 0.0006, z), axis="y", sides=14))
    plateb = loft("buttplate", [oval(z, w, B - 0.048 - t, B - 0.155 + t, 2.8, sides=28) for z, w, t in ((0.5355, 0.0251, 0), (0.542, 0.0251, 0), (0.5455, 0.0232, 0.003))], "steel")
    bevel(plateb, 0.001, 1, 40)
    out.append(plateb)
    # The washer through the butt that every German rifle wears.
    for s in (-1, 1):
        out.append(turned("butt disc", ([(0.018, 0.0125), (0.0226, 0.0125), (0.0232, 0.0115), (0.0232, 0.0052), (0.0218, 0.0048)] if s > 0 else [(-0.0218, 0.0048), (-0.0232, 0.0052), (-0.0232, 0.0115), (-0.0226, 0.0125), (-0.018, 0.0125)]), "steel", at=(0, B - 0.074, 0.392), axis="x", sides=20))
    out += swivel(B - 0.128, 0.425)
    for z in (0.012, 0.118):
        out.append(screw((-0.0243, B - 0.026, z), -1, 0.0044))
        out.append(screw((0.0243, B - 0.026, z), 1, 0.0044))
    return out


def floorplate():
    """Only its floor shows: the rounds lie inside the wood."""
    y = B - 0.0585
    f = plate("floorplate", [(-0.004, y - 0.0022), (0.0, y - 0.0036), (0.092, y - 0.0036), (0.096, y - 0.0022), (0.096, y + 0.004), (-0.004, y + 0.004)], -0.0145, 0.0145, "steel")
    bevel(f, 0.0012, 1, 40)
    return [f]


def bolt(k):
    out = []
    body = turned("bolt body", [(-0.010, 0.0085), (-0.0085, 0.0098), (0.121, 0.0098), (0.1215, 0.0106), (0.137, 0.0106), (0.1375, 0.0098)], "edge", at=(0, B, 0), sides=24)
    bevel(body, 0.0005, 1, 50)
    # The long claw along its right side, on its collar.
    claw = plate("extractor", [(-0.0095, B - 0.0040), (-0.0095, B + 0.0034), (0.090, B + 0.0030), (0.094, B + 0.0010), (0.090, B - 0.0034)], 0.0085, 0.0124, "steel")
    bevel(claw, 0.0012, 1, 40)
    collar = turned("extractor collar", [(0.040, 0.0100), (0.0405, 0.0108), (0.052, 0.0108), (0.0525, 0.0100)], "steel", at=(0, B, 0), sides=22)
    out += [body, claw, collar]
    z = AXIS_Z
    root = plate("handle root", [(z - 0.0085, B - 0.0055), (z - 0.0085, B + 0.0055), (z + 0.0080, B + 0.0055), (z + 0.0080, B - 0.0055)], 0.0080, 0.0190, "edge")
    bevel(root, 0.0022, 2, 40)
    out.append(root)
    if k.turned_down:
        out.append(rod("bolt handle", [(0.014, B, z), (0.026, B - 0.002, z), (0.036, B - 0.012, z), (0.044, B - 0.032, z), (0.050, B - 0.050, z)], 0.0058, "edge", sides=10, resolution=3, radii=[1.15, 1.05, 0.95, 0.9, 0.85]))
        out.append(ball("bolt knob", (0.0525, B - 0.0585, z), 0.0112, "edge", axis="y"))
    else:
        out.append(turned("bolt handle", [(0.016, 0.0062), (0.030, 0.0056), (0.066, 0.0050), (0.074, 0.0056)], "edge", at=(0, B, z), axis="x", sides=14))
        out.append(ball("bolt knob", (KNOB, B, z), 0.0116, "edge"))
    # The shroud behind, the safety's flag on it, and the cocking piece in the shroud's heart.
    s = turned("shroud", [(0.1385, 0.0098), (0.1395, 0.0122), (0.146, 0.0128), (0.158, 0.0122), (0.170, 0.0104), (0.1715, 0.0092)], "steel", at=(0, B, 0), sides=24)
    under = block("shroud foot", (-0.0058, B - 0.0165, 0.142), (0.0058, B - 0.004, 0.168), "steel")
    bevel(under, 0.0015, 1, 40)
    top = block("safety seat", (-0.0052, B + 0.006, 0.144), (0.0052, B + 0.0165, 0.166), "steel")
    bevel(top, 0.0022, 2, 40)
    out += [s, under, top]
    nut = turned("cocking piece", [(0.168, 0.0070), (0.170, 0.0078), (0.183, 0.0078), (0.1845, 0.0066), (0.188, 0.0062), (0.189, 0.0050)], "edge", at=(0, B, 0), sides=20)
    out.append(nut)
    # Safety over to the left: a flat wing with a grooved thumb end.
    out.append(turned("safety axle", [(0.160, 0.0040), (0.161, 0.0050), (0.172, 0.0050), (0.173, 0.0042)], "steel", at=(0, B + 0.0118, 0), sides=14))
    wing = cross("safety wing", [(-0.002, B + 0.0088), (-0.002, B + 0.0150), (-0.0130, B + 0.0168), (-0.0205, B + 0.0150), (-0.0215, B + 0.0100), (-0.0170, B + 0.0078)], 0.1655, 0.1695, "steel")
    bevel(wing, 0.0012, 2, 40)
    out.append(wing)
    return out


def build(kind="gewehr98"):
    k = KINDS[kind]
    return {
        "body": furniture(k) + barrel(k) + rear_sight(k) + action() + below(k) + floorplate(),
        "bolt": bolt(k),
        **clip("792", 0.0133, material="edge"),
    }
