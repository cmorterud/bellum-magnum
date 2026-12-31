"""The Farquhar-Hill: Britain's self-loader, wooden to the muzzle end, fed by
a round drum wound with a spring."""
from gun_parts import *
from kit import *

B = 0.062
SIGHT = 0.0950
DRUM = (0, -0.0560, -0.0450)
VIEWS = {
    "action": ((-0.30, 0.34, 0.36), (0, 0.02, 0.02), 44),
    "right": ((0.44, 0.22, 0.40), (0, 0.0, 0.02), 48),
    "nose": ((-0.36, 0.28, -0.95), (0, 0.04, -0.55), 40),
    "clip": ((0.30, 0.02, 0.22), (0, -0.05, -0.045), 40),
}


def wood():
    whole = [
        (-0.5200, 0.0165, B + 0.0165, B - 0.0340, 2.5),
        (-0.3800, 0.0190, B + 0.0185, B - 0.0370, 2.5),
        (-0.2200, 0.0225, B + 0.0205, B - 0.0430, 2.6),
        (-0.0950, 0.0240, B + 0.0210, B - 0.0520, 2.8),
        (0.0400, 0.0240, B + 0.0200, B - 0.0560, 2.9),
        (0.1450, 0.0220, B + 0.0160, B - 0.0560, 2.7),
    ]
    low = loft("forend", smooth_rings(whole, 2, sides=26), "walnut")
    seam = B + 0.0010
    cut(low, block("above", (-0.1, seam, -0.9), (0.1, 0.3, 0.3), "walnut"))
    cut(low, block("receiver well", (-0.0200, B - 0.0300, -0.0800), (0.0200, 0.3, 0.1700), "dark"))
    bevel(low, 0.0018, 1, 40)
    guard_ = loft("handguard", [oval(z, w, B + t, B - 0.0100, 2.3, sides=26) for z, w, t in ((-0.4950, 0.0170, 0.0180), (-0.3800, 0.0188, 0.0196), (-0.2200, 0.0208, 0.0212), (-0.0900, 0.0216, 0.0216))], "walnut")
    cut(guard_, block("below", (-0.1, -0.3, -0.9), (0.1, seam + 0.0014, 0.3), "walnut"))
    bevel(guard_, 0.0014, 1, 40)
    butt = [
        (0.1380, 0.0212, B - 0.0040, B - 0.0560, 2.6),
        (0.1800, 0.0205, B - 0.0100, B - 0.0620, 2.4),
        (0.2150, 0.0205, B - 0.0180, B - 0.0790, 2.3),
        (0.2450, 0.0210, B - 0.0240, B - 0.0900, 2.4),
        (0.2900, 0.0220, B - 0.0280, B - 0.0930, 2.5),
        (0.4000, 0.0235, B - 0.0360, B - 0.1180, 2.6),
        (0.5250, 0.0250, B - 0.0450, B - 0.1480, 2.8),
    ]
    stock = loft("butt", smooth_rings(butt, 3, sides=24), "walnut")
    bevel(stock, 0.002, 1, 40)
    return [low, guard_, stock, butt_plate(0.5245, 0.0258, B - 0.0440, B - 0.1500), *swivel(B - 0.1190, 0.4100)]


