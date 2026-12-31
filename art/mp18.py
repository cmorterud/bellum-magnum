"""Bergmann's MP 18: a pipe in a rifle's stock, a perforated jacket, and the
snail drum of the long Luger standing out to the left."""
from gun_parts import *
from kit import *

B = 0.0460
SIGHT = 0.0920
DRUM = (-0.1640, 0.0360, -0.0600)
VIEWS = {
    "action": ((-0.34, 0.34, 0.34), (-0.03, 0.02, 0.0), 46),
    "right": ((0.40, 0.22, 0.38), (0, 0.0, 0.0), 50),
    "nose": ((-0.34, 0.24, -0.74), (-0.03, 0.03, -0.25), 46),
    "clip": ((-0.26, 0.12, 0.20), (-0.13, 0.03, -0.06), 40),
}


def metal():
    out = []
    # The jacket and its rows of round holes.
    j = turned("jacket", [(-0.4650, 0.0132), (-0.4640, 0.0167), (-0.4560, 0.0180), (-0.1240, 0.0180)], "steel", at=(0, B, 0), sides=28)
    cut(j, turned("hollow", [(-0.4520, 0.0162), (-0.1000, 0.0162)], "dark", at=(0, B, 0), sides=24))
    for i in range(7):
        for k, a in enumerate((90, 30, 150, -30, 210)):
            z = -0.4280 + i * 0.0420 + (0.0210 if k in (1, 2) else 0.0)
            hole = turned("hole", [(0.0150, 0.0082), (0.0300, 0.0082)], "dark", at=(0, 0, z), axis="x", sides=10)
            turn(hole, a, "z", (0, 0, 0))
            cut(j, moved([hole], (0, B, 0))[0])
    out.append(j)
    b = turned("barrel", [(-0.5000, 0.0056), (-0.4990, 0.0088), (-0.4900, 0.0096), (-0.4700, 0.0096), (-0.4640, 0.0090), (-0.1200, 0.0100)], "steel", at=(0, B, 0), sides=20)
    cut(b, turned("bore", [(-0.51, 0.0050), (-0.476, 0.0050)], "dark", at=(0, B, 0), sides=14))
    out.append(b)
    r = turned("receiver", [(-0.1300, 0.0180), (-0.1280, 0.0198), (-0.1120, 0.0198), (-0.1110, 0.0187), (0.2000, 0.0187), (0.2010, 0.0199), (0.2320, 0.0199), (0.2350, 0.0185), (0.2380, 0.0120)], "steel", at=(0, B, 0), sides=30)
    cut(r, block("handle slot", (0.0100, B - 0.0050, 0.0060), (0.1, B + 0.0040, 0.1500), "dark"))
    cut(r, block("ejection port", (0.0040, B + 0.0040, -0.0960), (0.1, 0.2, -0.0300), "dark"))
    out.append(r)
    out.append(turned("bolt inside", [(-0.0900, 0.0132), (0.1600, 0.0132)], "edge", at=(0, B, 0), sides=18))
    for z in (0.2080, 0.2160, 0.2240):
        out.append(turned("cap groove", [(z - 0.0014, 0.0195), (z - 0.0010, 0.0206), (z + 0.0010, 0.0206), (z + 0.0014, 0.0195)], "steel", at=(0, B, 0), sides=26))
    # The mouth of the magazine leans back a little, on the left.
    h = cross("magazine housing", [(-0.0100, B - 0.0230), (-0.0720, B - 0.0250), (-0.0740, B - 0.0230), (-0.0740, B + 0.0090), (-0.0720, B + 0.0110), (-0.0100, B + 0.0140)], DRUM[2] - 0.0250, DRUM[2] + 0.0250, "steel")
    bevel(h, 0.0036, 2, 40)
    catch = block("magazine catch", (-0.0640, B + 0.0080, DRUM[2] + 0.0120), (-0.0400, B + 0.0170, DRUM[2] + 0.0290), "edge")
    bevel(catch, 0.0018, 1, 40)
    out += [h, catch]
    out += front_sight(-0.4500, B, line=SIGHT, r=0.0192)
    # A plain sight that flips between two ranges.
    z = -0.0150
    bed = plate("rear sight bed", [(z - 0.0220, B + 0.0155), (z - 0.0180, B + 0.0250), (z + 0.0200, B + 0.0250), (z + 0.0240, B + 0.0155)], -0.0105, 0.0105, "steel")
    bevel(bed, 0.0014, 1, 40)
    out.append(bed)
    leaf = plate("flip sight", [(z - 0.0120, B + 0.0260), (z - 0.0100, B + 0.0310), (z + 0.0000, SIGHT - 0.0060), (z + 0.0080, SIGHT - 0.0060), (z + 0.0080, B + 0.0260)], -0.0072, 0.0072, "steel")
    bevel(leaf, 0.0008, 1, 40)
    out += [leaf, v_notch(z + 0.0040, 0.0090, line=SIGHT)]
    y = B - 0.0610
    plate_ = plate("trigger plate", [(0.0600, y - 0.0016), (0.1900, y - 0.0016), (0.1900, y + 0.0050), (0.0600, y + 0.0050)], -0.0120, 0.0120, "steel")
    bevel(plate_, 0.0010, 1, 40)
    out += [plate_, guard(y - 0.0010, 0.0980, 0.1780, 0.0370), trigger(y + 0.0040, 0.1420, 0.0320)]
    return out


