"""The French Saint-Chamond: a long armoured box on short Holt tracks, its nose
far out over the ground with the 75 in it, from photographs of the real one, at
the size the battle's rules give it, its guns where the rules fire them from
(src/tanks.ts)."""
import json
import math
import os
import random

from kit import bevel, plate, rod, turn, turned
from vehicle import box, clip, finish as lay, name, paints, rivets, side

GEAR = json.load(open(os.path.join(os.path.dirname(__file__), "..", "src", "tank-tracks.json")))["saint-chamond"]
X, HALF = GEAR["x"], GEAR["width"] / 2
W = 1.35
# The side, (z, y): the nose slopes up and away under the gun, the tail is cut back, the roof falls a little aft.
SIDE = [(-2.75, 0.62), (-3.55, 0.92), (-3.98, 1.5), (-3.9, 2.02), (-3.5, 2.3), (3.35, 2.18), (3.82, 1.95), (3.82, 1.05), (3.2, 0.62)]


def colours():
    paints(
        body=("#857b57", "metal"),
        frame=("#6b6349", "metal"),
        trim=("#8f8660", "metal"),
        iron=("#37342c", "metal"),
        black=("#14130f", "solid"),
        shoe=("#463f35", "metal"),
        rust=("#59402b", "metal"),
        wood=("#7a5f3e", "walnut"),
        sheet=("#8c8464", "webbing"),
        # The camouflage: great patches with hard edges, laid on by hand in 1917.
        green=("#59613f", "metal"),
        brown=("#6d5239", "metal"),
        glass=("#d8cfa4", "solid"),
        blue=("#4a6080", "solid"),
        white=("#d9d3c2", "solid"),
        red=("#9a3527", "solid"),
    )


def inside(outline):
    """A patch cut to what lies within the side plate."""
    lo = [(z, y) for z, y in outline]
    for (az, ay), (bz, by_) in zip(SIDE, SIDE[1:] + SIDE[:1]):
        out = []
        cut_ = lambda p: (bz - az) * (p[1] - ay) - (by_ - ay) * (p[0] - az)
        for a, b in zip(lo, lo[1:] + lo[:1]):
            da, db = cut_(a), cut_(b)
            # The side runs clockwise as (z, y): inside is to its right.
            if da <= 0:
                out.append(a)
            if (da < 0) != (db < 0) and da != db:
                t = da / (da - db)
                out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        lo = out
    return lo


def cupola(x, z, ahead):
    """A round turret with a slit and a lid."""
    y = 2.2
    out = [
        turned("cupola", [(y, 0.44), (y + 0.42, 0.42), (y + 0.47, 0.38)], "body", at=(x, 0, z), axis="y", sides=14),
        turned("cupola lid", [(y + 0.46, 0.4), (y + 0.5, 0.4), (y + 0.56, 0.2)], "trim", at=(x, 0, z), axis="y", sides=14),
        turned("cupola strap", [(y + 0.08, 0.455), (y + 0.15, 0.455)], "frame", at=(x, 0, z), axis="y", sides=14),
    ]
    for a in (-52, 0, 52):
        slot = box("slit", (x - 0.13, y + 0.24, z + ahead * 0.4), (x + 0.13, y + 0.33, z + ahead * 0.436), "black")
        out.append(turn(slot, a, "y", (x, 0, z)))
    return [name(o, o.name.split(".")[0]) for o in out]


