"""The MG 08/15: the heavy Maxim given a butt, a grip and a drum of a hundred
rounds, its water jacket still on."""
from gun_parts import *
from kit import *

B = 0.030
SIGHT = 0.1125
R = 0.0465
HINGE = (0, 0.0800, -0.145)
DRUM = (0.1220, -0.0500, -0.110)
VIEWS = {
    "action": ((-0.36, 0.38, 0.40), (0.02, 0.02, -0.02), 46),
    "right": ((0.52, 0.30, 0.40), (0.03, 0.0, -0.02), 48),
    "nose": ((-0.36, 0.28, -1.05), (0, 0.02, -0.62), 40),
    "clip": ((0.44, 0.16, 0.26), (0.10, -0.03, -0.11), 40),
}


def jacket():
    out = []
    tube = turned("jacket", [(-0.7180, 0.0360), (-0.7160, 0.0440), (-0.7100, R + 0.0015), (-0.6960, R + 0.0015), (-0.6950, R), (-0.2010, R), (-0.2000, R + 0.0020), (-0.1720, R + 0.0020), (-0.1700, 0.0440), (-0.1600, 0.0420)], "steel", at=(0, B, 0), sides=40)
    out.append(tube)
    # The cone that catches the gas at the muzzle and throws the barrel back.
    cone = turned("booster", [(-0.8180, 0.0130), (-0.8170, 0.0200), (-0.8120, 0.0215), (-0.7700, 0.0235), (-0.7450, 0.0240), (-0.7440, 0.0275), (-0.7180, 0.0285), (-0.7150, 0.0290)], "steel", at=(0, B, 0), sides=28)
    cut(cone, turned("booster hole", [(-0.83, 0.0110), (-0.780, 0.0065)], "dark", at=(0, B, 0), sides=18))
    out.append(cone)
    # The filler on top at the back, the drain below at the front, the steam outlet on the right.
    out.append(turned("filler", [(0.0400, 0.0125), (0.0510, 0.0125), (0.0515, 0.0145), (0.0570, 0.0145), (0.0580, 0.0130)], "edge", at=(0.0130, B, -0.2350), axis="y", sides=16))
    drain = turned("drain", [(-0.0570, 0.0090), (-0.0560, 0.0105), (-0.0430, 0.0105)], "edge", at=(0, B, -0.6700), axis="y", sides=14)
    steam = turned("steam outlet", [(0.0400, 0.0100), (0.0540, 0.0100), (0.0550, 0.0085)], "steel", at=(0, B - 0.0050, -0.6500), axis="x", sides=14)
    out += [drain, steam]
    # The front sight stands on a tall foot.
    z = -0.6900
    top = B + R
    foot = plate("front sight foot", [(z - 0.0180, top - 0.0040), (z - 0.0080, top + 0.0180), (z + 0.0080, top + 0.0180), (z + 0.0220, top - 0.0040)], -0.0060, 0.0060, "steel")
    bevel(foot, 0.0012, 1, 40)
    out += [foot, plate("front sight", [(z - 0.0060, top + 0.0160), (z - 0.0020, SIGHT), (z + 0.0030, SIGHT), (z + 0.0080, top + 0.0160)], -0.0013, 0.0013, "dark")]
    # The bipod, clamped round the jacket and folded forward.
    zb = -0.4400
    out.append(turned("bipod clamp", [(zb - 0.0130, R + 0.0010), (zb - 0.0120, R + 0.0030), (zb + 0.0120, R + 0.0030), (zb + 0.0130, R + 0.0010)], "steel", at=(0, B, 0), sides=40))
    lug = block("bipod lug", (-0.0170, B - R - 0.0200, zb - 0.0100), (0.0170, B - R + 0.0030, zb + 0.0100), "steel")
    bevel(lug, 0.0030, 2, 40)
    out.append(lug)
    y = B - R - 0.0130
    for s in (-1, 1):
        out.append(rod("bipod leg", [(s * 0.0140, y, zb), (s * 0.0330, y + 0.0020, zb - 0.0300), (s * 0.0420, y + 0.0040, zb - 0.1500), (s * 0.0460, y + 0.0040, zb - 0.2550)], 0.0062, "steel", sides=8, resolution=2))
        shoe = block("bipod foot", (s * 0.0460 - 0.0110, y - 0.0100, zb - 0.2590), (s * 0.0460 + 0.0110, y + 0.0190, zb - 0.2530), "steel")
        bevel(shoe, 0.0014, 1, 40)
        out.append(shoe)
    return out