def wood():
    s = [
        (-0.1240, 0.0185, B + 0.0020, B - 0.0380, 2.6),
        (-0.1160, 0.0212, B + 0.0020, B - 0.0460, 2.6),
        (-0.0300, 0.0230, B + 0.0020, B - 0.0560, 2.7),
        (0.0800, 0.0232, B + 0.0020, B - 0.0610, 2.8),
        (0.1700, 0.0218, B + 0.0010, B - 0.0610, 2.6),
        (0.2250, 0.0215, B - 0.0060, B - 0.0640, 2.4),
        (0.2650, 0.0212, B - 0.0230, B - 0.0790, 2.4),
        (0.3050, 0.0220, B - 0.0310, B - 0.0920, 2.5),
        (0.3700, 0.0232, B - 0.0350, B - 0.1070, 2.6),
        (0.5000, 0.0250, B - 0.0430, B - 0.1370, 2.8),
    ]
    stock = loft("stock", smooth_rings(s, 3, sides=28), "walnut")
    cut(stock, turned("bed", [(-0.2, 0.0178), (0.2360, 0.0178)], "dark", at=(0, B, 0), sides=26))
    bevel(stock, 0.0018, 1, 40)
    out = [stock, butt_plate(0.4995, 0.0258, B - 0.0420, B - 0.1390)]
    for side in (-1, 1):
        out.append(screw((side * 0.0224, B - 0.0320, 0.0600), side))
    return out


def drum():
    x, y, z = DRUM
    r = 0.0500
    out = [turned("drum", [(-0.0250, 0.0140), (-0.0260, 0.0200), (-0.0245, 0.0240), (-0.0245, r - 0.0080), (-0.0220, r - 0.0015), (-0.0190, r), (0.0190, r), (0.0220, r - 0.0015), (0.0245, r - 0.0080), (0.0245, 0.0240), (0.0260, 0.0200), (0.0250, 0.0140)], "steel", at=(x, y, z), sides=40)]
    # The neck, a Luger's magazine lying on its side.
    neck = block("drum neck", (x + 0.0300, y - 0.0085, z - 0.0165), (-0.0560, y + 0.0085, z + 0.0165), "steel")
    bevel(neck, 0.0030, 2, 40)
    sleeve = block("drum sleeve", (x + 0.0380, y - 0.0125, z - 0.0205), (x + 0.0620, y + 0.0125, z + 0.0205), "steel")
    bevel(sleeve, 0.0026, 1, 40)
    out += [neck, sleeve]
    # The lever that winds it.
    lever = block("winding lever", (x - 0.0045, y - 0.0040, z + 0.0250), (x + 0.0400, y + 0.0040, z + 0.0290), "edge")
    bevel(lever, 0.0014, 1, 40)
    turn(lever, 128, "z", (x, y, z))
    out += [lever, turned("winding hub", [(0.0240, 0.0115), (0.0310, 0.0115), (0.0320, 0.0100)], "edge", at=(x, y, z), sides=18)]
    for i in range(6):
        rib = block("drum rib", (x + 0.0260, y - 0.0022, z - 0.0262), (x + 0.0410, y + 0.0022, z - 0.0236), "steel")
        turn(rib, 60 * i, "z", (x, y, z))
        back = block("drum rib", (x + 0.0260, y - 0.0022, z + 0.0236), (x + 0.0410, y + 0.0022, z + 0.0262), "steel")
        turn(back, 60 * i + 30, "z", (x, y, z))
        out += [rib, back]
    out += cartridge("9", (-0.0540, y, z + 0.0150), axis="z", way=-1, sides=10, scale=1.05)
    return out


def bolt():
    y, z = 0.0455, 0.0200
    return [
        turned("handle stem", [(0.0120, 0.0046), (0.0460, 0.0040)], "edge", at=(0, y, z), axis="x", sides=12),
        turned("handle knob", [(0.0420, 0.0052), (0.0440, 0.0072), (0.0560, 0.0084), (0.0590, 0.0072), (0.0600, 0.0040)], "edge", at=(0, y, z), axis="x", sides=14),
    ]


def build():
    return {"body": wood() + metal(), "bolt": bolt(), "magazine": drum()}