def hull():
    out = [bevel(name(plate("hull", SIDE, -W, W, "body"), "hull"), 0.03, 1)]
    flank = []
    x = W
    # Patches of colour over plates and straps alike.
    for m, o in (
        ("green", [(-3.4, 0.5), (-2.3, 0.5), (-1.7, 1.15), (-2.35, 1.6), (-2.0, 2.4), (-3.1, 2.4), (-3.3, 1.7)]),
        ("brown", [(-1.45, 0.5), (-0.35, 0.5), (-0.1, 1.2), (-0.75, 1.75), (-1.45, 1.3)]),
        ("green", [(-0.5, 2.4), (0.0, 1.85), (0.75, 1.6), (1.35, 1.95), (1.2, 2.4)]),
        ("brown", [(1.7, 2.4), (1.75, 1.55), (2.5, 1.2), (2.9, 1.7), (2.65, 2.4)]),
        ("green", [(2.3, 0.5), (4.0, 0.5), (4.0, 1.5), (3.2, 1.35), (2.75, 0.95)]),
    ):
        flank.append(name(plate("patch", inside(o), x - 0.01, x + 0.004, m), "patch"))
    # Seams, bolted; a belt over the tracks.
    for z in (-2.9, -1.62, 0.18, 1.48, 2.98):
        ys = [y for _, y in clip(SIDE, 0, z - 0.05, z + 0.05)]
        lo, hi = max(1.0, min(ys)), max(ys) - 0.07
        flank.append(box("strap", (x - 0.01, lo, z - 0.05), (x + 0.02, hi, z + 0.05), "trim"))
        flank.append(rivets("rivets", [(x + 0.02, lo + (hi - lo) * t, z) for t in (0.1, 0.37, 0.63, 0.9)], (1, 0, 0), "frame"))
    flank.append(box("belt", (x - 0.01, 0.92, -3.3), (x + 0.03, 1.02, 3.62), "trim"))
    flank.append(rivets("rivets", [(x + 0.03, 0.97, -3.1 + i * 0.44) for i in range(16)], (1, 0, 0), "frame"))
    # Door, its handle, and slits with their lids.
    flank.append(box("door", (x - 0.01, 1.08, 0.5), (x + 0.03, 2.0, 1.16), "frame", 0.012))
    for y in (1.25, 1.84):
        flank.append(box("hinge", (x + 0.025, y - 0.035, 0.98), (x + 0.05, y + 0.035, 1.26), "iron"))
    flank.append(box("handle", (x + 0.025, 1.5, 0.58), (x + 0.065, 1.54, 0.74), "iron"))
    for z in (-2.3, 0.83, 2.2):
        flank.append(box("slit", (x + 0.0, 1.8, z - 0.17), (x + (0.036 if z == 0.83 else 0.012), 1.88, z + 0.17), "black"))
        flank.append(turn(box("slit lid", (x, 1.89, z - 0.2), (x + 0.15, 1.915, z + 0.2), "trim"), -16, "z", (x, 1.9, 0)))
    # The side gun's ball in its shield.
    flank.append(name(turned("ball", [(x - 0.02, 0.25), (x + 0.05, 0.25), (x + 0.07, 0.18), (x + 0.14, 0.15), (x + 0.17, 0.06)], "frame", at=(0, 1.6, -0.5), axis="x", sides=12), "ball"))
    # A roundel by the tail, blue inside red as the French army wore it.
    for r, m, d in ((0.3, "red", 0.012), (0.2, "white", 0.018), (0.1, "blue", 0.024)):
        flank.append(turned("roundel", [(x, r), (x + d, r)], m, at=(0, 1.5, 3.42), axis="x", sides=16))
    # The skirt's hem and the running gear under it.
    for z in [-1.75 + i * 0.58 for i in range(8)]:
        flank.append(turned("road wheel", [(X + 0.1, 0.17), (X + 0.25, 0.17), (X + 0.22, 0.05)], "iron", at=(0, 0.24, z), axis="x", sides=8))
    flank.append(box("bogie", (X + 0.08, 0.3, -2.1), (X + 0.18, 0.62, 2.7), "iron"))
    for z in (-2.36, 2.92):
        flank.append(turned("end wheel", [(X + 0.08, 0.27), (X + 0.22, 0.27), (X + 0.24, 0.2), (X + 0.22, 0.07)], "iron", at=(0, 0.35, z), axis="x", sides=12))
    # Under the nose, rollers that kept it from digging in: every photograph shows it did.
    flank.append(turned("nose roller", [(0.28, 0.11), (1.12, 0.11)], "iron", at=(0, 0.72, -3.12), axis="x", sides=8))
    flank.append(box("roller arm", (1.1, 0.64, -3.2), (1.16, 1.0, -3.04), "iron"))
    flank.append(name(rod("shackle", [(0.72, 1.12, 3.8), (0.72, 0.98, 3.95), (0.92, 0.98, 3.95), (0.92, 1.12, 3.8)], 0.032, "iron", sides=4, resolution=2), "shackle"))
    out += side(flank)

    # The nose: the gun's great shield, a seam either side, the bow gun's ball, the driver's window.
    out.append(name(turned("gun shield", [(-3.8, 0.42), (-4.0, 0.42), (-4.06, 0.34), (-4.1, 0.2)], "frame", at=(0, 1.25, 0), axis="z", sides=14), "gun shield"))
    out.append(rivets("rivets", [(0.36 * math.cos(math.radians(a)), 1.25 + 0.36 * math.sin(math.radians(a)), -4.035) for a in range(0, 360, 45)], (0, 0, -1), "iron"))
    out.append(name(turned("ball", [(-3.86, 0.22), (-3.98, 0.22), (-4.0, 0.16), (-4.06, 0.12)], "frame", at=(0.75, 1.6, 0), axis="z", sides=12), "bow ball"))
    out.append(box("window hole", (-0.86, 1.74, -3.965), (-0.42, 1.9, -3.9), "black"))
    out.append(turn(box("window lid", (-0.9, 1.91, -4.2), (-0.38, 1.94, -3.93), "trim"), -12, "x", (0, 1.92, -3.93)))
    out.append(box("nose strap", (-1.3, 0.98, -3.72), (1.3, 1.07, -3.6), "trim"))
    # Lamps under the brow.
    for x_ in (-1.08, 1.08):
        out.append(turned("lamp", [(-3.94, 0.06), (-4.02, 0.12), (-4.14, 0.13), (-4.15, 0.1)], "iron", at=(x_, 1.45, 0), axis="z", sides=10))
        out.append(turned("lamp glass", [(-4.14, 0.1), (-4.155, 0.1)], "glass", at=(x_, 1.45, 0), axis="z", sides=10))
    # The tail: its gun's ball, a door.
    out.append(name(turned("ball", [(3.8, 0.24), (3.88, 0.24), (3.9, 0.17), (3.97, 0.14), (4.0, 0.05)], "frame", at=(0, 1.6, 0), axis="z", sides=12), "tail ball"))
    out.append(box("tail door", (-0.98, 1.1, 3.8), (-0.42, 1.88, 3.86), "frame", 0.012))
    out.append(box("tail strap", (-1.3, 0.98, 3.79), (1.3, 1.06, 3.85), "trim"))
    # The roof: straps, the louvres over the dynamo, two turrets, the exhaust along the left edge.
    tall = lambda z: 2.3 - (z + 3.5) * 0.12 / 6.85
    for z in (-1.7, 0.0, 2.05):
        out.append(box("roof strap", (-1.3, tall(z) - 0.02, z - 0.05), (1.3, tall(z) + 0.022, z + 0.05), "trim"))
    out.append(box("louvre frame", (-0.68, 2.2, 0.25), (0.68, 2.29, 1.8), "frame", 0.012))
    for k in range(6):
        out.append(turn(box("louvre", (-0.6, 2.28, 0.34 + k * 0.24), (0.6, 2.3, 0.52 + k * 0.24), "trim"), 24, "x", (0, 2.29, 0.43 + k * 0.24)))
    out.append(box("louvre dark", (-0.6, 2.28, 0.3), (0.6, 2.295, 1.75), "black"))
    out += cupola(-0.6, -2.72, -1) + cupola(0.6, 2.86, 1)
    out.append(turned("silencer", [(1.1, 0.08), (1.14, 0.13), (2.1, 0.13), (2.14, 0.08)], "rust", at=(-0.95, 2.36, 0), axis="z", sides=9))
    out.append(name(rod("exhaust", [(-0.95, 2.2, 0.75), (-0.95, 2.36, 0.8), (-0.95, 2.36, 1.12)], 0.055, "rust", sides=7, resolution=2), "exhaust"))
    out.append(name(rod("tail pipe", [(-0.95, 2.36, 2.12), (-0.95, 2.36, 2.6), (-0.95, 2.45, 2.82)], 0.055, "rust", sides=7, resolution=2), "tail pipe"))
    # A plank and a rolled sheet the crew tied on.
    out.append(box("plank", (0.86, 2.24, -2.2), (1.12, 2.33, 0.05), "wood", 0.01))
    out.append(name(rod("sheet", [(-0.2, 2.36, -1.32), (0.05, 2.36, -1.32), (0.35, 2.36, -1.32), (0.55, 2.36, -1.32)], 0.12, "sheet", sides=8, resolution=2), "sheet"))
    return out


