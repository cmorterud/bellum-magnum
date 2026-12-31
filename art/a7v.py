"""The German A7V: a riveted box on Holt tracks, from photographs of the real
one, at the size the battle's rules give it, its guns where the rules fire them
from (src/tanks.ts)."""
import json
import math
import os
import random

from kit import bevel, cross, loft, plate, rod, turn, turned
from vehicle import box, finish as lay, name, paints, rivets, side

GEAR = json.load(open(os.path.join(os.path.dirname(__file__), "..", "src", "tank-tracks.json")))["a7v"]
X, HALF = GEAR["x"], GEAR["width"] / 2
# The hull from above, right half, nose first: (x, z). It stands on these at every height, drawn in as `level` says.
PLAN = [(0.78, -3.5), (1.55, -2.55), (1.55, 2.7), (0.98, 3.45)]
# (height, how far each corner of the plan moves in: across, along)
LEVELS = [(0.46, 0.1, 0.22), (0.62, 0.0, 0.04), (1.3, 0.0, 0.0), (2.02, 0.0, 0.1), (2.38, 0.24, 0.55)]


def colours():
    paints(
        body=("#6b7858", "metal"),
        skirt=("#5c694c", "metal"),
        frame=("#505b43", "metal"),
        trim=("#788566", "metal"),
        iron=("#33342f", "metal"),
        black=("#12130f", "solid"),
        shoe=("#46423a", "metal"),
        rust=("#59402b", "metal"),
        wood=("#7a5f3e", "walnut"),
        rope=("#8a7c5c", "webbing"),
        white=("#d9d6c8", "solid"),
        cross=("#1b1b19", "solid"),
        glass=("#d8cfa4", "solid"),
    )


def ring(level):
    y, across, along = LEVELS[level]
    half = [(x - across, y, z - along * math.copysign(1, z)) for x, z in PLAN]
    return half + [(-x, y, z) for x, y, z in half[::-1]]


def on_facet(parts, end):
    """Pieces made for a flat front at z = 0, x across, laid on the slanting plate beside the nose (-1) or tail (1), on the right."""
    (a, b), (c, d) = (PLAN[0], PLAN[1]) if end < 0 else (PLAN[3], PLAN[2])
    angle = math.degrees(math.atan2(d - b, c - a))
    for p in parts:
        turn(p, -angle, "y", (0, 0, 0))
        for v in p.data.vertices:
            v.co.x += (a + c) / 2
            v.co.y -= (b + d) / 2
    return parts


def gun_drum(x, y, z, way):
    """The upright drum a Maxim turns in, with its slot; `way` is where it looks."""
    n = "gun drum"
    drum = turned(n, [(y - 0.36, 0.2), (y - 0.32, 0.25), (y + 0.32, 0.25), (y + 0.36, 0.2)], "frame", at=(x, 0, z), axis="y", sides=10)
    dx, dz = way
    slot = box("gun slot", (x + dx * 0.2 - abs(dz) * 0.06 - abs(dx) * 0.02, y - 0.17, z + dz * 0.2 - abs(dx) * 0.09 - abs(dz) * 0.02), (x + dx * 0.262 + abs(dz) * 0.06, y + 0.17, z + dz * 0.262 + abs(dx) * 0.09), "black")
    return [name(drum, n), slot]


