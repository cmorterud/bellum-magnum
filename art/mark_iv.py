"""The British Mark IV, a male: from photographs and drawings of the real one,
at the size the battle's rules give it (8 m by 2.45 m to the tracks), with its
guns where the rules fire them from (src/tanks.ts). One shoe of its track; the
game runs it round the same outline (src/tank-tracks.json)."""
import json
import math
import os
import random

import bmesh

from kit import bevel, block, cross, loft, mirror_x, oval, plate, rod, turn, turned
from vehicle import along, clip, finish as lay, inset, paints, rivets, rounded

GEAR = json.load(open(os.path.join(os.path.dirname(__file__), "..", "src", "tank-tracks.json")))["mark-iv"]
LOOP = rounded(GEAR["corners"])
# The plates follow it in fewer steps than the track does.
EDGE = rounded(GEAR["corners"], 5)
X, HALF = GEAR["x"], GEAR["width"] / 2


def colours():
    paints(
        body=("#7f7450", "metal"),
        frame=("#6b6145", "metal"),
        trim=("#8a7a4e", "metal"),
        iron=("#3a372f", "metal"),
        black=("#15130f", "solid"),
        shoe=("#4d4437", "metal"),
        rust=("#59402b", "metal"),
        oak=("#7a5f3e", "walnut"),
        red=("#9a3527", "solid"),
        white=("#d9d3c2", "solid"),
    )


def name(ob, n):
    ob.name = n
    return ob


def box(n, lo, hi, m, edge=0.0):
    b = name(block(n, lo, hi, m), n)
    return bevel(b, edge, 1) if edge else b


def side(parts):
    """The right side's pieces and the same on the left."""
    out = []
    for p in parts:
        q = mirror_x(p)
        q.name = p.name.split(".")[0] + " left"
        p.name = p.name.split(".")[0] + " right"
        out += [p, q]
    return out


def bare(ob, way):
    """Leaves out the face that looks along x and lies against another plate: nobody sees it."""
    if WHOLE:
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.x * way > 0.99], context="FACES_ONLY")
        bm.to_mesh(ob.data)
        bm.free()
    return ob


# The wreck is cut open, so its plates must be closed: it turns this off.
WHOLE = True


def frame():
    """One side frame: the tall rhomboid the track runs round."""
    out = []
    x0, x1 = X - HALF + 0.03, X + HALF - 0.03
    out.append(bare(name(plate("frame", inset(EDGE, 0.02), x0, x1, "frame"), "frame"), 1))
    skin = inset(EDGE, 0.11)
    out.append(bare(name(plate("side", skin, x1, x1 + 0.05, "body"), "side"), -1))
    face = x1 + 0.05
    # The rim: a strap round the edge, riveted down.
    rim, inner = inset(EDGE, 0.13), inset(EDGE, 0.27)
    from kit import mesh_object

    k = len(rim)
    v = [(face - 0.005, y, z) for z, y in rim] + [(face - 0.005, y, z) for z, y in inner]
    v += [(face + 0.018, y, z) for z, y in rim] + [(face + 0.018, y, z) for z, y in inner]
    f = []
    for i in range(k):
        j = (i + 1) % k
        f += [(2 * k + i, 2 * k + j, 3 * k + j, 3 * k + i), (i, j, 2 * k + j, 2 * k + i), (k + i, 3 * k + i, 3 * k + j, k + j)]
    out.append(name(mesh_object("rim", v, f, "body"), "rim"))
    out.append(name(rivets("rim rivets", [(face + 0.018, y, z) for z, y in along(inset(EDGE, 0.2), 0.32)], (1, 0, 0), "frame"), "rim rivets"))
    # Joints between the plates.
    for z in (-2.05, 0.62, 1.75, 2.75):
        ys = [y for _, y in clip(inset(EDGE, 0.27), 0, z - 0.06, z + 0.06)]
        lo, hi = min(ys) + 0.03, max(ys) - 0.02
        out.append(box("strap", (face - 0.005, lo, z - 0.055), (face + 0.016, hi, z + 0.055), "body"))
        out.append(name(rivets("strap rivets", [(face + 0.016, lo + (hi - lo) * t, z) for t in (0.08, 0.29, 0.5, 0.71, 0.92)], (1, 0, 0), "frame"), "strap rivets"))
    # Mud chutes under the top run: slots with a lip that throws the mud clear.
    for z in (-1.35, -0.3, 1.2, 2.24):
        out.append(box("chute", (face - 0.01, 1.86, z - 0.25), (face + 0.01, 2.03, z + 0.25), "black"))
        lip = cross("chute lip", [(face, 1.86), (face + 0.12, 1.77), (face + 0.12, 1.74), (face, 1.81)], z - 0.3, z + 0.3, "frame")
        out.append(name(lip, "chute lip"))
    # The idler's and the sprocket's bearings.
    for z, y, r in ((-3.38, 1.42, 0.2), (3.32, 1.42, 0.24)):
        out.append(turned("boss", [(face, r), (face + 0.04, r), (face + 0.055, r * 0.72), (face + 0.1, r * 0.6), (face + 0.1, 0.0)][:4], "frame", at=(0, y, z), axis="x", sides=10))
        out.append(rivets("boss rivets", [(face + 0.045, y + math.sin(a) * r * 0.86, z + math.cos(a) * r * 0.86) for a in (i * math.pi / 3 for i in range(6))], (1, 0, 0), "iron", r=0.024))
    # White, red, white on the horns: our own tanks wore it from 1918.
    for i, c in enumerate(("white", "red", "white")):
        z = -3.12 + i * 0.27
        band = clip(inset(EDGE, 0.285), 0, z, z + 0.27)
        out.append(name(plate("stripe", band, face - 0.002, face + 0.006, c), "stripe"))
    return out