def metal():
    m = -0.7400
    out = []
    b = turned("barrel", [(m, 0.0056), (m + 0.0010, 0.0084), (m + 0.0030, 0.0090), (-0.5000, 0.0105)], "steel", at=(0, B, 0), sides=22)
    cut(b, turned("bore", [(m - 0.01, 0.0044), (m + 0.022, 0.0044)], "dark", at=(0, B, 0), sides=14))
    out.append(b)
    # The rod and spring that take up the kick run in a tube below the barrel.
    out.append(turned("spring tube", [(-0.6500, 0.0060), (-0.6490, 0.0078), (-0.6420, 0.0082), (-0.5000, 0.0082)], "steel", at=(0, B - 0.0205, 0), sides=18))
    gas = plate("gas block", [(-0.6440, B - 0.0230), (-0.6440, B + 0.0040), (-0.6180, B + 0.0040), (-0.6120, B - 0.0230)], -0.0100, 0.0100, "steel")
    bevel(gas, 0.0030, 2, 40)
    out.append(gas)
    cap = loft("nose cap", [oval(z, w, B + t, B - d, 2.4, sides=28) for z, w, t, d in ((-0.5330, 0.0145, 0.0150, 0.0320), (-0.5300, 0.0172, 0.0182, 0.0352), (-0.4900, 0.0180, 0.0190, 0.0362), (-0.4880, 0.0174, 0.0184, 0.0356))], "steel")
    bevel(cap, 0.0010, 1, 40)
    out.append(cap)
    out.append(band("barrel band", -0.3380, -0.3220, 0.0198, B + 0.0202, B - 0.0386, 2.5))
    out += swivel(B - 0.0440, -0.3300)
    out += front_sight(m + 0.0300, B, line=SIGHT, r=0.0105)
    out += leaf_sight(-0.1760, B + 0.0190, line=SIGHT)
    # The receiver: round above, flat-sided below, open on the right for the empty cases.
    r = loft("receiver", [oval(z, w, B + t, B - 0.0300, 3.0, sides=30) for z, w, t in ((-0.0860, 0.0196, 0.0190), (-0.0840, 0.0212, 0.0206), (0.1560, 0.0212, 0.0206), (0.1660, 0.0200, 0.0180), (0.1720, 0.0160, 0.0120))], "steel")
    cut(r, block("ejection port", (0.0060, B + 0.0020, -0.0500), (0.1, 0.2, 0.0360), "dark"))
    cut(r, block("handle slot", (0.0120, B - 0.0060, 0.0100), (0.1, B - 0.0004, 0.1350), "dark"))
    bevel(r, 0.0010, 1, 40)
    out.append(r)
    out.append(turned("bolt face", [(-0.0440, 0.0105), (0.0420, 0.0105)], "edge", at=(0, B + 0.0020, 0), sides=18))
    y = B - 0.0560
    under = plate("trigger plate", [(0.0250, y - 0.0016), (0.2000, y - 0.0016), (0.2000, y + 0.0040), (0.0250, y + 0.0040)], -0.0120, 0.0120, "steel")
    bevel(under, 0.0010, 1, 40)
    saddle = block("drum saddle", (-0.0205, y - 0.0100, -0.0960), (0.0205, y + 0.0030, 0.0080), "steel")
    bevel(saddle, 0.0024, 2, 40)
    out += [under, saddle, guard(y - 0.0010, 0.0950, 0.1760, 0.0380), trigger(y + 0.0040, 0.1400, 0.0330)]
    for s in (-1, 1):
        out.append(screw((s * 0.0232, B - 0.0350, 0.1260), s))
    return out


def drum():
    x, y, z = DRUM
    r = 0.0640
    out = [turned("drum", [(-0.0270, 0.0100), (-0.0280, 0.0180), (-0.0270, 0.0230), (-0.0270, r - 0.0120), (-0.0250, r - 0.0030), (-0.0210, r), (0.0210, r), (0.0250, r - 0.0030), (0.0270, r - 0.0120), (0.0270, 0.0230), (0.0280, 0.0180), (0.0270, 0.0100)], "steel", at=(0, y, z), axis="x", sides=44)]
    for s in (-1, 1):
        for i in range(8):
            rib = block("drum rib", tuple(sorted((s * 0.0262, s * 0.0288)))[0:1] + (y - 0.0024, z + 0.0270), tuple(sorted((s * 0.0262, s * 0.0288)))[1:2] + (y + 0.0024, z + 0.0530), "steel")
            turn(rib, 45 * i, "x", (0, y, z))
            out.append(rib)
        hub = [(0.0270, 0.0130), (0.0320, 0.0130), (0.0330, 0.0115)]
        out.append(turned("drum hub", hub if s > 0 else [(-a, q) for a, q in reversed(hub)], "edge", at=(0, y, z), axis="x", sides=18))
    neck = block("drum neck", (-0.0165, y + r - 0.0100, z - 0.0400), (0.0165, y + r + 0.0060, z + 0.0400), "steel")
    bevel(neck, 0.0020, 1, 40)
    out.append(neck)
    out += moved(cartridge("303", (0, y + r + 0.0080, z + 0.0380), axis="z", way=-1, sides=10), (0, 0, 0))
    return out


def bolt():
    y = 0.0550
    arm = block("handle root", (0.0150, y - 0.0028, 0.0230), (0.0300, y + 0.0048, 0.0370), "edge")
    bevel(arm, 0.0014, 1, 40)
    return [arm, turned("handle stem", [(0.0280, 0.0046), (0.0500, 0.0040)], "edge", at=(0, y + 0.0010, 0.030), axis="x", sides=12), ball("handle knob", (0.0560, y + 0.0010, 0.030), 0.0095, "edge", sides=14)]


def build():
    return {"body": wood() + metal(), "bolt": bolt(), "magazine": drum()}
