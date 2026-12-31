"""The P08: its toggle breaks upward like a knee at each shot. 1.15 times life, as the pistols are."""
from gun_parts import *
from kit import *

B = 0.036
SIGHT = 0.0560
MUZZLE = -0.146
# The toggle: the breech block's pin, the knee, and the hinge at the back.
PIN, KNEE, HINGE = 0.016, 0.060, 0.104
VIEWS = {
    "hip": ((-0.18, 0.25, 0.45), (-0.02, 0.0, -0.10), 34),
    "sights": ((0, SIGHT, 0.32), (0, SIGHT, -1), 40),
    "action": ((-0.20, 0.15, 0.22), (0, 0.005, 0.03), 46),
    "right": ((0.24, 0.10, 0.14), (0, -0.01, 0.02), 54),
    "nose": ((-0.16, 0.14, -0.30), (0, 0.03, -0.06), 40),
    "clip": ((0.18, -0.10, 0.14), (0, -0.06, 0.09), 50),
}


def frame():
    out = []
    top = B - 0.0080
    front = curve([(0.0440, -0.0140), (0.0530, -0.0350), (0.0700, -0.0680), (0.0880, -0.1000), (0.0920, -0.1090)])
    back = curve([(0.1420, -0.1090), (0.1395, -0.1010), (0.1230, -0.0710), (0.1070, -0.0420), (0.0990, -0.0200), (0.1000, -0.0050), (0.1100, 0.0060), (0.1200, 0.0120)])
    f = plate("frame", [(-0.0250, top), (-0.0250, 0.0190), (-0.0180, 0.0110), (-0.0120, 0.0060), (-0.0070, -0.0085), (0.0200, -0.0110)] + front + back + [(0.1230, 0.0180), (0.1210, top)], -0.0112, 0.0112, "steel")
    bevel(f, 0.0024, 2, 40)
    out.append(f)
    # Chequered walnut, with a smooth border.
    side = curve([(0.0560, -0.0310), (0.0720, -0.0630), (0.0890, -0.0940), (0.0945, -0.1050)]) + curve([(0.1370, -0.1050), (0.1200, -0.0740), (0.1040, -0.0450), (0.0940, -0.0220), (0.0820, -0.0130), (0.0680, -0.0160), (0.0560, -0.0310)])[:-1]
    g = plate("grip", side, 0.0070, 0.0178, "walnut")
    bevel(g, 0.0056, 3, 40)
    out += [g, mirror_x(g)]
    for s in (-1, 1):
        out.append(screw((s * 0.0170, -0.0930, 0.1080), s, 0.0040))
    # The plate over the trigger's works, on the left.
    p = plate("side plate", [(-0.0140, 0.0160), (-0.0020, 0.0070), (0.0330, 0.0040), (0.0420, 0.0100), (0.0420, 0.0255), (-0.0140, 0.0255)], -0.0140, -0.0105, "steel")
    bevel(p, 0.0012, 1, 40)
    out.append(p)
    lock = turned("takedown lever", [(-0.0165, 0.0050), (-0.0158, 0.0060), (-0.0130, 0.0060)], "edge", at=(0, 0.0180, -0.0170), axis="x", sides=14)
    lever = plate("takedown arm", [(-0.0205, 0.0185), (-0.0190, 0.0060), (-0.0150, 0.0060), (-0.0140, 0.0185)], -0.0152, -0.0118, "edge")
    out += [lock, lever]
    safe = plate("safety", [(0.0980, 0.0080), (0.0960, 0.0200), (0.1010, 0.0240), (0.1080, 0.0220), (0.1050, 0.0070)], -0.0145, -0.0105, "edge")
    bevel(safe, 0.0010, 1, 40)
    out.append(safe)
    out.append(guard(-0.0095, 0.0040, 0.0500, 0.0310, 0.0042, 0.0015))
    out.append(trigger(-0.0080, 0.0260, 0.0230, 0.0034))
    return out


