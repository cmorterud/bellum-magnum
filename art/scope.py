"""The marksmen's telescope, set to the left of the bore so that the sights
and the way in for a clip stay clear. One for every army's rifle."""
from gun_parts import *
from kit import *

X = -0.036
Y = 0.140
FEET = (-0.022, 0.098)
VIEWS = {
    "action": ((-0.30, 0.34, 0.34), (X, Y - 0.02, 0.0), 42),
    "right": ((0.34, 0.26, 0.34), (X, Y - 0.02, 0.0), 42),
    "nose": ((-0.26, 0.24, -0.46), (X, Y - 0.01, -0.05), 40),
}


def build():
    at = (X, Y, 0)
    tube = turned(
        "telescope",
        [(-0.2100, 0.0178), (-0.2095, 0.0204), (-0.2040, 0.0210), (-0.1560, 0.0206), (-0.1400, 0.0146), (-0.1380, 0.0138), (0.1080, 0.0138), (0.1100, 0.0146), (0.1240, 0.0186), (0.1640, 0.0188), (0.1700, 0.0182), (0.1705, 0.0160)],
        "steel",
        at=at,
        sides=30,
    )
    for z0, z1 in ((-0.22, -0.196), (0.158, 0.18)):
        cut(tube, turned("well", [(z0, 0.0166 if z0 < 0 else 0.0148), (z1, 0.0166 if z0 < 0 else 0.0148)], "dark", at=at, sides=26))
    out = [tube]
    for z, r in ((-0.1975, 0.0166), (0.1600, 0.0148)):
        out.append(turned("lens", [(z - 0.0012, r * 0.55), (z - 0.0002, r), (z + 0.0002, r), (z + 0.0012, r * 0.55)], "edge", at=at, sides=26))
    # The range drum on top, turned with a thumb.
    drum = turned("drum seat", [(0.0100, 0.0120), (0.0165, 0.0120), (0.0170, 0.0110)], "steel", at=(X, Y, 0.032), axis="y", sides=20)
    knob = turned("range drum", [(0.0165, 0.0095), (0.0172, 0.0104), (0.0235, 0.0104), (0.0245, 0.0094)], "edge", at=(X, Y, 0.032), axis="y", sides=20)
    out += [drum, knob]
    for z in FEET:
        ring = turned("mounting ring", [(z - 0.0085, 0.0148), (z - 0.0078, 0.0164), (z + 0.0078, 0.0164), (z + 0.0085, 0.0148)], "steel", at=at, sides=26)
        lug = block("ring lug", (X - 0.0205, Y - 0.0042, z - 0.0060), (X - 0.0135, Y + 0.0042, z + 0.0060), "steel")
        bevel(lug, 0.0012, 1, 40)
        # An arm from the ring down to a foot on the receiver's left wall.
        arm = cross("mounting arm", [(X - 0.0090, Y - 0.0120), (X + 0.0090, Y - 0.0120), (-0.0195, 0.0960), (-0.0165, 0.0880), (-0.0165, 0.0600), (-0.0245, 0.0600), (-0.0265, 0.0900)], z - 0.0062, z + 0.0062, "steel")
        bevel(arm, 0.0014, 1, 40)
        out += [ring, lug, arm, screw((X - 0.0205, Y, z), -1, 0.0036), screw((-0.0245, 0.0720, z), -1, 0.0048)]
    rail = plate("mounting base", [(FEET[0] - 0.014, 0.0580), (FEET[0] - 0.014, 0.0800), (FEET[1] + 0.014, 0.0800), (FEET[1] + 0.014, 0.0580)], -0.0225, -0.0150, "steel")
    bevel(rail, 0.0016, 1, 40)
    return {"body": [*out, rail]}
