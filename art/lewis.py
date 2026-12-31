"""The Lewis Mk I: a fat cooling jacket, a pan of 47 rounds on top."""
from gun_parts import *
from kit import *

B = 0.036
SIGHT = 0.1125
J = B - 0.010  # the jacket's middle lies under the barrel's
PAN = (0, 0.0, -0.055)
VIEWS = {
    "action": ((-0.34, 0.36, 0.30), (0, 0.04, -0.02), 44),
    "right": ((0.42, 0.26, 0.34), (0, 0.03, 0.0), 46),
    "nose": ((-0.34, 0.28, -0.98), (0, 0.03, -0.62), 40),
    "clip": ((0.25, -0.22, 0.20), (0, 0.06, -0.055), 50),
}


def jacket():
    out = []
    tube = turned("jacket", [(-0.690, 0.0400), (-0.688, 0.0470), (-0.684, 0.0505), (-0.236, 0.0505), (-0.232, 0.0490), (-0.232, 0.0440), (-0.250, 0.0430)], "steel", at=(0, J, 0), sides=36)
    out.append(tube)
    # The slot along its underside, dark within.
    slot = block("jacket slot", (-0.0085, J - 0.0515, -0.640), (0.0085, J - 0.047, -0.300), "dark")
    out.append(slot)
    mouth = turned("jacket mouth", [(-0.800, 0.0300), (-0.7995, 0.0338), (-0.794, 0.0345), (-0.705, 0.0345), (-0.690, 0.0400), (-0.680, 0.0440)], "steel", at=(0, J, 0), sides=32)
    cut(mouth, turned("mouth hole", [(-0.81, 0.0300), (-0.715, 0.0300)], "dark", at=(0, J, 0), sides=28))
    out.append(mouth)
    # Clamps that close the jacket, each with its screw.
    for z in (-0.698, -0.246):
        r = 0.0522 if z < -0.5 else 0.0530
        clamp = turned("jacket clamp", [(z - 0.0100, r - 0.0025), (z - 0.0090, r), (z + 0.0090, r), (z + 0.0100, r - 0.0025)], "steel", at=(0, J, 0), sides=36)
        out.append(clamp)
        lug = block("clamp lug", (-0.0135, J - r - 0.0085, z - 0.0065), (0.0135, J - r + 0.004, z + 0.0065), "steel")
        bevel(lug, 0.0020, 1, 40)
        out.append(lug)
    # Aluminium fins, seen in the open back of the jacket.
    for i in range(18):
        a = math.pi / 9 * i
        fin = block("fin", (-0.0009, 0.018, -0.262), (0.0009, 0.0440, -0.214), "edge")
        turn(fin, math.degrees(a), "z", (0, 0, 0))
        fin.data.transform(Matrix.Translation(to_blender((0, J, 0))))
        out.append(fin)
    out.append(turned("fin core", [(-0.270, 0.0230), (-0.205, 0.0230), (-0.196, 0.0200), (-0.160, 0.0200)], "steel", at=(0, J + 0.004, 0), sides=24))
    b = turned("barrel", [(-0.806, 0.0060), (-0.805, 0.0085), (-0.70, 0.0095)], "steel", at=(0, B, 0), sides=18)
    cut(b, turned("bore", [(-0.82, 0.0042), (-0.78, 0.0042)], "dark", at=(0, B, 0), sides=12))
    out.append(b)
    out.append(turned("gas cylinder", [(-0.240, 0.0105), (-0.120, 0.0105)], "steel", at=(0, J - 0.028, 0), sides=18))
    return out


def sights():
    out = []
    # The front blade between two ears on the forward clamp.
    z = -0.700
    top = J + 0.050
    base = plate("front sight base", [(z - 0.013, top - 0.002), (z - 0.009, top + 0.0065), (z + 0.011, top + 0.0065), (z + 0.015, top - 0.002)], -0.0135, 0.0135, "steel")
    bevel(base, 0.0012, 1, 40)
    ear = plate("front ear", [(z - 0.010, top + 0.004), (z - 0.007, SIGHT + 0.004), (z + 0.004, SIGHT + 0.006), (z + 0.010, top + 0.004)], 0.0095, 0.0125, "steel")
    turn(ear, -7, "z", (0.011, top, 0))
    bevel(ear, 0.0009, 1, 40)
    blade = plate("front sight", [(z - 0.006, top + 0.004), (z - 0.004, SIGHT), (z + 0.003, SIGHT), (z + 0.007, top + 0.004)], -0.0014, 0.0014, "dark")
    out += [base, ear, mirror_x(ear), blade]
    # The leaf stands at the back of the receiver, its slide crossing it.
    r = 0.092
    bed = block("rear sight bed", (-0.0150, 0.0640, r - 0.030), (0.0150, 0.0725, r + 0.014), "steel")
    bevel(bed, 0.0018, 1, 40)
    out.append(bed)
    for s in (-1, 1):
        post = block("rear sight post", (min(s * 0.0092, s * 0.0132), 0.070, r - 0.0025), (max(s * 0.0092, s * 0.0132), SIGHT + 0.002, r + 0.0025), "steel")
        bevel(post, 0.0009, 1, 40)
        out.append(post)
    v = [(-0.0150, SIGHT - 0.0130), (0.0150, SIGHT - 0.0130), (0.0150, SIGHT), (0.0030, SIGHT), (0, SIGHT - 0.0048), (-0.0030, SIGHT), (-0.0150, SIGHT)]
    slide = cross("rear notch", v, r - 0.0045, r + 0.0045, "dark")
    bevel(slide, 0.0007, 1, 40)
    out.append(slide)
    out.append(turned("sight wheel", [(0.0135, 0.0050), (0.0140, 0.0058), (0.0190, 0.0058), (0.0195, 0.0050)], "edge", at=(0, SIGHT - 0.008, r), axis="x", sides=14))
    return out