def hull():
    out = [bevel(name(loft("hull", [ring(i) for i in range(len(LEVELS))], "body"), "hull"), 0.02, 1)]
    # The armour hung over the tracks: a second plate, with its row of vents.
    flank = []
    x = 1.55
    flank.append(box("skirt", (x - 0.02, 0.56, -2.5), (x + 0.045, 1.2, 2.65), "skirt", 0.012))
    for z in (-1.95, -0.3, 1.35):
        for k in range(3):
            flank.append(box("vent", (x + 0.02, 0.72 + k * 0.13, z - 0.02), (x + 0.056, 0.78 + k * 0.13, z + 0.66), "black"))
    # Seams of the wall plates, bolted.
    for z in (-2.42, -0.86, 0.12, 1.62, 2.58):
        flank.append(box("strap", (x - 0.01, 1.2, z - 0.05), (x + 0.02, 2.02, z + 0.05), "trim"))
        flank.append(rivets("rivets", [(x + 0.02, y, z) for y in (1.3, 1.52, 1.74, 1.96)], (1, 0, 0), "frame"))
    flank.append(box("belt", (x - 0.01, 1.16, -2.52), (x + 0.055, 1.25, 2.67), "trim"))
    flank.append(rivets("rivets", [(x + 0.055, 1.205, -2.4 + i * 0.36) for i in range(15)], (1, 0, 0), "frame"))
    # The door, its hinges and step.
    flank.append(box("door", (x - 0.01, 1.28, 1.72), (x + 0.035, 1.98, 2.42), "skirt", 0.012))
    for y in (1.42, 1.84):
        flank.append(box("hinge", (x + 0.03, y - 0.035, 2.2), (x + 0.055, y + 0.035, 2.5), "iron"))
    flank.append(box("handle", (x + 0.03, 1.6, 1.8), (x + 0.07, 1.64, 1.96), "iron"))
    flank.append(box("step", (x + 0.04, 0.6, 1.9), (x + 0.2, 0.64, 2.24), "iron"))
    flank += gun_drum(1.5, 1.6, -1.6, (1, 0)) + gun_drum(1.5, 1.6, 0.82, (1, 0))
    # The cross, black on white.
    for y0, z0, m, t in ((0.33, 0.12, "white", 0.012), (0.27, 0.075, "cross", 0.02)):
        flank.append(box("mark", (x, 1.63 - y0, -0.37 - z0), (x + t, 1.63 + y0, -0.37 + z0), m))
        flank.append(box("mark", (x, 1.63 - z0, -0.37 - y0), (x + t, 1.63 + z0, -0.37 + y0), m))
    flank.append(name(rod("shackle", [(x + 0.03, 0.9, -2.2), (x + 0.12, 0.84, -2.25), (x + 0.12, 0.7, -2.25)], 0.028, "iron", sides=4, resolution=2), "shackle"))
    # The slanting plates by the nose and the tail.
    front = [
        box("facet strap", (-0.56, 1.16, -0.02), (0.56, 1.25, 0.05), "trim"),
        rivets("rivets", [(u, 1.205, 0.05) for u in (-0.45, -0.15, 0.15, 0.45)], (0, 0, 1), "frame"),
        box("flap hole", (-0.2, 1.68, 0.0), (0.2, 1.8, 0.012), "black"),
        box("flap", (-0.23, 1.8, 0.0), (0.23, 1.84, 0.15), "trim"),
        turned("lamp", [(0.0, 0.06), (0.08, 0.12), (0.2, 0.13), (0.21, 0.1)], "iron", at=(0.0, 1.45, 0), axis="z", sides=10),
        turned("lamp glass", [(0.2, 0.1), (0.215, 0.1)], "glass", at=(0.0, 1.45, 0), axis="z", sides=10),
    ]
    for p in front:
        turn(p, 180, "y", (0, 0, 0))
    flank += on_facet(front, -1)
    back = [
        box("facet strap", (-0.44, 1.16, -0.02), (0.44, 1.25, 0.05), "trim"),
        rivets("rivets", [(u, 1.205, 0.05) for u in (-0.33, 0.0, 0.33)], (0, 0, 1), "frame"),
        box("flap hole", (-0.16, 1.68, 0.0), (0.16, 1.8, 0.012), "black"),
        box("flap", (-0.19, 1.8, 0.0), (0.19, 1.84, 0.13), "trim"),
    ]
    flank += on_facet(back, 1)
    # Under the hem: the wheels' outer faces and the beam that carries them.
    for z in [-2.3 + i * 0.575 for i in range(9)]:
        flank.append(turned("road wheel", [(X + 0.12, 0.17), (X + 0.27, 0.17), (X + 0.24, 0.05)], "iron", at=(0, 0.24, z), axis="x", sides=8))
    flank.append(box("bogie", (X + 0.1, 0.3, -2.6), (X + 0.2, 0.5, 2.6), "iron"))
    for z in (-2.95, 2.95):
        flank.append(turned("end wheel", [(X + 0.1, 0.27), (X + 0.24, 0.27), (X + 0.26, 0.2), (X + 0.24, 0.07)], "iron", at=(0, 0.35, z), axis="x", sides=12))
    # Maxims at the tail's corners.
    flank += gun_drum(0.8, 1.68, 3.32, (0, 1))
    # The bow's tow hook.
    flank.append(name(rod("hook", [(0.5, 0.75, -3.4), (0.5, 0.72, -3.68), (0.5, 0.84, -3.7), (0.5, 0.88, -3.58)], 0.04, "iron", sides=5, resolution=2), "hook"))
    out += side(flank)

    # The nose: the gun in its armoured slot.
    out.append(box("gun housing", (-0.46, 1.02, -3.6), (0.46, 1.86, -3.3), "skirt", 0.03))
    out.append(name(turned("gun shield", [(1.1, 0.3), (1.14, 0.34), (1.76, 0.34), (1.8, 0.3)], "frame", at=(0, 0, -3.48), axis="y", sides=14), "gun shield"))
    out.append(rivets("rivets", [(x, y, -3.6) for x in (-0.4, 0.4) for y in (1.1, 1.36, 1.62, 1.8)], (0, 0, -1), "iron"))
    out.append(box("bow lip", (-0.76, 0.5, -3.52), (0.76, 0.62, -3.3), "frame", 0.02))
    # The tail: a door between the guns, and a spare track shoe or two hung by it.
    out.append(box("tail door", (-0.36, 1.0, 3.4), (0.36, 1.92, 3.49), "skirt", 0.015))
    out.append(box("tail bar", (-0.42, 1.44, 3.48), (0.42, 1.52, 3.52), "iron"))
    for x in (-0.55, 0.55):
        out.append(box("spare shoe", (x - 0.13, 0.62, 3.42), (x + 0.13, 0.98, 3.52), "shoe", 0.015))
    # The roof: its rim, a grille over each engine, and the exhausts' boxes aft.
    for z in (-2.35, 1.3):
        out.append(box("roof strap", (-1.3, 2.37, z - 0.05), (1.3, 2.4, z + 0.05), "trim"))
    for x in (-0.75, 0.75):
        out.append(box("grille", (x - 0.42, 2.37, 1.42), (x + 0.42, 2.45, 2.12), "frame", 0.012))
        for k in range(4):
            out.append(box("bar", (x - 0.36, 2.44, 1.5 + k * 0.155), (x + 0.36, 2.475, 1.57 + k * 0.155), "black"))
        out.append(turned("silencer", [(2.2, 0.08), (2.24, 0.14), (2.86, 0.14), (2.9, 0.08)], "rust", at=(x * 1.2, 2.53, 0), axis="z", sides=9))
        out.append(name(rod("tail pipe", [(x * 1.2, 2.53, 2.88), (x * 1.2, 2.54, 3.02), (x * 1.2, 2.66, 3.12)], 0.06, "rust", sides=7, resolution=2), "tail pipe"))
    # The crew's turret in the middle of the roof, raised on its frame, with flaps all round.
    lo, hi = 2.36, 2.94
    base = [(-0.86, -1.5), (0.86, -1.5), (0.86, 0.14), (-0.86, 0.14)]
    out.append(bevel(name(loft("cab", [[(x, y, z) for x, z in [(x * k, -0.68 + (z + 0.68) * k) for x, z in base]] for y, k in ((lo, 1.0), (hi, 0.95))], "body"), "cab"), 0.025, 1))
    out.append(box("cab roof", (-0.88, hi - 0.01, -1.54), (0.88, hi + 0.045, 0.18), "trim", 0.012))
    out.append(box("cab hatch", (-0.36, hi + 0.04, -1.02), (0.36, hi + 0.085, -0.38), "skirt", 0.012))
    out.append(name(rod("hatch handle", [(-0.12, hi + 0.08, -0.5), (-0.12, hi + 0.15, -0.5), (0.12, hi + 0.15, -0.5), (0.12, hi + 0.08, -0.5)], 0.018, "iron", sides=4, resolution=2), "hatch handle"))
    for x in (-0.42, 0.42):
        for z, w in ((-1.5, -1), (0.14, 1)):
            out.append(box("cab hole", (x - 0.27, 2.62, z - 0.03), (x + 0.27, 2.78, z + 0.03), "black"))
            f = box("cab flap", (x - 0.3, 2.79, min(z, z + w * 0.24)), (x + 0.3, 2.82, max(z, z + w * 0.24)), "trim")
            out.append(turn(f, 14 * w, "x", (0, 2.8, z)))
    for s in (-1, 1):
        for z in (-1.1, -0.26):
            out.append(box("cab hole", (s * 0.835 - 0.03, 2.62, z - 0.27), (s * 0.835 + 0.03, 2.78, z + 0.27), "black"))
            f = box("cab flap", (min(s * 0.83, s * 1.07), 2.79, z - 0.3), (max(s * 0.83, s * 1.07), 2.82, z + 0.3), "trim")
            out.append(turn(f, -14 * s, "z", (s * 0.83, 2.8, 0)))
    # Kit on the foredeck: a plank to dig out on, a spade, and a rolled sheet.
    out.append(box("plank", (-1.0, 2.38, -2.16), (0.35, 2.45, -1.88), "wood", 0.01))
    out.append(name(rod("sheet", [(0.55, 2.49, -2.05), (0.75, 2.49, -2.05), (1.0, 2.49, -2.05), (1.18, 2.49, -2.05)], 0.12, "rope", sides=8, resolution=2), "sheet"))
    return out


def gun():
    """The 57 mm Maxim-Nordenfelt, its middle at the origin: 1 m, as the rules measure it."""
    return [
        turned("tube", [(0.5, 0.11), (0.1, 0.11), (0.06, 0.08), (-0.42, 0.066), (-0.43, 0.086), (-0.5, 0.086), (-0.5, 0.045), (-0.38, 0.04)], "iron", sides=12),
        turned("collar", [(0.3, 0.12), (0.27, 0.18), (0.12, 0.18), (0.08, 0.12)], "frame", sides=12),
    ]


def machine_gun():
    """The Maxim's water jacket, pivoting at the origin."""
    return [turned("jacket", [(-0.1, 0.075), (-0.66, 0.075), (-0.69, 0.05), (-0.7, 0.03), (-0.8, 0.028)], "iron", sides=8)]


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
        lay(ob, mud="#5b4a34", mud_height=1.15)
    elif ob.name == "shoe":
        lay(ob, mud_height=0, reach=0.1, deep=0.5, wear=0.8)
    else:
        lay(ob, mud_height=0, reach=0.3)
