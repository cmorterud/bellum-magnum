"""The Mondragón: a slim self-loader from Mexico by way of Switzerland, its
gas tube under a bare barrel, ten rounds in a box ahead of the trigger."""
from gun_parts import *
from kit import *

B = 0.062
SIGHT = 0.0950
VIEWS = {
    "action": ((-0.30, 0.34, 0.36), (0, 0.03, 0.02), 44),
    "right": ((0.44, 0.22, 0.40), (0, 0.01, 0.02), 48),
    "nose": ((-0.36, 0.28, -0.95), (0, 0.04, -0.55), 40),
    "clip": ((0.24, 0.10, 0.18), (0, -0.04, -0.03), 34),
}


def wood():
    whole = [
        (-0.3900, 0.0170, B + 0.0160, B - 0.0320, 2.4),
        (-0.2600, 0.0195, B + 0.0185, B - 0.0360, 2.4),
        (-0.1200, 0.0220, B + 0.0200, B - 0.0440, 2.6),
        (0.0000, 0.0225, B + 0.0200, B - 0.0540, 2.8),
        (0.0900, 0.0220, B + 0.0190, B - 0.0560, 2.8),
        (0.1600, 0.0200, B + 0.0140, B - 0.0540, 2.6),
    ]
    low = loft("forend", smooth_rings(whole, 2, sides=26), "walnut")
    seam = B - 0.0010
    cut(low, block("above", (-0.1, seam, -0.9), (0.1, 0.3, 0.3), "walnut"))
    cut(low, block("receiver well", (-0.0178, B - 0.0280, -0.0700), (0.0178, 0.3, 0.1750), "dark"))
    bevel(low, 0.0018, 1, 40)
    guard_ = loft("handguard", [oval(z, w, B + t, B - 0.0100, 2.2, sides=26) for z, w, t in ((-0.3640, 0.0160, 0.0172), (-0.2200, 0.0184, 0.0192), (-0.1700, 0.0190, 0.0196))], "walnut")
    cut(guard_, block("below", (-0.1, -0.3, -0.9), (0.1, seam + 0.0014, 0.3), "walnut"))
    bevel(guard_, 0.0014, 1, 40)
    butt = [
        (0.1520, 0.0195, B - 0.0060, B - 0.0540, 2.5),
        (0.1850, 0.0188, B - 0.0130, B - 0.0580, 2.3),
        (0.2250, 0.0192, B - 0.0220, B - 0.0720, 2.3),
        (0.2700, 0.0200, B - 0.0290, B - 0.0860, 2.4),
        (0.3300, 0.0214, B - 0.0330, B - 0.1000, 2.5),
        (0.4300, 0.0230, B - 0.0390, B - 0.1240, 2.6),
        (0.5300, 0.0242, B - 0.0460, B - 0.1480, 2.8),
    ]
    stock = loft("butt", smooth_rings(butt, 3, sides=24), "walnut")
    bevel(stock, 0.002, 1, 40)
    return [low, guard_, stock, butt_plate(0.5295, 0.0250, B - 0.0450, B - 0.1500), *swivel(B - 0.1240, 0.4200)]


