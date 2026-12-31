"""The SMLE Mk III as the player holds it. Real proportions at 1.1 times life,
the length the game's rifle already has, with the sights where the battle
expects them (0.1125 above the frame)."""
import math

import bpy
from kit import *

B = 0.066  # the bore's height
SIGHT = 0.1125
BOLT = (0.036, 0.045, 0.13)  # where the game hangs the bolt


def furniture():
    # The whole forend with its handguard, then parted along the barrel's line.
    whole = [
        (-0.618, 0.0225, B + 0.021, B - 0.029, 2.3),
        (-0.50, 0.0230, B + 0.022, B - 0.030, 2.3),
        (-0.36, 0.0240, B + 0.023, B - 0.032, 2.4),
        (-0.24, 0.0250, B + 0.024, B - 0.036, 2.5),
        (-0.12, 0.0262, B + 0.024, B - 0.042, 2.6),
        (-0.02, 0.0280, B + 0.024, B - 0.052, 2.9),
        (0.07, 0.0282, B + 0.022, B - 0.055, 3.0),
        (0.158, 0.0245, B + 0.018, B - 0.052, 2.7),
    ]
    lower = loft("forend", smooth_rings(whole, 2, sides=28), "walnut")
    upper = lower.copy()
    upper.data = lower.data.copy()
    bpy.context.scene.collection.objects.link(upper)
    seam = B - 0.002
    cut(lower, block("above", (-0.1, seam, -0.8), (0.1, 0.3, 0.3), "walnut"))
    cut(upper, block("below", (-0.1, -0.2, -0.8), (0.1, seam + 0.0012, 0.3), "walnut"))
    # Handguard: from the nose cap to the rear sight, and a short piece behind it.
    cut(upper, block("receiver room", (-0.1, 0, -0.062), (0.1, 0.3, 0.3), "walnut"))
    cut(upper, block("sight bed", (-0.015, B + 0.012, -0.288), (0.015, 0.3, -0.148), "walnut"))
    # The well the action lies in.
    cut(lower, block("action well", (-0.0225, B - 0.034, -0.066), (0.0225, 0.3, 0.3), "dark"))
    # The wood stands no higher than the steel beside it: low on the right, where the rounds go in.
    cut(lower, block("right lip", (0, B - 0.0075, -0.03), (0.1, 0.3, 0.3), "walnut"))
    cut(lower, block("left lip", (-0.1, B + 0.0065, -0.03), (0, 0.3, 0.3), "walnut"))
    # Finger grooves along both sides.
    for side in (-1, 1):
        g = turned("groove", [(-0.30, 0.0005), (-0.285, 0.0055), (-0.09, 0.0065), (-0.07, 0.0005)], "walnut", at=(side * 0.0283, B - 0.013, 0), sides=14)
        cut(lower, g)
    for ob in (lower, upper):
        bevel(ob, 0.0016, 1, 40)
    butt = [
        (0.170, 0.0205, B - 0.006, B - 0.054, 2.3),
        (0.200, 0.0200, B - 0.013, B - 0.061, 2.2),
        (0.235, 0.0200, B - 0.023, B - 0.077, 2.2),
        (0.275, 0.0208, B - 0.029, B - 0.090, 2.3),
        (0.36, 0.0228, B - 0.037, B - 0.118, 2.5),
        (0.46, 0.0245, B - 0.045, B - 0.150, 2.7),
        (0.540, 0.0250, B - 0.050, B - 0.172, 2.8),
    ]
    stock = loft("butt", smooth_rings(butt, 2, sides=24), "walnut")
    bevel(stock, 0.002, 1, 40)
    return [lower, upper, stock]