# The sponson from above, (x, z): it stands out from the side, wraps the gun and runs back to the hull.
def sponson():
    out = []
    lo, hi, top = 0.86, 1.62, 1.7
    plan = [(1.62, -1.72), (1.86, -1.72), (2.2, -1.0), (2.29, -0.8), (2.29, 0.18), (1.98, 0.5), (1.62, 0.5)]
    low = [(x if x < 1.9 else 1.62 + (x - 1.62) * 0.52, z * 0.96 - 0.02) for x, z in plan]

    def ring(o, y):
        return [(x, y, z) for x, z in o]

    b = loft("sponson", [ring(low, 0.6), ring(plan, lo), ring(plan, hi), ring([(1.62 + (x - 1.62) * 0.93, z) for x, z in plan], top)], "body")
    out.append(bevel(name(b, "sponson"), 0.018, 1))
    # Its gun turns in a tall drum with a slot.
    drum = turned("drum", [(0.78, 0.3), (0.82, 0.34), (1.7, 0.34), (1.74, 0.3)], "body", at=(1.95, 0, -1.25), axis="y", sides=16)
    out.append(name(drum, "drum"))
    ring_ = lambda y: oval(0, 0.352, 0.352, -0.352, n=2, sides=16)
    arc = []
    for a in range(-100, 81, 20):
        t = math.radians(a)
        arc.append((1.95 + math.cos(t) * 0.349, -1.25 + math.sin(t) * 0.349))
    inner = [(1.95 + (x - 1.95) * 0.9, -1.25 + (z + 1.25) * 0.9) for x, z in arc]
    slot = loft("slot", [[(x, y, z) for x, z in arc + inner[::-1]] for y in (1.13, 1.37)], "black")
    out.append(name(slot, "slot"))
    # Straps and rivets along its top and foot.
    for y in (0.95, 1.55):
        out.append(box("sponson strap", (2.285, y - 0.045, -0.78), (2.303, y + 0.045, 0.16), "body"))
        out.append(name(rivets("sponson rivets", [(2.303, y, z) for z in (-0.7, -0.44, -0.18, 0.08)], (1, 0, 0), "frame"), "sponson rivets"))
    # The machine gun's ball.
    out.append(name(turned("ball", [(2.26, 0.2), (2.32, 0.2), (2.34, 0.15), (2.42, 0.12), (2.46, 0.05)], "frame", at=(0, 1.25, 0.1), axis="x", sides=10), "ball"))
    return out