def upper():
    out = []
    m = MUZZLE
    b = turned("barrel", [(m, 0.0062), (m + 0.0010, 0.0078), (m + 0.0160, 0.0080), (m + 0.0170, 0.0072), (-0.0560, 0.0088), (-0.0400, 0.0112), (-0.0380, 0.0120), (-0.0260, 0.0120)], "steel", at=(0, B, 0), sides=24)
    cut(b, turned("bore", [(m - 0.01, 0.0050), (m + 0.022, 0.0050)], "dark", at=(0, B, 0), sides=16))
    out.append(b)
    base = plate("front sight base", [(m + 0.0030, B + 0.0060), (m + 0.0045, B + 0.0118), (m + 0.0150, B + 0.0118), (m + 0.0165, B + 0.0060)], -0.0034, 0.0034, "steel")
    bevel(base, 0.0008, 1, 40)
    out.append(base)
    out.append(plate("front sight", [(m + 0.0045, B + 0.0110), (m + 0.0080, SIGHT), (m + 0.0105, SIGHT), (m + 0.0145, B + 0.0110)], -0.0013, 0.0013, "dark"))
    # The receiver: a ring at the front, then two long arms that hold the toggle.
    ring = turned("receiver ring", [(-0.0330, 0.0128), (-0.0320, 0.0138), (-0.0150, 0.0138), (-0.0140, 0.0132)], "steel", at=(0, B, 0), sides=28)
    out.append(ring)
    for s in (-1, 1):
        lo, hi = sorted((s * 0.0078, s * 0.0124))
        arm = plate("receiver arm", [(-0.0220, B - 0.0080), (-0.0220, B + 0.0060), (0.0400, B + 0.0060), (0.0480, B + 0.0020), (0.0760, B + 0.0020), (0.0840, B + 0.0080), (0.1100, B + 0.0080), (0.1170, B + 0.0030), (0.1180, B - 0.0080)], lo, hi, "steel")
        bevel(arm, 0.0012, 1, 40)
        out.append(arm)
        pin = [(0.0110, 0.0046), (0.0134, 0.0046), (0.0140, 0.0038)]
        out.append(turned("hinge pin", pin if s > 0 else [(-a, r) for a, r in reversed(pin)], "edge", at=(0, B + 0.0005, HINGE), axis="x", sides=14))
    floor = block("raceway floor", (-0.0080, B - 0.0110, -0.0200), (0.0080, B - 0.0060, 0.1100), "dark")
    out.append(floor)
    return out


def link(name, z0, z1, w, top, low):
    p = plate(name, [(z0 - 0.0045, B - 0.0020), (z0 - 0.0045, B + 0.0040), (z0 - 0.0005, B + top), (z1 + 0.0005, B + top), (z1 + 0.0045, B + 0.0040), (z1 + 0.0045, B - 0.0020), (z1, B - low), (z0, B - low)], -w, w, "steel")
    return bevel(p, 0.0014, 1, 40)


def rear_link():
    out = [link("toggle rear link", KNEE + 0.0060, HINGE + 0.0005, 0.0070, 0.0098, 0.0040)]
    # The big round knobs a hand cocks it by.
    for s in (-1, 1):
        profile = [(0.0060, 0.0085), (0.0075, 0.0122), (0.0125, 0.0122), (0.0130, 0.0136), (0.0205, 0.0136), (0.0216, 0.0122), (0.0218, 0.0070)]
        out.append(turned("toggle knob", profile if s > 0 else [(-a, r) for a, r in reversed(profile)], "edge", at=(0, B + 0.0030, KNEE), axis="x", sides=26))
    # The rear sight stands on this link.
    v = [(-0.0072, B + 0.0070), (0.0072, B + 0.0070), (0.0072, SIGHT), (0.0024, SIGHT), (0, SIGHT - 0.0036), (-0.0024, SIGHT), (-0.0072, SIGHT)]
    n = cross("rear notch", v, HINGE - 0.0120, HINGE - 0.0030, "dark")
    bevel(n, 0.0006, 1, 40)
    out.append(n)
    return out


def front_link():
    return [link("toggle front link", PIN, KNEE - 0.0050, 0.0074, 0.0098, 0.0040)]


def breech():
    b = loft("breech block", [oval(z, w, B + t, B - 0.0075, 3.2, sides=22) for z, w, t in ((-0.0150, 0.0070, 0.0085), (-0.0140, 0.0076, 0.0098), (PIN - 0.0065, 0.0076, 0.0098), (PIN - 0.0055, 0.0066, 0.0086))], "edge")
    bevel(b, 0.0008, 1, 40)
    claw = plate("extractor", [(-0.0150, B + 0.0080), (-0.0150, B + 0.0118), (-0.0080, B + 0.0116), (0.0070, B + 0.0095)], -0.0022, 0.0022, "steel")
    return [b, claw]


def magazine():
    slope = 0.52
    at = lambda y, off: (0.0800 + off - slope * (y + 0.02), y)
    box = plate("magazine", [at(0.0120, -0.0140), at(-0.1130, -0.0140), at(-0.1130, 0.0165), at(0.0120, 0.0165)], -0.0084, 0.0084, "steel")
    bevel(box, 0.0022, 2, 40)
    foot = plate("magazine foot", [at(-0.1100, -0.0185), at(-0.1190, -0.0175), at(-0.1190, 0.0190), at(-0.1100, 0.0200)], -0.0112, 0.0112, "walnut")
    bevel(foot, 0.0024, 2, 40)
    knobs = [turned("magazine knob", p, "edge", at=(0, -0.1145, at(-0.1145, 0.001)[0]), axis="x", sides=14) for p in ([(0.0100, 0.0050), (0.0142, 0.0050), (0.0150, 0.0040)], [(-0.0150, 0.0040), (-0.0142, 0.0050), (-0.0100, 0.0050)])]
    top = []
    for y in (0.0165, 0.0070):
        r = cartridge("9", (0, y, at(y, 0.0150)[0]), axis="z", way=-1, sides=10, scale=1.12)
        top += r
    return [box, foot, *knobs, *top]


def build():
    return {"body": frame() + upper(), "bolt": rear_link(), "link": front_link(), "block": breech(), "magazine": magazine()}