def nose():
    cap = [
        (-0.700, 0.0190, B + 0.015, B - 0.034, 2.6),
        (-0.692, 0.0215, B + 0.018, B - 0.037, 2.6),
        (-0.660, 0.0235, B + 0.021, B - 0.035, 2.6),
        (-0.622, 0.0245, B + 0.0235, B - 0.032, 2.5),
        (-0.606, 0.0245, B + 0.0240, B - 0.032, 2.4),
    ]
    out = [loft("nose cap", smooth_rings(cap, 1, sides=28), "steel")]
    cut(out[0], turned("muzzle hole", [(-0.71, 0.0098), (-0.69, 0.0098)], "dark", at=(0, B, 0), sides=20))
    bevel(out[0], 0.0014, 2, 40)
    # The barrel's end, bored.
    barrel = turned("barrel", [(-0.708, 0.0072), (-0.7065, 0.0085), (-0.66, 0.0085)], "steel", at=(0, B, 0), sides=20)
    cut(barrel, turned("bore", [(-0.72, 0.0042), (-0.685, 0.0042)], "dark", at=(0, B, 0), sides=14))
    out.append(barrel)
    # The boss the bayonet's ring goes over.
    out.append(turned("boss", [(-0.717, 0.0052), (-0.7155, 0.0064), (-0.69, 0.0064)], "steel", at=(0, B - 0.024, 0), sides=16))
    # The ears that guard the front sight, leaning out as they climb.
    ear = [(-0.678, B + 0.014), (-0.676, 0.108), (-0.668, 0.1205), (-0.655, 0.1255), (-0.640, 0.1225), (-0.630, 0.112), (-0.622, B + 0.015)]
    e = plate("ear", ear, 0.0128, 0.0164, "steel")
    turn(e, -9, "z", (0.0145, B + 0.018, 0))
    bevel(e, 0.0011, 2, 40)
    out += [e, mirror_x(e)]
    base = plate("front sight base", [(-0.664, B + 0.015), (-0.659, 0.0965), (-0.637, 0.0965), (-0.630, B + 0.015)], -0.0062, 0.0062, "steel")
    bevel(base, 0.001, 1, 40)
    blade = plate("front sight", [(-0.653, 0.094), (-0.651, SIGHT), (-0.644, SIGHT), (-0.640, 0.094)], -0.00125, 0.00125, "dark")
    out += [base, blade]
    for side in (-1, 1):
        out.append(screw((side * 0.0243, B - 0.012, -0.632), side))
    return out


def screw(at, side, r=0.0042, material="edge"):
    profile = [(-0.003, r), (0.0004, r), (0.0011, r * 0.72)] if side > 0 else [(-0.0011, r * 0.72), (-0.0004, r), (0.003, r)]
    s = turned("screw", profile, material, at=at, axis="x", sides=14)
    slot = block("slot", (at[0] - 0.003 if side < 0 else at[0] + 0.0003, at[1] - 0.0006, at[2] - r), (at[0] - 0.0003 if side < 0 else at[0] + 0.003, at[1] + 0.0006, at[2] + r), "dark")
    turn(slot, 25 + 40 * (at[2] % 1), "x", at)
    return cut(s, slot)


def bands():
    out = []
    rings = [(-0.352, 0.0252, B + 0.0245, B - 0.0338, 2.4), (-0.333, 0.0254, B + 0.0246, B - 0.0343, 2.4)]
    strap = loft("middle band", [oval(*r, sides=32) for r in rings], "steel")
    bevel(strap, 0.0009, 2, 40)
    out.append(strap)
    lug = block("swivel lug", (-0.0055, B - 0.044, -0.3485), (0.0055, B - 0.031, -0.3365), "steel")
    bevel(lug, 0.0015, 2, 40)
    out.append(lug)
    y = B - 0.040
    out.append(
        rod(
            "sling swivel",
            [(-0.004, y, -0.3425), (-0.019, y, -0.3425), (-0.021, y - 0.006, -0.3425), (-0.021, y - 0.019, -0.342), (-0.017, y - 0.024, -0.3415), (0.017, y - 0.024, -0.3415), (0.021, y - 0.019, -0.342), (0.021, y - 0.006, -0.3425), (0.019, y, -0.3425), (0.004, y, -0.3425)],
            0.0018,
            "steel",
            sides=8,
            resolution=3,
        )
    )
    return out