def receiver():
    out = []
    w = 0.0360
    low, top = -0.0330, 0.0760
    box = plate("receiver", [(-0.1640, low + 0.0040), (-0.1600, low), (0.1500, low), (0.1540, low + 0.0040), (0.1540, top - 0.0040), (0.1500, top), (-0.1600, top), (-0.1640, top - 0.0040)], -w, w, "steel")
    cut(box, block("works", (-0.0270, 0.0350, -0.0900), (0.0270, 0.2, 0.0500), "dark"))
    cut(box, block("handle slot", (w - 0.0060, 0.0390, -0.0100), (0.1, 0.0510, 0.1250), "dark"))
    bevel(box, 0.0016, 1, 40)
    out.append(box)
    # The side plates' riveted edges, and the ribs the works slide between.
    for s in (-1, 1):
        lo, hi = sorted((s * (w - 0.0010), s * (w + 0.0022)))
        for y0, y1 in ((low + 0.0050, low + 0.0230), (top - 0.0170, top - 0.0030)):
            rail = block("side rail", (lo, y0, -0.1520), (hi, y1, 0.1440), "steel")
            bevel(rail, 0.0008, 1, 40)
            out.append(rail)
        for i in range(5):
            z = -0.1300 + i * 0.0640
            pin = [(w + 0.0015, 0.0040), (w + 0.0034, 0.0036), (w + 0.0040, 0.0020)]
            out.append(turned("rivet", pin if s > 0 else [(-a, r) for a, r in reversed(pin)], "edge", at=(0, low + 0.0140, z), axis="x", sides=9))
    # The lock, bright under the lid.
    lock = plate("lock", [(-0.0400, 0.0340), (-0.0400, 0.0590), (-0.0320, 0.0640), (0.0050, 0.0640), (0.0100, 0.0560), (0.0420, 0.0520), (0.0420, 0.0340)], -0.0190, 0.0190, "edge")
    bevel(lock, 0.0020, 2, 40)
    out.append(lock)
    # The feed block: the belt goes in from the right and lies over the breech.
    feed = block("feed block", (-0.0440, 0.0480, -0.1420), (0.0640, 0.0690, -0.0900), "steel")
    cut(feed, block("feed way", (-0.0300, 0.0590, -0.1360), (0.2, 0.2, -0.0960), "dark"))
    bevel(feed, 0.0014, 1, 40)
    out.append(feed)
    for i in range(4):
        out.append(turned("round in the block", [(-0.1360, 0.0010), (-0.1230, 0.0046), (-0.1000, 0.0062), (-0.0960, 0.0062)], "brass", at=(-0.0140 + i * 0.0165, 0.0650, 0), sides=9))
    # Behind the lid the roof is fixed, and the rear sight stands on it.
    roof = plate("roof", [(0.0560, top - 0.0020), (0.0580, 0.0900), (0.1440, 0.0900), (0.1540, 0.0820), (0.1540, top - 0.0020)], -w + 0.0010, w - 0.0010, "steel")
    bevel(roof, 0.0030, 2, 40)
    out.append(roof)
    leaf = plate("sight leaf", [(0.0600, 0.0890), (0.0600, 0.0940), (0.0980, SIGHT - 0.0040), (0.1080, SIGHT - 0.0040), (0.1080, 0.0890)], -0.0100, 0.0100, "steel")
    bevel(leaf, 0.0010, 1, 40)
    slide = block("sight slide", (-0.0150, 0.0930, 0.0760), (0.0150, 0.1010, 0.0870), "edge")
    bevel(slide, 0.0012, 1, 40)
    out += [leaf, slide, v_notch(0.1040, 0.0120)]
    # The hook the drum hangs on.
    hook = cross("drum hook", [(w - 0.002, -0.0290), (w - 0.002, -0.0130), (0.0600, -0.0130), (0.0780, -0.0400), (0.0780, -0.0560), (0.0710, -0.0560), (0.0710, -0.0410), (0.0560, -0.0220), (w + 0.006, -0.0290)], DRUM[2] - 0.0170, DRUM[2] + 0.0170, "steel")
    bevel(hook, 0.0010, 1, 40)
    out.append(hook)
    return out


def furniture():
    out = []
    y = -0.0320
    grip = plate("pistol grip", curve([(0.1080, y + 0.002), (0.1080, y - 0.0200), (0.1150, y - 0.0560), (0.1220, y - 0.0980)]) + curve([(0.1660, y - 0.0980), (0.1630, y - 0.0700), (0.1540, y - 0.0380), (0.1530, y - 0.0160), (0.1580, y + 0.002)]), -0.0190, 0.0190, "walnut")
    bevel(grip, 0.0088, 3, 40)
    out.append(grip)
    out += [guard(y, 0.0480, 0.1090, 0.0350, 0.0066, 0.0017), trigger(y + 0.001, 0.0860, 0.0290, 0.0042)]
    tang = block("stock bracket", (-0.0300, -0.0260, 0.1500), (0.0300, 0.0640, 0.1640), "steel")
    bevel(tang, 0.0030, 2, 40)
    out.append(tang)
    butt = [(0.1600, 0.0250, 0.0580, -0.0230, 3.2), (0.1850, 0.0230, 0.0530, -0.0180, 2.9), (0.2300, 0.0215, 0.0480, -0.0200, 2.6), (0.3100, 0.0230, 0.0430, -0.0480, 2.6), (0.4600, 0.0255, 0.0350, -0.0930, 2.9)]
    stock = loft("butt", smooth_rings(butt, 3, sides=26), "walnut")
    bevel(stock, 0.002, 1, 40)
    out += [stock, butt_plate(0.4595, 0.0262, 0.0360, -0.0945)]
    return out