def receiver():
    out = []
    body = loft("receiver", [oval(z, w, top, low, 5.0, sides=32) for z, w, top, low in ((-0.182, 0.0265, 0.0600, -0.0180), (-0.176, 0.0290, 0.0635, -0.0205), (0.120, 0.0290, 0.0635, -0.0205), (0.130, 0.0270, 0.0600, -0.0190))], "steel")
    # The slot the cocking handle runs in, and the way out for the cases below the pan.
    cut(body, block("handle slot", (0.0270, 0.0405, -0.105), (0.04, 0.0495, 0.055), "dark"))
    cut(body, block("ejection port", (0.0262, 0.0120, -0.090), (0.04, 0.0330, -0.030), "dark"))
    bevel(body, 0.0010, 1, 40)
    out.append(body)
    cover = plate("top cover", [(-0.170, 0.0620), (-0.166, 0.0675), (0.050, 0.0675), (0.056, 0.0620)], -0.0215, 0.0215, "steel")
    bevel(cover, 0.0016, 1, 40)
    out.append(cover)
    # The post the pan drops on.
    out.append(turned("pan post", [(0.066, 0.0150), (0.078, 0.0150), (0.0785, 0.0140), (0.100, 0.0125), (0.102, 0.0110)], "edge", at=(PAN[0], 0, PAN[2]), axis="y", sides=20))
    # The clockwork spring in its round case, under the left side.
    case = turned("spring case", [(-0.0310, 0.0270), (-0.0290, 0.0300), (0.0190, 0.0300), (0.0210, 0.0270)], "steel", at=(0, -0.026, -0.070), axis="x", sides=28)
    out.append(case)
    out.append(turned("spring axle", [(-0.0345, 0.0070), (-0.0335, 0.0085), (-0.0300, 0.0085)], "edge", at=(0, -0.026, -0.070), axis="x", sides=16))
    for s in (-1, 1):
        for z, y in ((-0.150, -0.005), (-0.020, 0.048), (0.100, -0.004), (0.104, 0.046)):
            out.append(turned("pin", ([(0.0280, 0.0042), (0.0302, 0.0042), (0.0308, 0.0034)] if s > 0 else [(-0.0308, 0.0034), (-0.0302, 0.0042), (-0.0280, 0.0042)]), "edge", at=(0, y, z), axis="x", sides=10))
    return out


def furniture():
    out = []
    grip = plate("pistol grip", curve([(0.106, -0.018), (0.106, -0.040), (0.114, -0.075), (0.122, -0.112)]) + curve([(0.164, -0.112), (0.161, -0.090), (0.152, -0.058), (0.149, -0.036), (0.156, -0.018)]), -0.0180, 0.0180, "walnut")
    bevel(grip, 0.0085, 3, 40)
    out.append(grip)
    out.append(guard(-0.0190, 0.050, 0.108, 0.034, 0.0062, 0.0016))
    out.append(trigger(-0.0180, 0.086, 0.028, 0.0040))
    neck = loft("stock socket", [oval(z, w, top, low, 3.0, sides=26) for z, w, top, low in ((0.126, 0.0262, 0.0580, -0.0190), (0.165, 0.0245, 0.0500, -0.0170), (0.172, 0.0235, 0.0480, -0.0160))], "steel")
    bevel(neck, 0.0012, 1, 40)
    out.append(neck)
    butt = [(0.168, 0.0232, 0.0470, -0.0155, 2.8), (0.200, 0.0232, 0.0420, -0.0200, 2.6), (0.260, 0.0238, 0.0385, -0.0370, 2.6), (0.340, 0.0245, 0.0350, -0.0580, 2.7), (0.455, 0.0255, 0.0300, -0.0850, 2.9)]
    stock = loft("butt", smooth_rings(butt, 3, sides=24), "walnut")
    bevel(stock, 0.002, 1, 40)
    out.append(stock)
    p = loft("buttplate", [oval(z, w, 0.0312 - t, -0.0865 + t, 2.9, sides=26) for z, w, t in ((0.4545, 0.0262, 0), (0.4610, 0.0262, 0), (0.4645, 0.0242, 0.003))], "steel")
    bevel(p, 0.001, 1, 40)
    out.append(p)
    # The bipod, folded back along the jacket.
    for s in (-1, 1):
        out.append(rod("bipod leg", [(s * 0.016, J - 0.057, -0.690), (s * 0.034, J - 0.050, -0.660), (s * 0.040, J - 0.046, -0.500), (s * 0.040, J - 0.046, -0.330)], 0.0052, "steel", sides=8, resolution=2))
        foot = block("bipod foot", (s * 0.040 - 0.0095, J - 0.060, -0.334), (s * 0.040 + 0.0095, J - 0.032, -0.329), "steel")
        bevel(foot, 0.0012, 1, 40)
        out.append(foot)
    return out