def rear_sight():
    out = []
    bed = plate("sight bed", [(-0.292, B + 0.008), (-0.292, B + 0.0245), (-0.286, B + 0.029), (-0.268, B + 0.029), (-0.262, B + 0.0262), (-0.158, B + 0.0262), (-0.152, B + 0.022), (-0.152, B + 0.008)], -0.0128, 0.0128, "steel")
    bevel(bed, 0.0009, 2, 40)
    out.append(bed)
    # The leaf climbs from its hinge to the notch.
    leaf = plate("sight leaf", [(-0.279, B + 0.028), (-0.279, B + 0.032), (-0.176, 0.1055), (-0.1665, 0.1055), (-0.1665, 0.0995), (-0.176, 0.0995)], -0.0088, 0.0088, "steel")
    cut(leaf, plate("leaf slot", [(-0.262, 0.05), (-0.262, 0.2), (-0.192, 0.2), (-0.192, 0.05)], -0.0030, 0.0030, "dark"))
    bevel(leaf, 0.0006, 1, 40)
    out.append(leaf)
    hinge = turned("sight hinge", [(-0.0138, 0.0026), (-0.0132, 0.0032), (0.0132, 0.0032), (0.0138, 0.0026)], "steel", at=(0, B + 0.030, -0.277), axis="x", sides=14)
    out.append(hinge)
    # Shoulders level with the sight line, and a U between them.
    k = 0.0125
    head = [(-k, 0.0985), (k, 0.0985), (k, SIGHT - 0.0012), (k - 0.0012, SIGHT)]
    notch = [(0.0031 * math.cos(a), 0.1085 + 0.0031 * math.sin(a)) for a in [math.pi * i / -8 for i in range(9)]]
    head += [(0.0031, SIGHT)] + notch + [(-0.0031, SIGHT), (-k + 0.0012, SIGHT), (-k, SIGHT - 0.0012)]
    h = cross("sight head", head, -0.1725, -0.1655, "steel")
    bevel(h, 0.0006, 1, 50)
    out.append(h)
    slide = block("sight slide", (-0.0125, 0.0905, -0.216), (0.0125, 0.1005, -0.203), "steel")
    bevel(slide, 0.0012, 2, 40)
    out.append(slide)
    for side in (-1, 1):
        prof = [(0.0, 0.0045), (0.004, 0.0052), (0.0062, 0.0052), (0.007, 0.0044)]
        out.append(turned("slide button", [(side * (0.0115 + a), r) for a, r in prof], "edge", at=(0, 0.0955, -0.2095), axis="x", sides=12))
    # Pressed steel walls beside it, on the wood behind.
    wall = plate("sight guard", [(-0.150, B + 0.012), (-0.147, 0.103), (-0.141, 0.1075), (-0.120, 0.1075), (-0.112, 0.103), (-0.104, B + 0.016)], 0.0150, 0.0172, "steel")
    turn(wall, -6, "z", (0.016, B + 0.02, 0))
    bevel(wall, 0.0007, 2, 40)
    out += [wall, mirror_x(wall)]
    strap = loft("guard strap", [oval(z, 0.0269, B + 0.0252, B - 0.01, 2.6, sides=28) for z in (-0.147, -0.107)], "steel")
    cut(strap, block("strap room", (-0.1, 0, -0.3), (0.1, B - 0.001, 0), "steel"))
    bevel(strap, 0.0007, 1, 40)
    out.append(strap)
    # The volley sight's dial on the left.
    dial = turned("volley dial", [(-0.0268, 0.0105), (-0.0262, 0.0118), (-0.0225, 0.0118)], "steel", at=(0, B - 0.011, -0.312), axis="x", sides=22)
    out.append(dial)
    out.append(turned("volley boss", [(-0.0300, 0.0032), (-0.0294, 0.0042), (-0.0255, 0.0042)], "edge", at=(0, B - 0.011, -0.312), axis="x", sides=14))
    arm = plate("volley arm", [(-0.3155, B - 0.012), (-0.3135, B + 0.013), (-0.3105, B + 0.013), (-0.3085, B - 0.012)], -0.0283, -0.0264, "edge")
    turn(arm, -62, "x", (0, B - 0.011, -0.312))
    out.append(arm)
    return out