def hull():
    out = []
    half = X - HALF + 0.05
    outline = [(-2.35, 0.5), (-3.12, 1.0), (-3.22, 1.42), (-2.92, 2.0), (-1.85, 2.3), (3.0, 2.3), (3.3, 2.05), (3.3, 0.75), (2.9, 0.5)]
    out.append(name(plate("belly", outline, -half, half, "body"), "hull"))
    # Straps over the roof, and the seams of the nose.
    for z in (-0.35, 0.95, 2.35):
        out.append(box("roof strap", (-half, 2.29, z - 0.06), (half, 2.318, z + 0.06), "body"))
        out.append(name(rivets("roof rivets", [(x, 2.318, z) for x in (-0.95, -0.5, 0.0, 0.5, 0.95)], (0, 1, 0), "frame"), "roof rivets"))
    nose = [(-3.24, 1.36), (-3.14, 1.0), (-3.2, 1.0), (-3.3, 1.36)]
    out.append(name(plate("nose strap", nose, -half + 0.02, half - 0.02, "frame"), "nose strap"))
    out.append(name(rivets("nose rivets", [(x, 1.18, -3.27) for x in (-1.0, -0.72, -0.44, 0.44, 0.72, 1.0)], (0, 0.15, -1), "iron"), "nose rivets"))
    out.append(name(turned("nose ball", [(-3.24, 0.24), (-3.3, 0.24), (-3.32, 0.18), (-3.4, 0.14), (-3.44, 0.06)], "frame", at=(0, 1.3, 0), axis="z", sides=12), "nose ball"))
    for x in (-0.72, 0.72):
        out.append(name(rod("shackle", [(x - 0.1, 0.92, -3.06), (x - 0.1, 0.8, -3.3), (x + 0.1, 0.8, -3.3), (x + 0.1, 0.92, -3.06)], 0.03, "iron", sides=4, resolution=2), "shackle"))

    # The cab, narrower than the hull: driver and commander look out over the nose.
    cab = [(-3.02, 1.86), (-3.1, 2.54), (-3.0, 2.66), (-2.0, 2.66), (-1.82, 2.28), (-2.0, 1.95)]
    out.append(bevel(name(plate("cab", cab, -0.76, 0.76, "body"), "cab"), 0.03, 1))
    lid = [(-3.14, 2.65), (-3.12, 2.69), (-1.98, 2.69), (-1.95, 2.65)]
    out.append(name(plate("cab roof", lid, -0.8, 0.8, "trim"), "cab roof"))
    for x in (-0.38, 0.38):
        out.append(box("visor hole", (x - 0.2, 2.32, -3.1), (x + 0.2, 2.5, -3.04), "black"))
        flap = box("visor", (x - 0.24, 2.5, -3.125), (x + 0.24, 2.535, -2.99), "frame")
        flap2 = box("visor flap", (x - 0.23, 2.515, -3.36), (x + 0.23, 2.545, -3.1), "trim", 0.008)
        out += [flap, turn(flap2, -14, "x", (0, 2.53, -3.1))]
    out.append(name(rivets("cab rivets", [(x, 2.13, -3.056) for x in (-0.66, -0.33, 0.0, 0.33, 0.66)], (0, 0.1, -1), "frame"), "cab rivets"))
    for s in (-1, 1):
        out.append(box("side slit", (s * 0.77 - 0.01, 2.4, -2.75), (s * 0.77 + 0.01, 2.48, -2.4), "black"))

    # Roof: a hatch, a ventilator, and the exhaust with its silencer.
    out.append(box("hatch rim", (-0.42, 2.29, -1.4), (0.42, 2.36, -0.72), "frame", 0.012))
    out.append(box("hatch", (-0.35, 2.36, -1.33), (0.35, 2.4, -0.79), "trim", 0.012))
    out.append(name(rod("hatch handle", [(-0.12, 2.39, -0.9), (-0.12, 2.47, -0.9), (0.12, 2.47, -0.9), (0.12, 2.39, -0.9)], 0.018, "iron", sides=4, resolution=2), "hatch handle"))
    out.append(turned("ventilator", [(2.29, 0.13), (2.44, 0.13), (2.45, 0.2), (2.5, 0.19), (2.53, 0.06)], "frame", at=(-0.42, 0, 0.3), axis="y", sides=10))
    out.append(name(rod("exhaust", [(0.45, 2.26, -0.1), (0.45, 2.47, -0.1), (0.45, 2.48, 0.2), (0.45, 2.48, 2.3), (0.52, 2.5, 2.7), (0.55, 2.62, 2.78)], 0.075, "rust", sides=8, resolution=3), "exhaust"))
    out.append(turned("silencer", [(0.72, 0.09), (0.76, 0.15), (1.7, 0.15), (1.74, 0.09)], "rust", at=(0.45, 2.48, 0), axis="z", sides=10))

    # Rails for the beam that dug a bogged tank out, from the horns over the cab to the tail.
    for s in (-1, 1):
        x = s * 0.96
        path = [(x, 2.2, -3.0), (x, 2.6, -2.95), (x, 2.77, -2.6), (x, 2.77, 0), (x, 2.77, 2.8), (x, 2.7, 3.15), (x, 2.2, 3.28)]
        out.append(name(rod("rail", path, 0, "iron", strap=(0.045, 0.028), resolution=3), "rail"))
        for z in (-1.3, 0.3, 1.9):
            out.append(box("rail post", (x - 0.03, 2.28, z - 0.04), (x + 0.03, 2.77, z + 0.04), "iron"))
    beam = box("beam", (-1.6, 2.8, 2.38), (1.6, 3.05, 2.68), "oak", 0.025)
    out.append(beam)
    for s in (-1, 1):
        for x, w in ((0.96, 0.05), (1.52, 0.07)):
            out.append(box("beam iron", (s * x - w, 2.785, 2.365), (s * x + w, 3.065, 2.695), "iron"))
        out.append(name(rod("beam chain", [(s * 0.96, 3.04, 2.4), (s * 1.02, 2.98, 2.2), (s * 0.98, 2.81, 1.9), (s * 0.96, 2.79, 1.5)], 0.028, "iron", sides=4, resolution=3), "beam chain"))

    # The tail: a door with the rear gun's ball, and the armoured petrol tank between the horns.
    out.append(box("tail door", (-0.42, 1.12, 3.28), (0.42, 2.0, 3.34), "frame", 0.015))
    out.append(name(turned("tail ball", [(3.32, 0.22), (3.38, 0.22), (3.4, 0.16), (3.48, 0.12), (3.51, 0.05)], "body", at=(0, 1.45, 0), axis="z", sides=12), "tail ball"))
    out.append(box("petrol tank", (-0.8, 0.62, 3.2), (0.8, 1.06, 3.72), "body", 0.03))
    for x in (-0.45, 0.45):
        out.append(box("tank strap", (x - 0.05, 0.6, 3.2), (x + 0.05, 1.08, 3.74), "frame"))
    for x in (-0.56, 0.56):
        out.append(box("hinge", (x * 0.62 - 0.1, 1.75, 3.33), (x * 0.62 + 0.1, 1.83, 3.36), "iron"))
    # What the crew carried: a rolled sheet and tins on the roof.
    out.append(name(rod("sheet", [(-0.75, 2.44, 1.35), (-0.55, 2.43, 1.36), (0.0, 2.43, 1.35), (0.14, 2.44, 1.36)], 0.12, "canvas", sides=8, resolution=2), "sheet"))
    for x, z in ((-0.72, 1.85), (-0.46, 1.86)):
        out.append(box("tin", (x - 0.1, 2.3, z - 0.15), (x + 0.1, 2.58, z + 0.15), "trim", 0.012))
    return out