def metal():
    m = -0.7600
    out = []
    b = turned("barrel", [(m, 0.0054), (m + 0.0010, 0.0078), (m + 0.0030, 0.0084), (-0.4500, 0.0100), (-0.2000, 0.0120), (-0.0600, 0.0150)], "steel", at=(0, B, 0), sides=22)
    cut(b, turned("bore", [(m - 0.01, 0.0044), (m + 0.022, 0.0044)], "dark", at=(0, B, 0), sides=14))
    out.append(b)
    out.append(turned("gas tube", [(-0.6300, 0.0050), (-0.6290, 0.0064), (-0.3800, 0.0068)], "steel", at=(0, B - 0.0200, 0), sides=16))
    gas = plate("gas block", [(-0.6380, B - 0.0280), (-0.6400, B + 0.0060), (-0.6060, B + 0.0060), (-0.5960, B - 0.0120), (-0.5960, B - 0.0280)], -0.0095, 0.0095, "steel")
    bevel(gas, 0.0036, 2, 40)
    out.append(gas)
    out.append(turned("gas valve", [(-0.6500, 0.0040), (-0.6490, 0.0052), (-0.6360, 0.0052)], "edge", at=(0, B - 0.0200, 0), sides=12))
    cap = loft("nose cap", [oval(z, w, B + t, B - d, 2.4, sides=28) for z, w, t, d in ((-0.4060, 0.0145, 0.0140, 0.0300), (-0.4030, 0.0172, 0.0176, 0.0332), (-0.3620, 0.0184, 0.0192, 0.0350), (-0.3600, 0.0178, 0.0186, 0.0344))], "steel")
    bevel(cap, 0.0010, 1, 40)
    out.append(cap)
    out += swivel(B - 0.0400, -0.3820)
    out += front_sight(m + 0.0280, B, line=SIGHT, r=0.0098)
    out += leaf_sight(-0.1720, B + 0.0170, line=SIGHT)
    r = loft("receiver", [oval(z, w, B + t, B - 0.0280, 2.4, sides=30) for z, w, t in ((-0.0760, 0.0184, 0.0186), (-0.0740, 0.0198, 0.0202), (0.1500, 0.0198, 0.0202), (0.1660, 0.0180, 0.0170), (0.1780, 0.0140, 0.0100))], "steel")
    cut(r, block("ejection port", (0.0040, B + 0.0040, -0.0480), (0.1, 0.2, 0.0420), "dark"))
    cut(r, block("handle slot", (0.0110, B - 0.0020, 0.0150), (0.1, B + 0.0045, 0.1400), "dark"))
    bevel(r, 0.0010, 1, 40)
    out.append(r)
    out.append(turned("bolt face", [(-0.0440, 0.0105), (0.0460, 0.0105)], "edge", at=(0, B + 0.0010, 0), sides=18))
    for i in range(3):
        z = 0.1280 + i * 0.0075
        out.append(turned("receiver groove", [(z - 0.0018, 0.0200), (z - 0.0012, 0.0212), (z + 0.0012, 0.0212), (z + 0.0018, 0.0200)], "steel", at=(0, B, 0), sides=30))
    y = B - 0.0550
    under = plate("trigger plate", [(-0.0800, y - 0.0020), (0.1900, y - 0.0016), (0.1900, y + 0.0040), (-0.0800, y + 0.0060)], -0.0130, 0.0130, "steel")
    bevel(under, 0.0010, 1, 40)
    well = block("magazine well", (-0.0165, y - 0.0140, -0.0800), (0.0165, y + 0.0030, 0.0180), "steel")
    bevel(well, 0.0022, 2, 40)
    catch = plate("magazine catch", [(0.0180, y - 0.0020), (0.0200, y - 0.0180), (0.0280, y - 0.0200), (0.0300, y - 0.0020)], -0.0060, 0.0060, "edge")
    bevel(catch, 0.0012, 1, 40)
    out += [under, well, catch, guard(y - 0.0010, 0.0980, 0.1780, 0.0380), trigger(y + 0.0040, 0.1420, 0.0330)]
    for s in (-1, 1):
        out.append(screw((s * 0.0214, B - 0.0350, 0.1300), s))
        out.append(screw((s * 0.0205, B - 0.0300, -0.1100), s))
    return out


def box_magazine(y, low, z0, z1, w, kind, tilt=0.0):
    """A sheet-metal box with pressed ribs, its first rounds showing at the lips."""
    m = plate("magazine", [(z0, y), (z0 + tilt, low), (z1 + tilt, low), (z1, y)], -w, w, "steel")
    bevel(m, 0.0024, 2, 40)
    out = [m]
    for s in (-1, 1):
        for i in range(2):
            z = z0 + (z1 - z0) * (0.33 + 0.34 * i)
            lo, hi = sorted((s * (w - 0.0006), s * (w + 0.0014)))
            rib = plate("magazine rib", [(z - 0.0030, y - 0.0180), (z - 0.0030 + tilt * 0.9, low + 0.0080), (z + 0.0030 + tilt * 0.9, low + 0.0080), (z + 0.0030, y - 0.0180)], lo, hi, "steel")
            out.append(bevel(rib, 0.0008, 1, 40))
    foot = block("magazine floor", (-w - 0.0016, low - 0.0030, z0 + tilt - 0.0024), (w + 0.0016, low + 0.0020, z1 + tilt + 0.0024), "edge")
    out.append(bevel(foot, 0.0012, 1, 40))
    if kind:
        for x, up in ((-0.0036, 0.0040), (0.0036, -0.0060)):
            out += cartridge(kind, (x, y + up, z1 - 0.0050), axis="z", way=-1, sides=10, scale=0.98)
    return out


def bolt():
    y = 0.0630
    arm = block("handle root", (0.0140, y - 0.0028, 0.0230), (0.0270, y + 0.0036, 0.0370), "edge")
    bevel(arm, 0.0014, 1, 40)
    return [arm, turned("handle stem", [(0.0250, 0.0046), (0.0480, 0.0040)], "edge", at=(0, y, 0.030), axis="x", sides=12), ball("handle knob", (0.0540, y, 0.030), 0.0095, "edge", sides=14)]


def build():
    return {"body": wood() + metal(), "bolt": bolt(), "magazine": box_magazine(0.0060, -0.0800, -0.0720, 0.0120, 0.0135, "792", -0.0040)}