def action():
    out = []
    ring = [
        (-0.066, 0.0235, B + 0.0235, B - 0.032, 2.2),
        (-0.060, 0.0252, B + 0.0255, B - 0.034, 2.2),
        (-0.018, 0.0252, B + 0.0255, B - 0.034, 2.3),
        (0.0, 0.0252, B + 0.0250, B - 0.034, 2.7),
        (0.150, 0.0242, B + 0.0230, B - 0.034, 2.9),
        (0.160, 0.0225, B + 0.0190, B - 0.034, 2.7),
    ]
    body = loft("receiver", [oval(*r, sides=32) for r in ring], "steel")
    # Bored for the bolt, open above it, and cut low on the right to load.
    cut(body, turned("raceway", [(-0.014, 0.0152), (0.2, 0.0152)], "dark", at=(0, B, 0), sides=24))
    cut(body, block("top opening", (-0.0135, B, -0.012), (0.0135, 0.2, 0.2), "dark"))
    cut(body, block("left wall", (-0.1, B + 0.013, -0.012), (0, 0.2, 0.2), "dark"))
    cut(body, block("right wall", (0, B - 0.002, -0.012), (0.1, 0.2, 0.118), "dark"))
    cut(body, block("handle way", (0, B - 0.012, 0.112), (0.1, 0.2, 0.2), "dark"))
    cut(body, block("thumb cut", (-0.1, B + 0.004, 0.066), (0, 0.2, 0.112), "dark"))
    bevel(body, 0.0011, 1, 35)
    out.append(body)
    # The arch the chargers stand in.
    arch = [(0.0262, B - 0.010), (0.0262, B + 0.020)]
    arch += [(0.0262 - 0.012 * (1 - math.cos(a)), B + 0.0195 + 0.0105 * math.sin(a)) for a in [math.pi / 2 * i / 5 for i in range(6)]]
    arch += [(0.0098, B + 0.030), (0.0098, B + 0.0262), (0.0125, B + 0.0262), (0.0125, B + 0.0228), (0.0098, B + 0.0228), (0.0098, B + 0.0185), (0.0172, B + 0.0150), (0.0205, B - 0.010)]
    a = cross("charger bridge", arch, 0.032, 0.056, "steel")
    bevel(a, 0.0008, 2, 40)
    other = mirror_x(a)
    web = cross("bridge web", [(-0.0105, B + 0.0180), (0.0105, B + 0.0180), (0.0105, B + 0.0232), (-0.0105, B + 0.0232)], 0.034, 0.054, "steel")
    bevel(web, 0.0008, 1, 40)
    out += [a, other, web]
    # The follower, bright at the bottom of the open action.
    out.append(block("follower", (-0.0105, B - 0.030, -0.010), (0.0105, B - 0.0215, 0.09), "edge"))
    # The socket the butt goes into.
    sock = loft("butt socket", [oval(z, w, B - 0.003 - (z - 0.156) * 0.2, B - 0.0565, 2.5, sides=30) for z, w in ((0.156, 0.0222), (0.160, 0.0236), (0.176, 0.0232), (0.181, 0.0222))], "steel")
    bevel(sock, 0.0012, 2, 40)
    out.append(sock)
    # Safety catch, on the left where the thumb finds it.
    out.append(turned("safety boss", [(-0.0310, 0.0062), (-0.0302, 0.0078), (-0.0225, 0.0078)], "steel", at=(0, B - 0.006, 0.142), axis="x", sides=18))
    lever = plate("safety lever", [(0.1385, B - 0.007), (0.1400, B + 0.012), (0.1385, B + 0.020), (0.1465, B + 0.021), (0.1460, B + 0.010), (0.1462, B - 0.007)], -0.0318, -0.0282, "steel")
    turn(lever, 74, "x", (0, B - 0.006, 0.142))
    bevel(lever, 0.001, 2, 40)
    out.append(lever)
    for z, y in ((-0.045, B - 0.012), (0.122, B - 0.022)):
        out.append(screw((-0.0252, y, z), -1, 0.0048))
    return out


def below():
    out = []
    y = B - 0.055
    # Trigger guard: one strap from the magazine round to the socket.
    out.append(rod("trigger guard", [(0, y + 0.001, 0.092), (0, y - 0.002, 0.108), (0, y - 0.022, 0.112), (0, y - 0.040, 0.124), (0, y - 0.044, 0.150), (0, y - 0.040, 0.178), (0, y - 0.022, 0.192), (0, y - 0.004, 0.200), (0, y + 0.002, 0.214)], 0, "steel", strap=(0.0052, 0.0014), resolution=4))
    out.append(rod("trigger", [(0, y + 0.004, 0.142), (0, y - 0.010, 0.144), (0, y - 0.022, 0.141), (0, y - 0.030, 0.134)], 0, "edge", strap=(0.0032, 0.0016), resolution=4))
    plateb = loft("buttplate", [oval(z, w, B - 0.049 - t, B - 0.174 + t, 2.8, sides=28) for z, w, t in ((0.5395, 0.0256, 0), (0.546, 0.0256, 0), (0.550, 0.0235, 0.003))], "brass")
    bevel(plateb, 0.001, 1, 40)
    out.append(plateb)
    out.append(turned("marking disc", [(0.0210, 0.0125), (0.0238, 0.0125), (0.0242, 0.0115)], "brass", at=(0, B - 0.085, 0.40), axis="x", sides=24))
    return out


