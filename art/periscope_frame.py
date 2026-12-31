"""What Beech's periscope rifle adds to the British one: a wooden frame that
hangs a second butt 90 cm lower, with two mirrors in a box down its side."""
from gun_parts import *
from kit import *

DROP = 0.90
VIEWS = {
    "action": ((-1.10, 0.10, 1.20), (0, -0.42, 0.18), 50),
    "right": ((1.20, 0.0, 0.90), (0, -0.42, 0.18), 50),
    "nose": ((-0.90, 0.20, -1.10), (0, -0.42, 0.15), 50),
}


def board(name, lo, hi, material="walnut", r=0.004):
    return bevel(block(name, lo, hi, material), r, 1, 40)


def build():
    out = [
        board("rear upright", (-0.0200, -DROP - 0.03, 0.4100), (0.0200, -0.0700, 0.4650)),
        board("front upright", (-0.0190, -DROP - 0.03, -0.0600), (0.0190, -0.0060, -0.0180)),
        board("lower rail", (-0.0180, -DROP - 0.05, -0.0650), (0.0180, -DROP + 0.005, 0.4700)),
        board("brace", (-0.0120, -0.5100, -0.0200), (0.0120, -0.4700, 0.4120)),
    ]
    butt = [(0.4400, 0.0190, -DROP + 0.0030, -DROP - 0.0500, 2.8), (0.5000, 0.0220, -DROP + 0.0050, -DROP - 0.0800, 2.6), (0.5800, 0.0240, -DROP + 0.0060, -DROP - 0.1150, 2.8)]
    out += [loft("lower butt", smooth_rings(butt, 3, sides=20), "walnut"), butt_plate(0.5795, 0.0250, -DROP + 0.0070, -DROP - 0.1160)]
    grip = plate("lower grip", curve([(0.1180, -DROP - 0.0450), (0.1220, -DROP - 0.0900), (0.1320, -DROP - 0.1450)]) + curve([(0.1760, -DROP - 0.1450), (0.1660, -DROP - 0.0900), (0.1640, -DROP - 0.0450)]), -0.0170, 0.0170, "walnut")
    out.append(bevel(grip, 0.0070, 2, 40))
    # Straps that hold the rifle, and the plates at each joint.
    for z in (-0.0390, 0.4370):
        for s in (-1, 1):
            lo, hi = sorted((s * 0.0190, s * 0.0225))
            out.append(board("joint plate", (lo, -0.1500, z - 0.0150), (hi, -0.0100, z + 0.0150), "steel", 0.0010))
            out.append(board("joint plate", (lo, -DROP - 0.0350, z - 0.0150), (hi, -DROP + 0.1000, z + 0.0150), "steel", 0.0010))
            out += [screw((s * 0.0224, y, z), s, 0.0050) for y in (-0.0350, -0.1250, -DROP + 0.0800, -DROP - 0.0150)]
    # The box of mirrors down the left side, a window at the top ahead and one at the bottom behind.
    x0, x1 = -0.0980, -0.0560
    box = block("periscope box", (x0, -DROP - 0.0200, 0.1150), (x1, 0.1000, 0.1650), "walnut")
    cut(box, block("top window", (x0 + 0.0050, 0.0480, 0.0), (x1 - 0.0050, 0.0930, 0.1550), "dark"))
    cut(box, block("low window", (x0 + 0.0060, -DROP - 0.0120, 0.1250), (x1 - 0.0060, -DROP + 0.0420, 0.3), "dark"))
    out.append(bevel(box, 0.0024, 1, 40))
    for y, tilt in ((0.0700, 45), (-DROP + 0.0150, 45)):
        mirror = block("mirror", (x0 + 0.0070, y - 0.0015, 0.1170), (x1 - 0.0070, y + 0.0015, 0.1600), "edge")
        out.append(turn(mirror, tilt, "x", (0, y, 0.1375)))
    for y in (-0.0400, -0.4600, -DROP + 0.0800):
        out.append(board("box strap", (x0 - 0.0020, y - 0.0080, 0.1130), (x1 + 0.0020, y + 0.0080, 0.1670), "steel", 0.0012))
        out.append(board("box arm", (x1, y - 0.0060, 0.1300), (-0.0050, y + 0.0060, 0.1420), "steel", 0.0012))
    # The wire that pulls the real trigger from below.
    out.append(rod("trigger wire", [(0, -0.0500, 0.1500), (0.0060, -0.3000, 0.1600), (0, -DROP - 0.0300, 0.1550)], 0.0022, "steel", sides=6, resolution=3))
    out.append(guard(-DROP - 0.0480, 0.0600, 0.1180, 0.0330))
    out.append(trigger(-DROP - 0.0460, 0.0960, 0.0270))
    return {"body": out}