def cover():
    hx, hy, hz = HINGE
    lid = plate("lid", [(hz - 0.0020, 0.0755), (hz - 0.0050, 0.0830), (hz + 0.0060, 0.0905), (0.0440, 0.0905), (0.0540, 0.0860), (0.0550, 0.0755)], -0.0350, 0.0350, "steel")
    bevel(lid, 0.0030, 2, 40)
    under = block("lid springs", (-0.0140, 0.0700, -0.0600), (0.0140, 0.0760, 0.0200), "edge")
    bevel(under, 0.0016, 1, 40)
    pin = turned("lid hinge", [(-0.0400, 0.0050), (-0.0390, 0.0062), (0.0390, 0.0062), (0.0400, 0.0050)], "edge", at=(0, hy + 0.0010, hz), axis="x", sides=14)
    latch = block("lid latch", (-0.0130, 0.0890, 0.0300), (0.0130, 0.0960, 0.0480), "edge")
    bevel(latch, 0.0022, 2, 40)
    return [lid, under, pin, latch]


def drum():
    """The round tin with its belt wound inside, the last rounds climbing out of it."""
    x, y, z = DRUM
    r = 0.0880
    lo, hi = x - 0.0400, x + 0.0400
    out = [turned("drum", [(lo, r - 0.0100), (lo + 0.0010, r - 0.0020), (lo + 0.0040, r), (lo + 0.0110, r), (lo + 0.0120, r - 0.0030), (hi - 0.0120, r - 0.0030), (hi - 0.0110, r), (hi - 0.0040, r), (hi - 0.0010, r - 0.0020), (hi, r - 0.0100), (hi - 0.0030, r - 0.0160), (hi - 0.0030, 0.0280), (hi, 0.0240), (hi + 0.0010, 0.0160)], "steel", at=(0, y, z), axis="x", sides=40)]
    # The crank that winds the belt in, and pressed ribs.
    out.append(turned("drum axle", [(hi - 0.0010, 0.0120), (hi + 0.0100, 0.0120), (hi + 0.0110, 0.0100)], "edge", at=(0, y, z), axis="x", sides=16))
    arm = block("drum crank", (hi + 0.0040, y - 0.0060, z - 0.0050), (hi + 0.0080, y + 0.0060, z + 0.0480), "edge")
    bevel(arm, 0.0016, 1, 40)
    turn(arm, -35, "x", (0, y, z))
    out.append(arm)
    for i in range(6):
        rib = block("drum rib", (hi - 0.0045, y - 0.0030, z + 0.0320), (hi - 0.0005, y + 0.0030, z + 0.0680), "steel")
        turn(rib, 60 * i + 20, "x", (0, y, z))
        out.append(rib)
    # Its mouth, and the belt going over to the feed block.
    mouth = plate("drum mouth", [(z - 0.0480, y + r - 0.0160), (z - 0.0400, y + r + 0.0090), (z + 0.0400, y + r + 0.0090), (z + 0.0480, y + r - 0.0160)], x - 0.0300, x + 0.0180, "steel")
    bevel(mouth, 0.0030, 2, 40)
    out.append(mouth)
    path = [(0.1200, 0.0500), (0.1060, 0.0600), (0.0890, 0.0660), (0.0720, 0.0670)]
    for i, (px, py) in enumerate(path):
        for part in cartridge("792", (px, py, z + 0.0300), axis="z", way=-1, sides=9):
            out.append(part)
    web = cross("belt", [(p[0], p[1] - 0.0068) for p in path] + [(p[0], p[1] - 0.0052) for p in reversed(path)], z - 0.0160, z + 0.0220, "walnut")
    out.append(web)
    return out


def bolt():
    return [
        turned("crank hub", [(0.0340, 0.0150), (0.0360, 0.0160), (0.0430, 0.0160), (0.0440, 0.0145)], "steel", at=(0, 0.045, 0.030), axis="x", sides=20),
        turned("crank arm", [(0.0400, 0.0050), (0.0640, 0.0045)], "edge", at=(0, 0.045, 0.030), axis="x", sides=12),
        ball("crank knob", (0.0750, 0.045, 0.030), 0.0125, "edge"),
    ]


def build():
    return {"body": jacket() + receiver() + furniture(), "bolt": bolt(), "cover": cover(), "magazine": drum()}