def magazine():
    top, front, rear = B - 0.044, 0.012, 0.092
    m = plate("magazine", [(front, top), (front + 0.004, B - 0.112), (front + 0.010, B - 0.1165), (rear - 0.006, B - 0.098), (rear, B - 0.092), (rear, top)], -0.0150, 0.0150, "steel")
    bevel(m, 0.0035, 3, 40)
    out = [m]
    for z in (0.034, 0.066):
        for side in (-1, 1):
            r = plate("rib", [(z - 0.0035, top), (z - 0.0025, B - 0.103), (z + 0.0025, B - 0.101), (z + 0.0035, top)], side * 0.0135, side * 0.0162, "steel")
            bevel(r, 0.001, 1, 40)
            out.append(r)
    return out


def bolt():
    out = []
    body = turned("bolt body", [(-0.006, 0.0095), (-0.004, 0.0108), (0.012, 0.0108), (0.0125, 0.0126), (0.112, 0.0126), (0.1135, 0.0138), (0.139, 0.0138), (0.1405, 0.0126)], "edge", at=(0, B, 0), sides=26)
    # The long extractor and a gas hole.
    cut(body, turned("gas hole", [(0.0, 0.003), (0.03, 0.003)], "dark", at=(0, B, 0.034), axis="y", sides=12))
    bevel(body, 0.0005, 1, 50)
    ext = plate("extractor", [(-0.0055, B + 0.003), (-0.0055, B + 0.0075), (0.026, B + 0.0065), (0.028, B + 0.004)], 0.0085, 0.0128, "steel")
    bevel(ext, 0.0008, 1, 40)
    rib = plate("bolt rib", [(0.030, B + 0.009), (0.032, B + 0.0155), (0.108, B + 0.0155), (0.112, B + 0.009)], -0.0032, 0.0032, "edge")
    turn(rib, -38, "z", (0, B, 0))
    bevel(rib, 0.0012, 2, 40)
    out += [body, ext, rib]
    out.append(rod("bolt handle", [(0.004, B, 0.126), (0.017, B - 0.004, 0.126), (0.034, B - 0.014, 0.128), (0.045, B - 0.034, 0.133), (0.0555, B - 0.060, 0.139)], 0.0056, "steel", sides=10, resolution=3, radii=[1.25, 1.15, 1.0, 0.9, 0.85]))
    ball = turned("bolt knob", [(-0.0115 * math.cos(a), 0.0115 * math.sin(a) + 0.0002) for a in [math.pi * i / 8 for i in range(9)]], "steel", at=(0.058, B - 0.066, 0.1405), axis="y", sides=16)
    out.append(ball)
    # Cocking piece: a slim sleeve and a flat, ribbed grip to pull it back by.
    prof = [(0.1395, 0.0085), (0.141, 0.0102), (0.163, 0.0102), (0.1645, 0.0088), (0.172, 0.0088)]
    out.append(turned("cocking piece", prof + [(0.1725, 0.0088)], "steel", at=(0, B, 0), sides=22))
    ridges = [(0.171, 0.0095), (0.172, 0.0118)]
    for i in range(4):
        z = 0.1735 + i * 0.0038
        ridges += [(z, 0.0128), (z + 0.0016, 0.0128), (z + 0.0022, 0.0114), (z + 0.0032, 0.0114)]
    ridges += [(0.1892, 0.0122), (0.1902, 0.0105)]
    grip = turned("cocking grip", ridges, "steel", at=(0, B, 0), sides=22)
    for side in (-1, 1):
        cut(grip, block("flat", (side * 0.0088, 0, 0.1) if side > 0 else (-0.1, 0, 0.1), (0.1, 0.2, 0.3) if side > 0 else (-0.0088, 0.2, 0.3), "steel"))
    out.append(grip)
    return out


def build():
    return {
        "body": furniture() + nose() + bands() + rear_sight() + action() + below(),
        "magazine": magazine(),
        "bolt": bolt(),
    }