def pan():
    out = []
    y0, y1 = 0.0745, 0.1040
    r = 0.1080
    # Stepped like a hat: the rim, a raised ring and the hub.
    lid = turned("pan", [(y0, r - 0.0014), (y0, r), (y1 - 0.0120, r), (y1 - 0.0090, r - 0.0030), (y1 - 0.0070, r - 0.0120), (y1 - 0.0010, 0.0520), (y1, 0.0480), (y1, 0.0300), (y1 - 0.0050, 0.0270), (y1 - 0.0050, 0.0170), (y1 + 0.0020, 0.0155), (y1 + 0.0030, 0.0130)], "steel", at=PAN, axis="y", sides=48)
    out.append(lid)
    # Pressed ribs, one for each space between two rounds.
    n = 24
    for i in range(n):
        a = 2 * math.pi * i / n
        rib = plate("pan rib", [(0.0560, y1 - 0.0060), (0.0560, y1 + 0.0006), (0.0600, y1 + 0.0010), (0.0930, y1 - 0.0050), (0.0990, y1 - 0.0078), (0.0990, y1 - 0.0110)], -0.0020, 0.0020, "steel")
        turn(rib, math.degrees(a), "y", (0, 0, 0))
        rib.data.transform(Matrix.Translation(to_blender(PAN)))
        out.append(rib)
        # The rounds, noses to the middle, seen from below.
        for name, prof, m in (("case", [(0.1055, 0.0066), (0.1040, 0.0066), (0.0560, 0.0054), (0.0520, 0.0046), (0.0450, 0.0044)], "brass"), ("bullet", [(0.0450, 0.0040), (0.0360, 0.0036), (0.0240, 0.0004)], "edge")):
            c = turned(name, [(-p, q) for p, q in prof], m, at=(0, y0 + 0.0050, 0), axis="z", sides=6)
            turn(c, math.degrees(a), "y", (0, 0, 0))
            c.data.transform(Matrix.Translation(to_blender(PAN)))
            out.append(c)
    out.append(turned("pan floor", [(y0 + 0.0095, r - 0.0020), (y0 + 0.0100, r - 0.0020)], "dark", at=PAN, axis="y", sides=32))
    out.append(turned("pan hub", [(y0 + 0.0005, 0.0160), (y0, 0.0220), (y0 + 0.010, 0.0230)], "edge", at=PAN, axis="y", sides=20))
    latch = block("pan latch", (-0.0050, y1 - 0.004, 0.0100), (0.0050, y1 + 0.0050, 0.0320), "edge")
    bevel(latch, 0.0016, 1, 40)
    latch.data.transform(Matrix.Translation(to_blender(PAN)))
    out.append(latch)
    return out


def bolt():
    out = []
    out.append(turned("cocking arm", [(0.0240, 0.0040), (0.0650, 0.0040)], "edge", at=(0, 0.045, 0.030), axis="x", sides=12))
    out.append(turned("cocking knob", [(0.0600, 0.0055), (0.0620, 0.0085), (0.0860, 0.0100), (0.0920, 0.0090), (0.0940, 0.0060)], "steel", at=(0, 0.045, 0.030), axis="x", sides=16))
    plate_ = plate("cocking slide", [(0.0160, 0.0410), (0.0160, 0.0490), (0.0440, 0.0490), (0.0440, 0.0410)], 0.0255, 0.0305, "edge")
    bevel(plate_, 0.0012, 1, 40)
    out.append(plate_)
    return out


def build():
    return {"body": jacket() + sights() + receiver() + furniture(), "bolt": bolt(), "magazine": pan()}