def gun():
    """The 75, its middle at the origin: 1.5 m, as the rules measure it."""
    return [
        turned("tube", [(0.75, 0.13), (0.25, 0.13), (0.2, 0.095), (-0.62, 0.075), (-0.64, 0.1), (-0.75, 0.1), (-0.75, 0.05), (-0.6, 0.045)], "iron", sides=12),
        turned("collar", [(0.66, 0.17), (0.62, 0.24), (0.42, 0.22), (0.36, 0.13)], "frame", sides=12),
        box("cradle", (-0.07, -0.19, -0.3), (0.07, -0.08, 0.5), "frame"),
    ]


def machine_gun():
    """The Hotchkiss, pivoting at the origin: a ringed barrel."""
    return [turned("barrel", [(-0.1, 0.035), (-0.24, 0.035), (-0.25, 0.075), (-0.42, 0.065), (-0.43, 0.032), (-0.8, 0.03), (-0.84, 0.015)], "iron", sides=8)]


def shoe():
    """A flat Holt shoe with one bar across it. Along Z, its outer face up."""
    w, p = HALF, GEAR["pitch"] / 2
    outline = [(-p * 0.96, -0.03), (-p * 0.96, 0.025), (p * 0.45, 0.03), (p * 0.5, 0.075), (p * 0.8, 0.075), (p * 0.96, -0.03)]
    return [plate("shoe", outline, -w, w, "shoe")]


def build():
    random.seed(4)
    colours()
    return {"hull": hull(), "gun": gun(), "machine gun": machine_gun(), "shoe": shoe()}


def finish(ob):
    if ob.name == "hull":
        lay(ob, mud="#5f4e36", mud_height=1.05)
    elif ob.name == "shoe":
        lay(ob, mud_height=0, reach=0.1, deep=0.5, wear=0.8)
    else:
        lay(ob, mud_height=0, reach=0.3)