def gun():
    """The short six-pounder, its middle at the origin: 1.25 m, as the rules measure it."""
    return [
        turned("tube", [(0.62, 0.1), (0.2, 0.1), (0.16, 0.078), (-0.52, 0.062), (-0.53, 0.082), (-0.625, 0.082), (-0.625, 0.045), (-0.5, 0.04)], "iron", sides=12),
        turned("mantlet", [(0.42, 0.1), (0.38, 0.17), (0.22, 0.17), (0.17, 0.1)], "frame", sides=12),
    ]


def machine_gun():
    """The Lewis in its ball, pivoting at the origin."""
    return [
        turned("jacket", [(-0.08, 0.06), (-0.62, 0.055), (-0.63, 0.036), (-0.74, 0.036), (-0.75, 0.02)], "iron", sides=8),
    ]


def shoe():
    """A pressed plate with its lip, seen from outside: the frame hides its back. Along Z, its outer face up."""
    w, p = HALF, GEAR["pitch"] / 2
    outline = [(-p * 0.97, -0.035), (-p * 0.97, 0.02), (p * 0.62, 0.035), (p * 0.66, 0.075), (p * 0.94, 0.075), (p * 0.98, -0.035)]
    return [plate("shoe", outline, -w, w, "shoe")]


def build():
    random.seed(4)
    colours()
    paints(canvas=("#857b5c", "webbing"))
    return {"hull": hull() + side(frame() + sponson()), "gun": gun(), "machine gun": machine_gun(), "shoe": shoe()}


def finish(ob):
    if ob.name == "hull":
        lay(ob, mud="#5d432a", mud_height=1.3)
    elif ob.name == "shoe":
        lay(ob, mud_height=0, reach=0.1, deep=0.5, wear=0.8)
    else:
        lay(ob, mud_height=0, reach=0.3)
